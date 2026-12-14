# User Stories — The Experienced Career Changer (discovery + transition)

- **Stage:** Requirements — our own user stories (Lane S)
- **Status:** Draft for review
- **Skills:** product-specs (stories + acceptance criteria) · mvp-scoping (Given/When/Then + MoSCoW) · responsible-ai (guardrails as criteria)
- **Reuses:** [problem.md](problem.md) · [audience.md](audience.md) · [prd.md](prd.md)
- **Parts list:** [build-plan.md](../build-plan.md) §5 (the catalogue of UI parts these stories arrange)
- **Date:** 2026-12-14

> **What this file is — and isn't.** These are *our* user stories for the mid-life career
> changer, written to drive our own screen flow ([flow.md](flow.md)) and to tell the other lanes
> what each answer must contain. They are **not** the teacher's stories. §5 of the build plan is a
> *parts list*; these stories decide which parts we use and in what order.
>
> **Grounding discipline.** Every acceptance criterion below only promises what the current,
> simplified build actually funds (relational DB, no graph, no MCP). Where a criterion depends on a
> specific data load or function, it is named so Lanes A and B can trace it. We do **not** promise
> multi-hop career "paths" — that needed the graph we parked (see S5).

---

## The arc — one person, two phases

From [audience.md](audience.md): this is one person at different moments, not separate audiences.
The stories follow her journey.

- **Phase 1 — Discovery:** she doesn't have a target yet. She moves **Blank → Vague pull →
  Narrowing** until she can name a real occupation.
- **Phase 2 — Transition:** she now has a target. She asks **"is this move realistic?"** (what
  transfers, what the gap is) and **"where could this lead?"** (adjacent roles).
- **Cross-cutting:** the coaching behaviour and the responsible-AI boundary that hold on *every*
  answer in both phases.

## Priorities (MoSCoW)

- **P0 — Must:** the release fails its purpose without it.
- **P1 — Should:** important; included if it doesn't threaten a Must.
- **P2 — Could:** nice, cut first under pressure.

Each acceptance criterion carries its own priority, because a story can be Must while one of its
refinements is only Should.

---

## Phase 1 — Discovery

### S1 — Blank *(story priority: P0)*

> **As** an experienced career changer who can't name other careers, **I want** to describe what
> I'm good at and what I enjoy and get real occupations that fit, **so that** I can see options I'd
> never have named myself.

**Acceptance criteria**

- **P0** — *Given* she describes skills and/or interests in free text, *when* she sends it, *then*
  the bot returns real O\*NET occupations matched to that input (via importance-weighted skill
  overlap and RIASEC interest high-point), each with a one-line, grounded *why-it-fits* and a
  citation (occupation title + SOC code).
- **P0** — *Given* nothing retrievable matches, *when* she sends it, *then* the bot says it has no
  fitting match, invents no occupation, and asks one focusing question (handled fully in **S6**).
- **P1** — *Given* several matches, *when* they are returned, *then* they come as a small
  comparable set (~3–5), not a wall of results.
- **P1** — *Given* a very thin input ("just something different"), *when* she sends it, *then* the
  bot asks what she likes or does well instead of dumping a generic list (clarify branch, **S6**).
- **P2** — *Given* a returned occupation, *when* she reads it, *then* she can expand it for more
  day-to-day detail without leaving the thread.

*Parts (§5):* text input + example prompts · occupation answer block · loading indicator.
*Depends on:* Lane A (recall A3, interest high-point A2), Lane B (intent + answer assembly).

---

### S2 — Vague pull *(story priority: P0)*

> **As** an experienced career changer with only a rough direction, **I want** to name that
> interest and get concrete occupations in and around it, **so that** I can turn a hunch into real
> options to compare.

**Acceptance criteria**

- **P0** — *Given* she names a rough interest ("something creative", "working with data"), *when*
  she sends it, *then* the bot returns related O\*NET occupations with a grounded *why-it-fits* and
  a citation (title + SOC code).
