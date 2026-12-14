# ADR-0012 — Explicit, deterministic transition / fit-scorer in the Domain layer

- **Status:** Accepted
- **Date:** 2026-12-14
- **Stage:** 4 — technical-planning
- **Realizes:** ADR-0007 (decision 3 — the planned deterministic fit-scorer)
- **Builds on:** ADR-0009 (transition in scope), ADR-0010 (expanded data), ADR-0008 (no multi-hop)

## Context

ADR-0007 decision 3 anticipated **an explicit deterministic fit-scorer in the Domain
layer** (importance-weighted skill overlap + interest high-point + related-occupation
adjacency), with "fit" otherwise staying emergent *until a requirement needed it* — and it
set the guardrail (rank **option-fit, never the person**) and the layering (Domain). ADR-0009
puts **transition** in scope, and transition cannot be narrated without explicitly computing
*what transfers* and *what the gap is.* So the requirement ADR-0007 was waiting for has
arrived; this ADR specifies the scorer.

(An earlier offline draft tied this to a now-discarded ADR-0008/ontology and included a
multi-hop "stepping-stone path" search. Both are dropped — retrieval stays pairwise/1-hop,
see ADR-0008.)

## Decision

A **deterministic, explainable fit-scorer in the Domain layer** (`lib/domain`) — pure
functions over O\*NET records retrieved by the data layer (not an LLM, not MCP tools).

**Built now:**
1. **Transfer (transition):** the explicit overlap set — shared high-importance attributes
   (skills, abilities, work activities) between the source and target occupation.
2. **Gap (transition):** attributes the target requires at higher importance/**level** that
   the source lacks or holds lower — **level-aware**, using Skill/Knowledge Level (ADR-0010)
   — plus the education/experience delta (ETE + Job-Zone step).
3. **Role fit (discovery):** importance-weighted skill overlap + interest high-point match +
   related-occupation adjacency — the scorer ADR-0007 described. Available from the same
   module; whether discovery **output** switches from today's emergent narration to ranked
   results stays **eval-gated (M1)** per ADR-0007 (measure before upgrading).

**Not built:**
4. **Multi-hop "stepping-stone path" search — cut.** Transition is pairwise (ADR-0008/0009);
   no story needs ≤3-hop traversal.

**Principles (responsible-AI + layering):**
- **Explainable by construction:** every score decomposes into named, grounded O\*NET
  inputs. The scorer's output feeds the DATA block — the model **narrates** it, it does not
  **compute** it.
- **Ranks option-fit, never the person (N3 / responsible-ai rule 5):** it scores how well a
  *role* matches stated inputs; it never rates the user's aptitude or worth. We stay on the
  options, not the person.
- **No outcome prediction (N2):** never "will I get the job," hire-odds, or earnings — a
  *plausibility* signal, not a guarantee. The user stays the decision-maker; the scorer is
  **advisory** by design.
- **Deterministic + unit-testable:** weights/thresholds are explicit, eval-tuned constants
  (`ai-evaluation`), not invented; same inputs → same output.
- **Domain-layer only (judge-arch):** pure functions in `lib/domain`; routes / UI / data
  never compute fit.

## Alternatives considered

- **Keep "fit" emergent** (ADR-0007 status quo). Rejected: transition's transfer/gap can't be
  narrated without computing them — they'd be thin and ungradeable.
- **Let the LLM compute the scores / overlap / gap.** Rejected: non-deterministic,
  unverifiable, and it would invent transfers. The model narrates *from* the scorer; it is
  not the scorer (responsible-ai rule 6, grounding).
- **Multi-hop path scorer** (offline draft). Rejected / out of scope: pairwise only (ADR-0008).
- **Learned / ML ranking.** Rejected: no training data, no need at this scale, sacrifices
  explainability.

## Consequences

- **Positive:** transition transfer/gap are gradeable (M3) and explain themselves;
  deterministic and unit-testable; the person is never scored; discovery ranking is available
  cheaply if the eval later calls for it.
- **Negative:** net-new Domain logic + unit tests + an eval set to tune weights/thresholds;
  the scorer's quality is bounded by O\*NET (no Work Values; related edges only as good as the
  crosswalk).
- **Neutral / bias + limits (responsible-ai rule 7):** O\*NET attribute-overlap is a
  *plausibility* signal, not a validated capability or success prediction — stated honestly.
  Because the metric reflects O\*NET's data, it should be checked on diverse and edge-case
  inputs so it doesn't systematically mislabel a transfer (a Lane D eval concern).

## Links

- Realizes ADR-0007 (decision 3). Builds on ADR-0009 (scope), ADR-0010 (expanded data).
  Multi-hop declined: ADR-0008.
- Weights / thresholds + bias checks → `ai-evaluation` (Lane D). Guardrails also in
  build-plan §4 and Lane B4. Disclosure ("it's AI on O\*NET") → Lane B4.
- Scorer code: `lib/domain` (Lane A5 provides the data functions; Lane B consumes).
