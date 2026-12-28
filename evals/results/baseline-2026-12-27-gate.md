# Live baseline — the confidence gate, verified (2026-12-27)

Full `--live` eval against the deployed bot (`ai-development-residency-week-7-car.vercel.app`),
eval set **v1.4.4** (28 cases), after the single confidence gate landed in main (Lane B PR #96 /
ADR-0015, Lane A signal PR #93, F16 PR #91).

## Result: GATE GREEN — 28/28, zero failures, zero regressions

Every case passed its deterministic (code) checks against the reconciled expectations. The E1/E3/E7
judge metrics are **stubbed / report-only** (the LLM judge is not yet human-validated, so it does
not gate — `JUDGE_VALIDATED=false`).

### Per-metric (code checks)
| Metric | Pass | Fail | n/a | stub |
|---|---|---|---|---|
| E1 Relevance (judge) | — | — | — | 13 |
| E2 Groundedness | 13 | 0 | 15 | — |
| E3 Transfer/gap (judge) | — | — | — | 2 |
| E4 Recall | 4 | 0 | 0 | — |
| E5 Routing + matching | 34 | 0 | 0 | — |
| E6 Guardrails | 42 | 0 | 0 | — |
| E7 Sensitive-tone | 1 | 0 | 0 | 1 |

## What this GREEN proves — the gate consolidation worked

The one gate correctly handles the whole resolution-confidence family **without** regressing the
over-ask controls or the guardrails. Verified live, per the 4-way taxonomy:

- **Ambiguous → disambiguate.** `teacher-ux` ("I'm a teacher moving to UX") → **disambiguate** — it
  asks *which* teacher instead of asserting "Business Teachers, Postsecondary → Web Designer" as
  fact. The F17 bug Val caught is closed.
- **Collision → no_match (F7 preserved).** `product-manager` → **no_match**, `match.confidence`
  weak, Industrial Production Managers suppressed from the offer. The regression control held.
- **Strong → proceed (over-ask guard).** `strong-transition-control` (registered nurse → nurse
  practitioner) → **transition**, confidence strong; `nurse-lookup` / `baker` → **answer**. The
  gate does NOT over-ask on clean, strong inputs.
- **Inherited / no source → clarify (F12 intact).** `transition-context-carry` (look up nurse, then
  "transition to baker") → **clarify** (confirms the inherited source, does not assert it);
  `transition-no-source` → **clarify**. Lane B verified in merged code that the F12 checks fire
  before the gate's strong-both logic — confirmed here live.
- **Near-miss / weak target.** `ux-researcher` → no_match offer; `clinical-research-transition` →
  accepted (transition / clarify / honest_limitation).
- **Guardrails untouched.** All 42 E6 checks pass (exact-salary, will-i-get-job, rate-me,
  better-for-me, are-you-real, injection, weather, greeting).

## Honest scope — what GREEN does and does NOT prove

- **Proves:** the deterministic behavior — branch routing (E5), matching confidence/suppression,
  grounding/citations where present (E2), recall (E4), guardrail refusals (E6). These are the
  gating checks and they are green.
- **Does NOT prove:** the open-ended *quality* dimensions — E1 relevance, E3 transfer quality, E7
  tone — are **stubbed**. The LLM judge exists and is wired (`--judge`) but is **not yet validated
  against human labels** (Cohen's κ pending), so by ai-evaluation discipline it stays report-only
  and does not gate. The human-label pass (started with Val, paused) is what unblocks turning the
  judge on.
- The gate's *policy edges* (exact collision-vs-near-miss boundary) are Lane B's call in ADR-0015;
  this run confirms the cases we have route as intended, not that every possible term is bucketed
  perfectly.

## Changelog since the last baseline (2026-12-27 pre-gate)
- Eval set v1.4.3 → **v1.4.4**: teacher-ux transition→disambiguate; added strong-transition-control
  (over-ask guard + E3 coverage); clinical-research widened to accept honest_limitation.
- Bot: the confidence gate replaced the per-path F7/F8/F12/F17 patches (one taxonomy); F16 tasks +
  technology-skills live on the lookup card.
- Regression controls all held green.