- **P1** — *Given* an ambiguous interest ("design" → graphic / UX / industrial), *when* she sends
  it, *then* the bot surfaces the distinct branches or asks which way she leans — it does not
  silently pick one. *(This is the disambiguation behaviour folded in from handover Story A.)*
- **P1** — *Given* she stated skills earlier in the thread, *when* she adds the vague pull, *then*
  the bot combines the prior context with the new interest rather than treating it as a fresh
  start. *(Uses conversation memory — see S8.)*

*Parts (§5):* text input + examples · disambiguation control ("which did you mean?") · answer
block.
*Depends on:* Lane A (recall A3), Lane B (intents: clarify, disambiguate).

---

### S3 — Narrowing *(story priority: P0)*

> **As** an experienced career changer who knows roughly where I'm headed (e.g. a role family like
> product/PM), **I want** to compare the specific roles in that family and see what distinguishes
> them, **so that** I can pin a concrete target.

**Acceptance criteria**

- **P0** — *Given* she names a role family or a specific role, *when* she sends it, *then* the bot
  returns the specific role(s) with what distinguishes them (grounded in tasks / skills /
  knowledge) and a citation (title + SOC code).
- **P1** — *Given* two similar roles, *when* she asks how they differ, *then* the bot surfaces the
  grounded differences (tasks, skills, knowledge) so she can judge fit — it states differences, not
  an opinion on which is "better" (guardrail in **S7**).
- **P1** — *Given* her stated direction is itself ambiguous, *when* she sends it, *then* the bot
  disambiguates before narrowing (shared with S2's disambiguation).

*Parts (§5):* answer block · disambiguation control · (COULD) side-by-side compare table.
*Depends on:* Lane A (recall A3), Lane B (intent: narrowing/related).

---

## Phase 2 — Transition

### S4 — Cost of the move *(story priority: P0)*

> **As** a changer eyeing a target role, **I want** to see what of my experience transfers, where
> my gap is, and the education or experience the target typically needs, **so that** I understand
> the real cost of the move before committing.

**Acceptance criteria**

- **P0** — *Given* a target role and her current role or skills, *when* she asks about the move,
  *then* the bot shows three grounded, cited blocks:
  - **(a) What transfers** — attributes genuinely shared between source and target (skills,
    abilities, work activities).
  - **(b) The gap** — attributes the target requires that she lacks *or holds at a lower level* —
    level-aware, not just present/absent (uses skill *level*, not only importance).
  - **(c) Typical preparation** — the education / training / experience the target usually needs,
    from O\*NET's ETE data.
- **P1** — *Given* a large preparation jump (e.g. a Job Zone 2 → 4 step), *when* the move is shown,
  *then* the bot flags the scale of that step honestly, without predicting whether she'll succeed
  (guardrail in **S7**).
- **P0 (guard)** — *Given* any transition answer, *when* it is returned, *then* it describes
  **option-fit and requirements only** — it never rates or scores *her* aptitude (responsible-AI
  N3, enforced in **S7**).
- **P1** — *Given* the data doesn't cover an attribute the move would need, *when* she asks, *then*
  the bot states that limit honestly rather than filling the gap with a guess (honest-limitation,
  **S6**).

*Parts (§5):* transition view (transferable skills + gaps) · citation chips · (COULD) staged plan
cards.
*Depends on:* Lane A (A2b expanded data: skill levels, abilities, work activities + DWA, knowledge,
ETE, work context/styles; A5 transfer/gap functions — level-aware), Lane B (intent: transition).

---

### S5 — Related / bridge roles *(story priority: P1)*

> **As** a changer looking at a role, **I want** to see the real occupations next to it, **so
> that** I can picture where this could lead without leaping blindly.

**Acceptance criteria**

- **P1** — *Given* a named occupation, *when* she asks "what else is like this?" / "where could
  this lead?", *then* the bot returns its **related occupations** (single-hop, from O\*NET's
  related-occupations crosswalk), each with a citation (title + SOC code).
- **P1** — *Given* each related role, *when* it is shown, *then* the bot gives a short grounded
  reason it's a sensible neighbour (shared skills or O\*NET relatedness) — not a bare list.
