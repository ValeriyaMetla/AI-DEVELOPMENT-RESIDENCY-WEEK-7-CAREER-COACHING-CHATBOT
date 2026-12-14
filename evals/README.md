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

- **The D2 harness (scaffolded):**
  - **[`run.mjs`](run.mjs)** — the runner + regression gate. Grades every case per metric, prints a
    per-case line and a per-metric summary, and **exits non-zero if any code check fails** so it can
    block a regression like a failing test blocks a merge.
  - **[`graders.mjs`](graders.mjs)** — one function per check. Deterministic **code** graders run now
    (routing/branch, citation presence, the pay guardrail, AI/O\*NET disclosure, input-as-data,
    role coverage). The open-ended quality metrics (E1 relevance, E3 transfer/gap, E7 empathy) are a
    **judge stub** — reported but not yet graded, until an LLM-judge is built and validated against
    human labels.
  - **[`adapter.mjs`](adapter.mjs)** — the seam to the bot. `--mock` reads a fixture; `--live` (the
    real bot) is deliberately not wired yet and throws. The response contract it assumes is
    documented at the top of the file.
  - **[`fixtures/mock-responses.json`](fixtures/mock-responses.json)** — a *good-bot* response per
    case, so a mock run is green. Swap for real `/api/chat` output at integration.

## Running it

```bash
node evals/run.mjs                      # mock mode (default fixture) — green
node evals/run.mjs --responses <file>   # grade a different captured response set
node evals/run.mjs --live               # the real bot — not wired yet (throws)
```

A `--live` responder is the one piece that waits on **Lanes A + B**: point it at `POST /api/chat`
(Lane B) once the bot answers, and the same graders run against real output. The LLM-judge for
E1/E3/E7 is the other open task — build it, then validate it against ~30 human-labelled outputs
before trusting its scores.

## What's coming (build-plan Lane D)

- **Wire `--live`** to the real bot and replace the mock fixture with a captured baseline.
- **Build + validate the LLM-judge** for E1/E3/E7 (pin model + rubric version).
- **D3 — verify pass:** final hands-on check in the browser preview before deploy.
- **D3 — verify pass:** final hands-on check in the browser preview before deploy.

## Maintainer

Lane D. Changes to the metrics are an audit decision — update `success-criteria.md` and record why.
