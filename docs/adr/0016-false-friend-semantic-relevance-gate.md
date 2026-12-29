# ADR-0016 — Semantic relevance gate for false-friend no-match offers (LLM now, embeddings later)

- **Status:** Accepted
- **Date:** 2026-12-28
- **Stage:** 4 — technical-planning
- **Builds on:** ADR-0015 (confidence/ambiguity resolution gate), ADR-0005 (related-occupations data scope), ADR-0001 (two-step OpenRouter chain), ADR-0006 (ilike retrieval baseline)

## Context

ADR-0015 made the matching layer tell a **collision** (a query token matched only as a buried
substring — "product" inside "Produ**ction**") from a **near-miss** (a real alias / crosswalk pin /
typo-fuzzy). Collisions are dropped; near-misses are offered as a confirm/clarify. That split is
**lexical**, computed from `matchKind`, and it holds for the cases it was built for.

**F23** is the case it cannot hold for. "growth hacker" resolves to **Forest and Conservation
Workers** through a genuine O\*NET reported title — "Growth Hacker" is literally in O\*NET's
alternate-title crosswalk under forestry (plant *growth*). So `matchKind = alias` → ADR-0015 calls it
a **near-miss** and offers it. The post-F21 no-match offer then leads with forestry's related
neighbourhood (Foresters, Range Managers…): a *coherent* cluster that is *semantically wrong*. For a
career coach, confidently offering forestry to someone who typed a marketing term erodes trust more
than saying "I don't have that."

We probed whether any **lexical** signal separates this false friend from a differently-worded
**real** match. It does not, and cannot:

- "growth hacker" → Forest & Conservation Workers (**suppress**) and "ethical hacker" → Computer
  Programmers (via "Certified Ethical Hacker", **keep**) are *identical* to every lexical test: both
  resolve through a single full-phrase reported title, both carry `confidence = weak`, `matchKind =
  alias`, and in **both** the seed's own title shares **zero** words with the query.
- Worse, "growth hacker" is lexically *corroborated* for forestry — **both** tokens independently
  point there ("growth" → plant growth / agriculture, "hacker" → "Tie Hacker" / "Lumber Hacker" wood
  roles). A token-overlap, SOC-family-concentration, or neighbourhood-coherence signal all *keep* it.

The distinction is **semantic**, full stop. Only world knowledge — or a learned semantic space —
knows "growth hacker" is marketing and "ethical hacker" is security.

## Decision