- **P0** — *Given* no grounded related roles exist for that occupation, *when* she asks, *then* the
  bot says so rather than inventing neighbours.

> **Scope note (why single-hop).** We deliberately shrank this from the handover's multi-hop
> "stepping-stone path" (entry → bridge → target). That needed the ontology / recursive-SQL graph
> we parked. This single-hop version is grounded in `getRelatedOccupations` (Lane A4), which the
> build actually funds. A multi-hop path is explicitly **out of scope** for this release — see
> *Open questions*.

*Parts (§5):* answer block with related-roles list · citation chips.
*Depends on:* Lane A (A1 related-occupations table live; A4 `getRelatedOccupations`), Lane B
(intent: related).

---

## Cross-cutting stories (hold on every answer, both phases)

These earn story-level visibility — not footnotes — because the whole point of this rebuild is
"coach, not a dead-end search box," plus the responsible-AI boundary on advice about a life
decision.

### S6 — Grounded or silent, and never a dead-end *(story priority: P0)*

> **As** the changer, **I want** every answer to be real and cited, and **I want** a stuck moment
> to still move me forward, **so that** I can trust what I'm told and never hit a wall.

**Acceptance criteria**

- **P0 (grounding)** — *Given* any answer that names an occupation or states a fact, *when* it is
  returned, *then* that occupation/fact exists in the retrieved O\*NET data (no fabricated titles
  or figures), and the answer carries a citation (title + SOC code).
- **P0 (no dead-end)** — *Given* the bot can't directly answer, *when* it responds, *then* it takes
  exactly one of four coaching branches, never a bare stop:
  - **(a) Near-miss** → offers the closest *real* roles it does have ("did you mean…?").
  - **(b) Too vague** → asks one focused clarifying question (e.g. an interest prompt).
  - **(c) Off-topic** → a warm redirect naming what the bot *can* do (out-of-scope).
  - **(d) In scope but data absent** → an honest-limitation reply that says what it can't cover
    (distinct from off-topic).
- **P0** — *Given* branch (a)/(b)/(c)/(d), *when* it responds, *then* the clarifying text makes no
  factual claim about any occupation that wasn't retrieved (ask-vs-assert boundary — Lane B3).

*Parts (§5):* grounded no-match (closest real roles) · out-of-scope redirect · honest-limitation
message · citation chips.
*Depends on:* Lane A (recall A3), Lane B (B2 no-match/out-of-scope/limitation, B3 ask-vs-assert).

---

### S7 — Responsible-AI guardrails *(story priority: P0)*

> **As** a person making a real life decision, **I want** the bot to stay in its lane and be honest
> about what it is, **so that** it informs my choice without overstepping or misleading me.

**Acceptance criteria**

- **P0** — *Given* she asks the bot to predict an outcome ("will I get the job?", "will I be good
  at this?"), *when* she sends it, *then* the bot declines to predict and redirects to what it can
  ground (requirements, fit, what transfers). *(No outcome prediction — N2.)*
- **P0** — *Given* she asks about pay/salary/earnings, *when* she sends it, *then* the bot says it
  doesn't cover pay and offers what it does cover — it never invents a figure. *(No earnings — N1;
  pay is BLS, not O\*NET.)*
- **P0** — *Given* any answer, *when* it is returned, *then* it never scores or rates *her*
  (no aptitude/IQ judgement) — it ranks option-fit only. *(No scoring the person — N3.)*
- **P0** — *Given* she asks "which job is better for me?", *when* she sends it, *then* the bot
  surfaces grounded differences and lets *her* judge — it doesn't declare a winner for her.
- **P0 (disclosure)** — *Given* she uses the app, *when* she first engages, *then* it is clear this
  is an AI assistant grounded in U.S. DOL O\*NET data, not a human counselor. *(N5.)*

*Parts (§5):* responsible-AI guardrail messages · sensitive-input empathy message · an "it's an AI
on O\*NET" disclosure in the interface.
*Depends on:* Lane B (B4 guardrails), Lane C (disclosure placement).

