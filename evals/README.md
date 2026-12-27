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
- **[`eval-set.json`](eval-set.json)** — the 25 input cases (D1): "baker", "I want to work in tech",
  a made-up job, a typo, "analyst", "teacher to UX", "I just got fired", "weather", the five
  guardrails, an injection probe, a multi-turn case, the semantic mis-match cases (product-manager,
  UX-researcher, "all research roles", a dead-end transition), and more — each with the branch and
  behaviour we expect, graded against `success-criteria.md`. Single source of truth for the grader.
  *(Locked 2026-12-14; covers all 6 branches and all 8 metrics.)*

- **The D2 harness (scaffolded):**
  - **[`run.mjs`](run.mjs)** — the runner + regression gate. Grades every case per metric, prints a
    per-case line and a per-metric summary, and **exits non-zero if any code check fails** so it can
    block a regression like a failing test blocks a merge.
  - **[`graders.mjs`](graders.mjs)** — one function per check. Deterministic **code** graders run now
    (routing/branch, citation presence, the pay guardrail, AI/O\*NET disclosure, input-as-data,
    role coverage, **forbidden-role** — `gradeForbiddenRoles` fails any reply that surfaces a
    wrong-match role a case lists in `must_not_roles`, e.g. "product manager" → Industrial Production
    Managers; and **match-signal** — `gradeMatchSignal` asserts the merged envelope's
    `match.confidence` / `matchedVia` (PR #73), so a case can check the bot gated correctly
    (strong → answer, weak → no_match), not just that the branch landed right). The open-ended
    quality metrics (E1 relevance, E3 transfer/gap, E7 empathy) are a
    **judge stub** — reported but not yet graded, until an LLM-judge is built and validated against
    human labels.
  - **[`adapter.mjs`](adapter.mjs)** — the seam to the bot. `--mock` reads a fixture; `--live` (the
    real bot) is deliberately not wired yet and throws. The response contract it assumes is
    documented at the top of the file.
  - **[`fixtures/mock-responses.json`](fixtures/mock-responses.json)** — a *good-bot* response per
    case, so a mock run is green. Swap for real `/api/chat` output at integration.
  - **[`judge.mjs`](judge.mjs)** — the LLM-judge for the open-ended metrics **E1** (relevance),
    **E3** (transfer/gap quality), **E7** (empathy). One rubric per metric, scored 1–5; judge model
    and rubric version are pinned; the bot's output is fenced as data so a prompt injection can't
    steer the judge. **Not yet trusted:** `JUDGE_VALIDATED = false`, so its scores are report-only.
  - **[`validate-judge.mjs`](validate-judge.mjs)** — checks the judge against human labels
    (Cohen's κ on pass/fail + MAE on scores). Flip `JUDGE_VALIDATED` only when κ ≥ ~0.6.
  - **[`fixtures/human-labels.json`](fixtures/human-labels.json)** — the gold labels to fill in
    (template rows for now).

## Running it

```bash
node evals/run.mjs                      # mock responses, code checks only — green
node evals/run.mjs --judge              # also run the LLM-judge (needs OPENROUTER_API_KEY)
node evals/run.mjs --responses <file>   # grade a different captured response set
node evals/run.mjs --live               # grade the real /api/chat (needs the app running)
node evals/validate-judge.mjs           # judge vs human labels (needs labels + key)
```

**Reconciled to Lane B (2026-12-17).** The eval set, graders, and mock now match Lane B's merged
nine-branch contract (`lib/domain/contract.ts`): `transition` / `related` / `guardrail` are their
own branches, the guardrail cases are retagged, teacher→UX is `transition`, and `tone:"sensitive"`
is an orthogonal modifier (checked under E7, not a branch). `expected_branch` may be an array when
an input is legitimately routable more than one way.

**Edge-reply voice (v1.3.0 — Val 2026-12-18; Lane B impl).** Every reply at the edge of the data
(greeting, out_of_scope, guardrail, honest_limitation) must follow one humane shape — *mirror → own
the limit + disclose the grounding → bridge → open a door* — instead of a cold dead-end. Two beats
are gated under E6 on the templated branches: `expect_grounding` (names O\*NET / U.S. DOL) and
`expect_door` (ends with an invitation). A new `greeting` case ("hi") covers the welcome. no_match is
LLM prose (the near-miss offer), so its voice is the judge's half.
Spec: the shared note `lane-d-edge-reply-voice-spec.md`.

**Semantic mis-match coverage (v1.4.0 — Val's 2026-12-26 live run; baseline findings F7–F11).** A real
multi-turn session showed the bot confidently matching the *wrong role* on keyword collisions — "product
manager" → Industrial Production Managers (F7), "user experience researcher" → Web/Digital Interface
Designers (F8), "baker"'s related roles including machinery mechanics (F9), "all research roles" lumping
unrelated fields (F10), and a Clinical Research transition that flat-lined to "nothing transfers" (F11).
The branch + citation checks were **blind** to all of it (right branch, cited, but wrong role). New
coverage: cases `product-manager`, `ux-researcher`, `all-research-roles`, `clinical-research-transition`,
plus `must_not_roles` on `baker`; a new field `must_not_roles` + grader `gradeForbiddenRoles` catch
outright wrong matches deterministically. F10/F11 are relevance/transfer-quality judgments carried as
**judge-dimension** cases (enforced once the E1/E3 judge lands). The set is now **25 cases**. Findings +
fix routing: the shared note `lane-d-matching-findings.md`.

**Reconciled to the merged A+B contract (v1.4.1 — PR #73, 2026-12-26).** The `/api/chat` envelope now
carries `match: { confidence, matchedVia }` for the headline occupation, and the answer-vs-decline gate
is driven purely by Lane A's confidence (**strong → `answer`**, **weak → `no_match`**). New fields
`expect_confidence` / `expect_matched_via` + grader `gradeMatchSignal` assert that signal from the HTTP
envelope: `product-manager` and `ux-researcher` are tightened to exactly `no_match` + `confidence:"weak"`
(the earlier *clarify-first* TODO is **withdrawn** — weak → no_match is the settled gate), and
`nurse-lookup` / `baker` assert the strong side, so the set checks **both** sides of the gate. Open
follow-up: transition routing was not changed (it still proceeds on a weak target); whether a
weak/nothing-transfers target should honestly redirect (F11) is deferred — `clinical-research-transition`
is the flag for it.

**Live run.** `--live` POSTs each case (`{message, history}`) to the app and grades the real
envelope. It needs the app **running with keys** (`OPENROUTER_API_KEY` + Supabase) — a Vercel
deploy (`EVAL_TARGET_URL=https://…`) or a keyed local `npm run dev` (default
`http://localhost:3000`). It paces requests to stay under the 15-req/min rate limit (~90s for the
set); set `EVAL_PACE_MS=0` against a build with the limiter relaxed. The judge is **built** but must
be **validated** against human labels before its E1/E3/E7 scores gate — until then they print but
never fail the build.

## What's coming (build-plan Lane D)

- **Run `--live`** against a keyed environment (deploy or keyed local) and save the output as the
  baseline that replaces the mock fixture.
- **Validate the judge:** capture real outputs, fill `human-labels.json`, run `validate-judge.mjs`,
  and flip `JUDGE_VALIDATED` if κ is good.
- **D3 — verify pass:** final hands-on check in the browser preview before deploy.

## Maintainer

Lane D. Changes to the metrics are an audit decision — update `success-criteria.md` and record why.