Add a **semantic relevance gate** on the no-match "closest roles" offer, and run it with the LLM we
**already** operate (ADR-0001's OpenRouter chain) — not a new lexical rule, and not (yet) a new
embeddings stack.

**Two parts, split across lanes per ADR-0015's "facts in Lane A, policy in Lane B" rule:**

1. **Lane A — a cheap lexical *trigger* (this change).** A new additive match fact,
   `noSemanticSeed`, set only on the **seed** of a no-match offer (the no-strong branch of
   `findOccupationsWithRelated`): **true** when the seed's own title shares no content word with the
   query. Computed by the pure, unit-tested helper `seedSharesQueryToken(query, title)` in
   `keywords.ts`. It is a **trigger, not a verdict** — it flags which offers are lexically
   *ungrounded* and therefore warrant a semantic check, so a lexically-anchored offer ("social media
   manager" → Public Relations **Managers**) skips the gate and only the ungrounded ones pay for it.
   It deliberately **over-includes** (flags the real "ethical hacker" too); the gate, not the flag,
   makes the keep/suppress call.

2. **Lane B — the semantic relevance gate (the verdict).** When `noSemanticSeed` is true, before
   surfacing the offer, ask the LLM whether the candidate role(s) are genuinely relevant to the
   user's term. Relevant → keep the post-F21 offer unchanged. Not relevant → **suppress** and fall to
   the honest "tell me the kind of work you mean" redirect (never a wrong list). The LLM judges the
   **relevance of grounded candidates we retrieved**; it does not generate role facts, so the
   grounding guarantee (ADR-0003/0013) holds. This lives in the domain layer because the data layer
   must not call the LLM (judge-arch); it reuses the chain we already pay for, so there is **no new
   infrastructure**.

**Why the LLM now, not embeddings.** Embeddings are the sturdier long-term answer (see below), but
they are a day-plus build with a new external dependency and a tuning pass. The LLM gate solves F23
**now**, reuses infrastructure we already run, and is robust because it uses real world knowledge.
The owner chose "ship the comprehensive-enough fix now; record embeddings as the planned upgrade"
(2026-12-28) over delaying for the pure solution.

## The deferred upgrade — embeddings (planned, not built)

The durable version is a **semantic retrieval layer**: embed each occupation (title + description)
once into a vector store (Supabase **pgvector**), embed the query at request time, and gate (and
eventually *rank*) by cosine similarity against a calibrated threshold. It is strictly better than
the LLM gate on two axes that matter here:

- **Deterministic** — the same query always yields the same decision, so Lane D's eval set can
  regression-guard it exactly. The LLM gate is non-deterministic (temperature, model drift), so its
  guards must tolerate some variance.
- **Reusable** — a semantic space is not a one-off check: it could **replace** the heuristic ranking
  in F21 (related-neighbourhood ordering) and F15 (interest routing), and absorb synonym/typo recall,
  collapsing several lexical heuristics into one layer.

It is deferred, not rejected, for cost/sequencing only: ~a focused day (new embeddings provider +
key, `create extension vector` + an `occupation_embeddings` table, a one-time batch embed of ~900
roles, query-time similarity, and an **iterative threshold calibration** that is the risky part —
titles alone may not embed well enough, so descriptions may be needed and re-tuned), plus
provisioning an embedding API key (ADR-0011 governs keys) and a Vercel env var. **Trigger to build
it:** the LLM gate's non-determinism makes Lane D's guards flaky in practice, OR we want to retire the
F21/F15 ranking heuristics, OR per-query LLM latency/cost on this path becomes a problem. When built,
it supersedes the Lane B LLM gate for this decision and this ADR is updated, not replaced.

## Division of labour

- **Lane A (data):** `noSemanticSeed` on the no-match offer seed + the pure helper
  `seedSharesQueryToken`. Unit-tested; live-verified (growth hacker → true, social media manager →
  false, ethical hacker → true, pastry chef → false, strong hits → absent). No contract break
  (additive optional field). **This change.**
- **Lane B (domain):** consume `matches[0].noSemanticSeed`; when true, run the LLM relevance gate and
  suppress → honest redirect on "not relevant", else keep. Owns the keep/suppress **policy** and the
  gate prompt. Must not recompute the lexical fact (judge-arch).
- **Lane D (eval):** regression-guard both poles — "growth hacker" (and a second false friend, e.g.
  "ninja rockstar developer") must **suppress**; "social media manager" must still offer
  PR/Advertising/Marketing, and "ethical hacker" / "pastry chef" must still offer their real
  clusters (the over-suppression guard). Tolerate LLM non-determinism in the assertions.

## Alternatives considered

- **A lexical bar (seed shares no query word → suppress).** Rejected as the *verdict* — it is exactly
  `noSemanticSeed` used as a decision, and it over-suppresses every real role O\*NET titles with
  different words ("ethical hacker" → Computer Programmers, "realtor" → Real Estate Sales Agents).
  Kept only as the *trigger* that routes to the semantic gate.
- **SOC-family concentration / neighbourhood-coherence signal.** Rejected: both the false-friend and
  the real cluster are internally coherent, and "growth hacker" is lexically corroborated for
  forestry, so these *keep* it. Verified against the live data.
- **Embeddings now.** Deferred, not rejected — see above. Right answer, wrong time for a
  finish-soon constraint; recorded as the planned upgrade with explicit build triggers.
- **Prompt-only, no trigger (LLM-gate every no-match offer).** Rejected as wasteful: it spends an LLM
  call on clearly-grounded offers ("social media manager") that need no check. The cheap lexical
  trigger confines the cost to the genuinely-ambiguous offers.
- **Do nothing (accept the forestry offer).** Rejected by the owner — a confident wrong offer from a
  career coach is the trust failure F23 is about.

## Consequences

- **Positive:** false-friend offers are suppressed with real semantics, so no brittle word-list
  bites later; the cost is confined to lexically-ungrounded offers; no new infrastructure; the
  grounding guarantee is preserved (the LLM judges retrieved candidates, never invents roles).
- **Negative:** the keep/suppress decision is now **non-deterministic** (LLM), so Lane D's guards
  tolerate variance rather than asserting exact branches; one extra LLM call on flagged no-match
  offers (latency/cost). Both are the explicit price of "now vs embeddings".
- **Neutral:** `noSemanticSeed` is additive and optional — existing callers are unaffected; the field
  is absent on strong hits and non-seed matches.

## Links

- **Extends ADR-0015:** 0015's `matchKind` catches lexical *collisions*; 0016 adds the *semantic*
  check for the false-friend *alias* case `matchKind` cannot see (a real reported title that is a
  semantic fluke). Same division of labour: facts in Lane A, policy in Lane B.
- Trigger + helper: Lane A (`lib/data/onet.ts`, `lib/data/keywords.ts`). Gate: Lane B (coach,
  no-match path). Regression guard: Lane D.
- Deferred upgrade governed by ADR-0011 (API keys / Vercel env) and ADR-0005 (data scope) when built.