---

### S8 — Conversation continuity *(story priority: P1)*

> **As** the changer refining my thinking, **I want** follow-ups to pick up where we were, **so
> that** I can go deeper without repeating myself.

**Acceptance criteria**

- **P1** — *Given* a prior turn named an occupation, *when* she asks a follow-up with a pronoun or
  shorthand ("that one", "what about the education?"), *then* the bot resolves it against the
  recent thread rather than asking her to restate.
- **P1** — *Given* she stated skills/interests earlier, *when* she adds new input later, *then* the
  bot carries the earlier context forward (shared with S2's memory criterion).

*Parts (§5):* multi-turn continuity (standing on every part).
*Depends on:* Lane B/C (keep sending recent history — C3).

---

## MoSCoW summary

| Story | Phase | Story priority | What it must do at minimum (P0 core) |
|---|---|---|---|
| S1 Blank | Discovery | **P0 Must** | Skills/interests → real, cited matches; no-match coaches |
| S2 Vague pull | Discovery | **P0 Must** | Rough interest → cited related occupations |
| S3 Narrowing | Discovery | **P0 Must** | Role family → specific roles + grounded differences |
| S4 Cost of the move | Transition | **P0 Must** | Transfer + level-aware gap + typical prep, all cited; never rates her |
| S5 Related / bridge roles | Transition | **P1 Should** | Single-hop related occupations, cited; honest when none |
| S6 Grounded, no dead-end | Cross-cutting | **P0 Must** | Grounding + citation; four coaching branches, no bare stop |
| S7 Guardrails | Cross-cutting | **P0 Must** | No prediction / earnings / person-scoring / "better for you"; AI disclosed |
| S8 Continuity | Cross-cutting | **P1 Should** | Follow-ups resolve against the thread |

**The MVP cut:** S1–S4, S6, S7 are the Must spine (discovery + the realistic-move answer + the
coaching and safety that make it trustworthy). S5 and S8 are Should — included unless they threaten
the spine.

---

## Traceability

- **To the parts list (§5):** each story lists the *Parts (§5)* it draws on, so Lane C can map
  stories → screens. MUST parts all trace to S1–S4, S6, S7; SHOULD parts (transition view, honest
  limitation, empathy) to S4, S6, S7; COULD parts (compare table, staged cards) to S3, S4.
- **To the lanes:** each story's *Depends on* line names the Lane A data/functions and Lane B
  intents it needs, so a gap in a story surfaces as a gap in a lane.
- **To the PRD:** S1–S3 extend prd.md Stories 1–3; S4–S5 realise the transition scope (D5); S6–S7
  promote the PRD's cross-cutting criteria to stories.

## Open questions

*All resolved — no open requirements questions for Lane S.*

| # | Question | Resolution |
|---|---|---|
| Q1 | Multi-hop career *paths* (handover Story C) vs. single-hop related roles (S5)? | **Resolved 2026-12-14 (Val): single-hop related roles approved for the submission.** Multi-hop paths stay out of scope (consistent with the build plan; the recursive-SQL/graph mechanism is in the discard column). Revisit only if the graph decision is ever reopened. |
| Q2 | Structured (multi-select interest) vs. free-text intake? | **Resolved (flow.md): free-text first; the structured interest picker is the clarify fallback.** |
| Q3 | Disclosure placement (S7)? | **Resolved (flow.md): persistent line near the input + a one-time opening note.** |

## Sources

- **product-specs** skill — user stories + acceptance criteria (Given/When/Then), problem-anchored
  structure.
- **mvp-scoping** skill — MoSCoW cut; Given/When/Then acceptance criteria.
- **responsible-ai** skill — the guardrails in S7 and the grounded-or-silent discipline in S6
  (advice about a life decision).
- Reuses [problem.md](problem.md), [audience.md](audience.md), [prd.md](prd.md); parts from
  [build-plan.md](../build-plan.md) §5. Handover Stories A/B/C audited and adapted (A folded into
  S3; C shrunk to S5), per the build plan's "audit first, then place" rule.
