# ADR-0009 — Scope: serve both career discovery and career transition in one app

- **Status:** Accepted
- **Date:** 2026-12-14
- **Stage:** 4 — technical-planning (settles decisions **D5 / D10**)
- **Builds on:** ADR-0001 (two-step pipeline), ADR-0005 (related-occupations data)

## Context

The app began as a career-**discovery** bot: occupation lookup, interest matching,
"what careers fit me?" Our target user, though, is a **mid-life career changer** with two
distinct needs — *discovery* ("what's out there that fits me?") **and** *transition*
("my experience is X — where can it realistically go, what transfers, what's the gap?").

An uncommitted offline handover proposed **pivoting** the app from discovery to
transition — replacing one with the other. Two problems with that: the rubric's own
examples are discovery-flavoured, so dropping discovery loses that coverage; and the
changer herself needs both — she explores *before* she bridges. Critically, discovery and
transition **share the same O\*NET data and the same retrieval pipeline** — transition is
an *additive* capability (pairwise overlap/gap between two occupations) on top of the same
occupation / skill / related-occupation data, not a different app.

## Decision

1. **Serve both discovery and transition in one app**, for the mid-life career changer.
   We do **not** pivot discovery → transition; transition is **additive**, and discovery
   keeps working.
2. **Discovery** = occupation lookup, interest matching, "what fits me."
   **Transition** = "my role is X → where can it go": transferable overlap + gaps between
   a *source* and a *target* occupation — **pairwise, 1-hop** (ADR-0008 records why not
   multi-hop).
3. Both run on the **same data and the same two-step retrieval pipeline** (ADR-0001).
   Transition adds intents (Lane B1) and pairwise data functions (Lane A5) — **no new
   store, no new architecture.**
4. Both stay inside the **closed-RAG grounding boundary**: every answer, discovery or
   transition, is grounded in retrieved O\*NET records and cited. No wage / outcome data
   (parked — build-plan D1).
5. **Responsible-AI note:** transition concerns a real life *move*, so the guardrails
   (never predict the outcome, never rate the person, never say which job is "better for
   you") apply with extra force. They are recorded in the fit-scorer ADR and NFR §4, not
   duplicated here.

## Alternatives considered

- **Pivot to transition only** (the offline handover). Rejected: drops the discovery
  coverage the rubric shows and a real part of the changer's journey (she explores before
  she bridges), and discards working discovery capability for no gain — both share the
  same data.
- **Discovery only** (the original app). Rejected: the target user is a *changer*; without
  transition the app can't answer her core "where does my experience go?" question — the
  gap this iteration exists to close.
- **Two separate apps or modes.** Rejected (YAGNI): they share data, retrieval, and UI;
  one conversational surface that routes by intent is simpler and matches how the user
  actually moves between "what's out there" and "where can I go."

## Consequences

- **Positive:** covers the whole changer journey (explore → bridge) *and* the rubric's
  discovery examples; one data model, one pipeline, one UI; transition is additive, so
  discovery is untouched.
- **Negative:** a broader intent surface than discovery-only — more intents to classify
  and more ways to misroute (handled in Lane B1/B2 and the eval set); the app now advises
  a life *move*, raising the responsible-AI stakes (guardrails recorded elsewhere).
- **Neutral:** "transition" is deliberately scoped to **pairwise overlap/gap**, not
  multi-hop career-path planning (ADR-0008) — a smaller, honest promise than the offline
  pivot's "stepping-stone paths."

## Links

- Settles **D5 / D10** — `docs/build-plan.md` §3.1, §9.
- Builds on ADR-0001 (pipeline), ADR-0005 (related-occupations the transition bridge uses).
- Transition depth / data: the data-scope expansion ADR (0010, forthcoming).
- Fit logic + guardrails: the fit-scorer ADR (0012, forthcoming). Multi-hop declined: ADR-0008.
- Intents: Lane B1 · transition data functions: Lane A5 · NFR guardrails: build-plan §4.
