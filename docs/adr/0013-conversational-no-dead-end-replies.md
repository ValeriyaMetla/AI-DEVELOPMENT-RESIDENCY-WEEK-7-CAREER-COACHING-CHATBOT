# ADR-0013 — Conversational no-dead-end replies; the ask-vs-assert grounding boundary

- **Status:** Accepted
- **Date:** 2026-12-14
- **Stage:** 4 — technical-planning
- **Amends:** ADR-0003 (decision 3 — deterministic no-data replies)
- **Builds on:** ADR-0001 (two-step chain), ADR-0008 (coded workflow / safety in code)

## Context

ADR-0003 closed a grounding leak: on no-data paths the model free-associated and **invented
occupations** from its own training (e.g. "Multimedia Artists and Animators"), so we made the
no-data reply a **fixed string with zero model calls** — the model cannot name what it did not
retrieve. **That guarantee must hold.**

But two weaknesses remain, and they are the reason for this iteration: the no-match path
**dead-ends** (it says "I don't have that" and stops, instead of coaching toward the closest
real roles or asking a focusing question), and it does not gracefully handle vague or partial
input. Making those paths conversational appears to conflict with ADR-0003's fixed-string
rule. This ADR resolves that tension without reopening the leak.

## Decision

Replace the single fixed-string dead-end with **four branches**, plus the one rule that keeps
the model honest while it talks:

1. **Near-miss → offer the closest real roles.** Broadened recall (Lane A3) now returns
   candidate occupations even for loose/partial queries; the model narrates **only those
   retrieved roles**, cited. Grounded, not a dead-end.
2. **Too vague → ask one focused clarifying question** (e.g. an interest prompt). The model
   may ask freely.
3. **Truly off-topic → a warm redirect** naming what the bot *can* do (its own capabilities),
   naming no occupation it did not retrieve.
4. **In scope but data absent → an honest-limitation reply** — says the data doesn't cover it,
   distinct from out-of-scope; offers nothing invented.

**The ask-vs-assert boundary (what replaces the fixed string):** the model may **ask**
questions freely, but may only **assert a fact** — an occupation, a requirement, a salary, a
skill — that came from a **retrieved** O\*NET record. A clarifying question or redirect
therefore *cannot* fabricate, because it states no facts; a grounded answer states only
retrieved facts. This preserves ADR-0003's guarantee while allowing conversation.

**What carries over from ADR-0003:** retrieval still runs first; the **out-of-scope (3)** and
**honest-limitation (4)** branches — which have no retrieved occupations to offer — stay
**deterministic / templated** (no model free-association about data). Only the branches where
the model *asks* (2) or *narrates retrieved roles* (1) involve model-written prose, and both
are structurally fabrication-safe under the ask-vs-assert rule.

## Alternatives considered

- **Keep the fixed-string dead-end** (ADR-0003 as-is). Rejected: it is the dead-end this
  iteration exists to fix — honest but unhelpful; a coach offers the closest real thing or
  asks, it doesn't just stop.
- **Let the model talk freely on all no-data paths** (pre-0003 behaviour). Rejected: that is
  exactly the grounding leak ADR-0003 closed.
- **Harden the prompt only.** Rejected (as in 0003): a prompt rule the model can still
  violate; we keep the boundary structural — assert only retrieved facts; off-scope and
  limitation stay templated.

## Consequences

- **Positive:** no path dead-ends; the near-miss path coaches toward real roles; vague input
  gets a focusing question; the grounding guarantee is preserved by the ask-vs-assert boundary.
- **Negative:** more branches to classify (Lane B1/B2) and to test; the model now writes prose
  on two of the four no-data branches, so the eval (Lane D) must confirm it never asserts an
  un-retrieved fact — the groundedness cases guard this.
- **Neutral:** the out-of-scope and honest-limitation replies stay templated, so they read
  slightly less conversational — the trade ADR-0003 already accepted, now scoped to just those
  two branches.

## Links

- **Amends ADR-0003** (decision 3). Builds on ADR-0001, ADR-0008 (safety in code).
- Recall that feeds branch 1: Lane A3. Intents: Lane B1 · branches: Lane B2 · ask-vs-assert:
  Lane B3 · verification (groundedness + branch routing): Lane D.
- Responsible-AI guardrails (outcome/earnings/"which is better"): separate — Lane B4,
  build-plan §4. Conversation memory: ADR-0004 (not re-opened here).
