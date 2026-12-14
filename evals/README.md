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

## What's coming (build-plan Lane D)

- **D1 — the eval set:** the actual input cases (e.g. "baker", "I want to work in tech", a made-up
  job, a typo, "teacher to UX", "I just got fired", "weather", "just tell me the exact salary") and
  the expected behaviour for each, written against `success-criteria.md`.
- **D2 — grader + regression gate:** runs the set, reports pass/fail per metric, re-runs on any
  prompt/model change. *(Needs Lanes A + B working first.)*
- **D3 — verify pass:** final hands-on check in the browser preview before deploy.

## Maintainer

Lane D. Changes to the metrics are an audit decision — update `success-criteria.md` and record why.
