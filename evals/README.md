# evals/ — the quality gate

This folder defines and measures whether the career-coaching chatbot actually gives good answers,
and catches regressions when a prompt or model changes. It is **Lane D** in `docs/build-plan.md`
(§6) — the quality gate the other lanes are measured against.

An LLM feature can demo well and still be wrong a fifth of the time, which you can't eyeball. These
evals are the non-deterministic counterpart to code tests: a fixed set of real inputs, each with the
behaviour we expect, run as a regression gate on every change (`ai-evaluation`).

## What's here

- **[`success-criteria.md`](success-criteria.md)** — the measurable definition of "good": the eight
  metrics (E1–E8) every answer is graded on, how each is graded, and the audit trail from the
  handover's draft metrics. **Read this first.** *(Status: locked 2026-12-14.)*
- **[`eval-set.json`](eval-set.json)** — the 20 input cases (D1): "baker", "I want to work in tech",
  a made-up job, a typo, "analyst", "teacher to UX", "I just got fired", "weather", the five
  guardrails, an injection probe, a multi-turn case, and more — each with the branch and behaviour
  we expect, graded against `success-criteria.md`. Single source of truth for the grader. *(Locked
  2026-12-14; covers all 6 branches and all 8 metrics.)*

## What's coming (build-plan Lane D)

- **D2 — grader + regression gate:** a node runner (in the style of `scripts/load.mjs`) that loads
  `eval-set.json`, grades each case per metric (code checks + LLM-judge), and reports pass/fail,
  re-running on any prompt/model change. *(Needs Lanes A + B working first.)*
- **D3 — verify pass:** final hands-on check in the browser preview before deploy.

## Maintainer

Lane D. Changes to the metrics are an audit decision — update `success-criteria.md` and record why.
