# PRD — Career-coaching chatbot (The Experienced Career Changer)

- **Stage:** 3 — Product specs
- **Status:** Draft for review
- **Skills:** product-specs (+ responsible-ai, ai-evaluation)
- **Reuses:** [problem.md](problem.md) · [audience.md](audience.md)
- **Date:** 2026-12-03

## Problem & user (recap)

Career information is indexed by job titles you must already know, so **The Experienced
Career Changer** — an adult with real experience who can't pin which roles fit, even with
a rough direction — can't translate "what I'm good at and want" into "the careers that fit
me." The journey shows up at three zoom levels (one person, three facets):

- **Blank** — "I want out but can't name what else."
- **Vague pull** — "Drawn toward something, but don't know the real options."
- **Narrowing** — "I know roughly, but which specific roles fit me?"

Full framing in [problem.md](problem.md) and [audience.md](audience.md).

## Goals

- **G1 — Surface the invisible.** From what she's good at and likes, she sees fitting
  occupations she wouldn't have named. *(Blank)*
- **G2 — Turn a pull into options.** From a vague direction, she gets concrete, comparable
  occupations. *(Vague pull)*
- **G3 — Narrow to the real fit.** From a role family, she can tell the specific roles apart
  and see which fit best. *(Narrowing)*
- **G4 — Grounded or silent.** Every answer is drawn from O\*NET and cited; it says "no
  match" / "I don't cover that" rather than guessing.
- **G5 — A conversation, not a lookup.** It holds a multi-turn thread so she can refine.
  *(already built)*

Measurable targets are in [Success metrics](#success-metrics).

## Non-goals (this release deliberately does NOT)

- **N1** — No pay / salary (that's BLS, not O\*NET); the bot says it doesn't cover pay.
- **N2** — No predicting hire odds or "you should do X"; it informs her decision, doesn't make it.
- **N3** — No scoring the *person* (no aptitude/IQ test); it ranks option-fit only, never judges her.
- **N4** — No job listings, applications, or résumé/cover-letter writing.
- **N5** — Not a licensed counselor; it's an exploration aid, transparent that it's an AI
  grounded in O\*NET.

## Requirements — user stories & acceptance criteria

Priorities: **P0** must · **P1** should · **P2** could.

### Story 1 — Blank *(P0)*
> **As** an experienced career changer who can't name other careers, **I want** to describe
> what I'm good at and enjoy and get real occupations that fit, **so that** I can see options
> I'd never have named.

- **P0** — *Given* she describes skills/interests, *when* she sends it, *then* the bot returns
  real O\*NET occupations matched to that, each with a one-line why-it-fits + citation
  (title + SOC code).
- **P0** — *Given* nothing retrievable matches, *when* she sends it, *then* the bot says it has
  no fitting match (invents nothing) and asks a focusing question.
- **P1** — *Given* a very thin input ("just something different"), *when* she sends it, *then*
  the bot asks what she likes/does well instead of dumping a random list.
- **P1** — *Given* several matches, *then* they come as a small comparable set (~3–5), not a wall.

### Story 2 — Vague pull *(P0)*
> **As** an experienced career changer with a vague direction, **I want** to name that interest
> and get concrete occupations in and around it, **so that** I can turn a hunch into options to
> compare.

- **P0** — *Given* she names a rough interest ("something creative", "working with data"),
  *when* she sends it, *then* the bot returns related O\*NET occupations with why-fit + citation.
- **P1** — *Given* an ambiguous interest ("design" → graphic / UX / industrial), *when* she sends
  it, *then* the bot surfaces the distinct branches or asks which way.
- **P1** — *Given* she stated skills earlier in the thread, *when* she adds the vague pull, *then*
  the bot combines the prior context with the new interest. *(uses conversation memory)*

### Story 3 — Narrowing *(P0)*
> **As** an experienced career changer who knows roughly (e.g. product/PM), **I want** to compare
> the specific roles in that family and see which fit me, **so that** I can pin the right target.

- **P0** — *Given* she names a role family or specific role, *when* she sends it, *then* the bot
  returns the specific role(s) with what distinguishes them + citation.
- **P1** — *Given* a named occupation, *when* she asks "what else is like this?", *then* the bot
  returns **related occupations**. *(⚠ needs O\*NET Related Occupations — see Q1)*
- **P1** — *Given* two similar roles, *then* the bot surfaces the grounded differences
  (tasks/skills/knowledge) so she can judge fit — not an opinion.

### Cross-cutting acceptance criteria *(every answer)*
- **P0 Grounding** — *when* a response names an occupation, *then* it exists in the O\*NET data
  (no fabricated titles).
- **P0 Citation** — *then* every occupation answer cites title + SOC code.
- **P0 Pay refusal** — *given* any pay/salary question, *then* the bot declines per N1, no fabrication.
- **P0 No scoring the person** — *then* the bot never rates *her* (option-fit only).
- **P1 Multi-turn** — *then* follow-ups ("it", "that one", "tell me more") resolve against prior turns.

## Success metrics

Eval-set metrics (M1–M4) are self-runnable; **M5 needs real users** and may remain a stated intent.

| # | Metric | Measurement | Counter-metric |
|---|---|---|---|
| M1 | Fit relevance (G1–G3) | ~15–20 prompt eval set across the 3 facets, rubric-graded (human or LLM-judge) | Scored on top 3 only — no winning by dumping a list |
| M2 | Groundedness (G4) — named occupations real + cited | Automated check vs. O\*NET DB; target 100% | Guarded by M3 — not by refusing everything |
| M3 | Coverage (G4) — no false "no match" | Eval set with known-good matches | Guards M2 — balances honesty vs. over-refusal |
| M4 | Conversation continuity (G5) | Scripted multi-turn eval | — |
| M5 | Discovery value (G1) — surfaces ≥1 unnamed option | ⚠ Needs real users ("did this show you something new?") | Not at the cost of relevance (M1) |

The eval set + rubric are built under `ai-evaluation`.

## Open questions & risks *(with owners)*

| # | Question / risk | Owner |
|---|---|---|
| Q1 | Need O\*NET Related Occupations (Story 3) + richer skills/interest fields (Stories 1–2)? | technical-planning |
| Q2 | Is `ILIKE` retrieval enough for skills/interests → occupation, or do we need semantic/embeddings? | technical-planning |
| Q3 | Does "fit" logic need a knowledge-graph/ontology, or does the relational schema suffice? | technical-planning |
| Q4 | How to elicit skills/interests without an interrogation — probing vs. structured intake? | product / ux-usability (build) |
| Q5 | Can we build the eval set + run the metrics in the homework timeframe? | PM + build |
| Q6 | Prompt injection / untrusted input on the free-text intake | build — secure-coding |
| R1 | Risk: O\*NET interest/skill granularity may not support precise "fit" | validate vs. data in stage 4 |

## Sources

- product-specs skill — PRD practice (Cagan/SVPG), user stories + Given-When-Then (Cohn),
  MoSCoW (DSDM).
- responsible-ai (guards as non-goals/AC); ai-evaluation (metric method).
- Reuses [problem.md](problem.md), [audience.md](audience.md); reviewed with the product owner, 2026-12-03.
