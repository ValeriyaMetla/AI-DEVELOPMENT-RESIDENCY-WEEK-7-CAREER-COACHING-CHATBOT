# ADR-0003 — Grounded routing and deterministic no-data replies

- **Status:** Accepted (decision 3 amended by ADR-0013)
- **Date:** 2026-12-02

## Context

Live testing exposed two failures in the domain layer (`lib/domain/coach.ts`):

1. **Grounding leak (the serious one).** On the `out_of_scope` path, our code retrieved
   nothing but still called the model to write a reply — and the model volunteered specific
   occupations **from its own training knowledge**, e.g. *"Multimedia Artists and Animators"*
   (the pre-2019 name for what O*NET now calls *Special Effects Artists and Animators*).
   The next turn then couldn't find that occupation, because it isn't in our data. A
   Closed-RAG app inventing careers is the worst failure mode and breaks the core promise.
2. **Lossy interest matching.** Described interests were routed only through the six broad
   RIASEC buckets, which **drops the specific words**: "my interest is pastry making" →
   Artistic → Fashion/Graphic Designers, never Bakers.

Root cause of both: topic-bearing questions were either **deflected** (and the model
free-associated) or **bucketed** (and the specifics were lost), instead of being grounded in
a real retrieval.

## Decision

1. **Route topics to retrieval.** The intent router (`EXTRACT_SYSTEM`) now extracts a concrete
   `topicQuery` keyword for interests, and reclassifies topic-bearing advice and pay questions
   ("what career in 3D", "pay for a software engineer") as `occupation_info` — a grounded
   lookup. `out_of_scope` now applies **only** when the message names no job, field, or
   activity at all (greetings, meta, topicless advice).
2. **Keyword-first interest matching.** For an interest with a concrete activity, we call
   `findOccupations(topicQuery)` first (so "pastry" → Bakers, Chefs and Head Cooks); the broad
   RIASEC `matchByInterest` is the **fallback** only when the keyword finds nothing.
3. **Deterministic no-data replies.** When our code retrieved **nothing** (`out_of_scope`, or
   a query with no match), the reply is a **fixed string** — no model call. The model
   therefore **cannot name or invent an occupation it did not retrieve.** Safety lives in
   code, not in the model's discretion (consistent with ADR-0001).

## Consequences

- **Good:** the grounding leak is structurally impossible on the no-data paths; interest
  answers are specific and grounded; "pay for a named job" keeps its grounded "no pay, but
  here's what the work involves" behavior; no-data paths now make **zero** model calls
  (cheaper and faster). Verified live on the exact failing cases plus controls (nurse, pay).
- **Cost / limits:** the deterministic replies are slightly less conversational than a
  model-written sentence — an acceptable trade for a guarantee against fabrication. Keyword
  ranking is still blunt (e.g. "3D" currently leads with Fine Artists rather than Special
  Effects Artists; a broad keyword like "baking" pulls in a few machine-operator roles) —
  grounded, but not always the most on-the-nose lead.
- **Not addressed here:** the app is still **single-turn** (no conversation memory). Making it
  feel genuinely conversational is a separate, larger change (a future ADR).

## Alternatives considered

- **Harden the prompt only** (tell the model "never name an occupation on the no-data path").
  Softer — a prompt rule the model can still violate, which is exactly what happened. Code
  enforcement is stronger.
- **Keep RIASEC-only interest matching.** Grounded but lossy — the pastry miss would remain.
- **Return several full profiles for a topic.** More complete, but a bigger change to the
  answer shape; the list-plus-lead format is enough for the MVP.
