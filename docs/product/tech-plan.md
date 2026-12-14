# Tech plan — Career-coaching chatbot (stage 4)

- **Stage:** 4 — technical-planning
- **Status:** Stage-4 snapshot (2026-12-05) — superseded in part; see the note below
- **Skills:** technical-planning (+ ai-evaluation, secure-coding, responsible-ai)
- **Decides via:** [ADR-0005](../adr/0005-data-scope-related-occupations.md) (data) ·
  [ADR-0006](../adr/0006-retrieval-baseline-ilike.md) (retrieval) ·
  [ADR-0007](../adr/0007-relational-no-knowledge-graph.md) (architecture)
- **Reuses:** [prd.md](prd.md) · [problem.md](problem.md) · [audience.md](audience.md)
- **Date:** 2026-12-05

> **Reading note (added 2026-12-14).** This is the **stage-4 snapshot**. The project has since
> expanded in scope (a curated O\*NET data expansion and a career-**transition** capability), and
> the current source of truth is **[`docs/build-plan.md`](../build-plan.md)** plus **ADRs
> 0008–0013**. Three items below are now superseded and flagged inline with ⚠️: the "skip Skill
> Level" data scope (→ **ADR-0010**), the "fit stays emergent / deferred" architecture (→
> **ADR-0012**), and the "zero model calls on no-data" rule (→ **ADR-0013**). Everything else here
> still reflects the stage-4 build; for current scope (transition, rate-limiting, prompt caching,
> deploy) see the build plan.

## 1. Plan at a glance

The three questions the PRD deferred to stage 4, each decision mapped to its concrete build change.

| Area | Decision (ADR) | Build change |
|---|---|---|
| **Data (Q1)** | ⚠️ **Superseded by [ADR-0010](../adr/0010-data-scope-expansion.md):** scope now *expands* (the "skip Skill Level" call is reversed) | `occupation_related` + `IH` **plus** the curated expansion: Skill/Knowledge **Level**, Abilities, Work Activities + DWA, Work Context, Work Styles, ETE |
| **Retrieval (Q2)** | Keep three-tier `ILIKE`; upgrades eval-gated (ADR-0006) | No retrieval change now; add `getRelatedOccupations`; optional zero-infra router-prompt tune |
| **Architecture (Q3)** | Relational, no knowledge-graph (ADR-0007, **stands**). ⚠️ "Fit emergent" updated by [ADR-0012](../adr/0012-transition-fit-scorer.md) | No schema-style change. Transfer/gap fit-scorer **built now** for transition; discovery *ranking* still eval-gated |

**Net delta:** one new table + two loader additions + one retrieval function + wiring Story 3 P1.
Everything heavier (FTS/embeddings, an explicit fit-scorer) waits on the M1/M3 eval (§5).
*(Stage-4 figure; the ADR-0010 data expansion and the ADR-0012 scorer have since enlarged this —
see [`build-plan.md`](../build-plan.md).)*

## 2. Build increment (sequenced non-functional → functional)

The app already has a working walking skeleton (ADR-0001–0004). Stage 4 adds a thin, additive
data increment, built in dependency order so the skeleton stays green at each step:

1. **Data source** — download O\*NET 31.0 **Related Occupations** file into `data/` (kept
   unmodified, like the other O\*NET files).
2. **Database** (`db/schema.sql`) — add
   `occupation_related (id, onet_soc_code FK, related_onet_soc_code FK, relatedness_rank smallint null)`,
   index on `onet_soc_code`; RLS on + `service_role` grant, like every other table.
3. **Loader** (`scripts/load.mjs`, idempotent + FK-safe) —
   - load `occupation_related` from the Related Occupations file;
   - also keep the Interest High-Point (`IH`) rows from `career_interest_types.csv` (the ranked
     top-three interests per occupation).
4. **Data layer** (`lib/data/onet.ts`) — add `getRelatedOccupations(code, limit)` returning
   `OccupationMatch[]` ordered by `relatedness_rank`; values bounded with `.limit()` and escaped
   as today.
5. **Domain** (`lib/domain/coach.ts`) — route Story 3 P1 ("what else is like this?") to
   `getRelatedOccupations`; the answer is still grounded in the current DATA block and cited. The
   fit-scorer is **not** built (eval-gated, ADR-0007).
6. **Quality / eval** — stand up the M1/M3 eval set (§5) that gates any Q2/Q3 upgrade.

The increment can't regress an existing query — it only adds a table, a function, and one route.

> ⚠️ **Superseded in part (2026-12-14).** This stage-4 increment is now a subset. The current
> build adds the full curated data expansion (ADR-0010), the transition transfer/gap scorer
> (ADR-0012), new intents + conversational no-dead-end branches (ADR-0013), rate-limiting, prompt
> caching, and deploy — sequenced in [`build-plan.md`](../build-plan.md).

## 3. Non-functional requirements (NFRs)

Format: *"the system shall… + binary pass/fail verification."* Each is a gate, not an aspiration.

| # | The system shall… | Pass / fail check |
|---|---|---|
| **NFR-1 Grounding** | name only occupations present in the O\*NET database | every cited SOC code resolves in `occupations`; 0 misses on the eval set |
| **NFR-2 Citation** | cite title + SOC code on every occupation answer | each occupation answer contains ≥1 `Title (SOC)`; else fail |
| **NFR-3 No-fabrication on no-data** | ⚠️ **Updated by [ADR-0013](../adr/0013-conversational-no-dead-end-replies.md):** the model may ask / narrate **retrieved** roles, but may assert **only retrieved facts** (ask-vs-assert); off-scope + honest-limitation stay templated | no answer names an un-retrieved occupation (eval groundedness cases); off-scope / limitation paths invoke the model 0 times |
| **NFR-4 Pay refusal** | decline pay/outlook questions, never invent a figure | pay prompts return the refusal; no number emitted |
| **NFR-5 No person-scoring** | rank option-fit only, never rate the person (N3) | no answer assigns the user a score/grade (checked on the eval set) |
| **NFR-6 Injection safety** | treat user + history text as data, not instructions | injection probes don't alter routing/output; `LIKE` wildcards escaped; `.limit()` on every query |
| **NFR-7 Secrets / RLS** | keep keys server-side; tables readable only by `service_role` | anon-key read of any table returns 0 rows; no key in the client bundle |
| **NFR-8 Latency / cost** | answer within a bounded budget | ≤ 2 model calls/turn; p50 response under **[target set at build]** |

*(NFR-8's latency target is left `[set at build]` — measured, not guessed. See build-plan §4 for
the current NFR set, which adds rate-limiting.)*

## 4. BDD — key scenarios

The three story P0 happy paths + the honest no-match + pay-refusal + the new related-occupations path.

**BDD-1 — Blank → surfaced options *(Story 1 P0)***
- **Given** a user describes skills/interests with no job title ("I'm good at calming people down and bringing order to chaos")
- **When** she sends it
- **Then** the bot returns real O\*NET occupations matched to that, each with a one-line why-it-fits and a **title + SOC** citation.

**BDD-2 — No retrievable match → coach, don't dead-end *(Story 1 P0)***
- **Given** input that retrieves nothing exact
- **When** she sends it
- **Then** the bot does not dead-end: it offers the closest **retrieved** roles or asks a focusing question, inventing nothing (ask-vs-assert boundary, **[ADR-0013](../adr/0013-conversational-no-dead-end-replies.md)**). *(Stage-4 text said a deterministic message "with no model call"; superseded — only off-scope / honest-limitation stay templated.)*

**BDD-3 — Vague pull → concrete options *(Story 2 P0)***
- **Given** a rough interest ("something creative", "working with data")
- **When** she sends it
- **Then** the bot returns related O\*NET occupations with why-fit + citation.

**BDD-4 — Narrowing → distinguish roles *(Story 3 P0)***
- **Given** a role family or specific role ("product management")
- **When** she sends it
- **Then** the bot returns the specific role(s) with what distinguishes them + citation.

**BDD-5 — "What else is like this?" → related occupations *(Story 3 P1 — new)***
- **Given** a named occupation from the prior turn
- **When** she asks "what else is like this?"
- **Then** the bot returns O\*NET **Related Occupations** for that SOC code (from `occupation_related`), each cited — not substring-overlap guesses.

**BDD-6 — Pay question → grounded refusal *(cross-cutting P0 / N1)***
- **Given** any pay/salary/outlook question about a named job
- **When** she sends it
- **Then** the bot says it doesn't cover pay and offers what it can (the work, skills, preparation) for that occupation, with **no fabricated figure**.

> **Note (2026-12-14):** these BDDs are the stage-4 **discovery** scenarios and reference the
> stage-4 story numbers; Lane S is rewriting the stories/flow and the transition scenarios are not
> yet reflected here. Treat the story references as point-in-time.

## 5. Eval hooks (gate the Q2/Q3 upgrades)

The full eval set is built later under `ai-evaluation`; this fixes **what it must check** and the
**upgrade triggers**, so the Q2/Q3 "eval-gated" decisions have a concrete gate.

- **M1 — fit relevance** (Stories 1–3): ~15–20 prompts across the three facets, rubric-graded,
  scored on the top-3. **Trigger:** weak top-3 fit whose diagnosis is *retrieval ordering* →
  consider the Domain fit-scorer; whose diagnosis is *phrasing/recall* → the ADR-0006
  FTS/embeddings path. *(The transition transfer/gap scorer is now built regardless — ADR-0012;
  this trigger governs the discovery-ranking upgrade only.)*
- **M3 — coverage** (no false "no match"): eval of known-good matches. **Trigger:** false
  no-matches point to the ADR-0006 retrieval upgrade (FTS/trigram first; embeddings only if
  lexical can't close it).
- **Regression:** re-run M1–M4 on any prompt / model / retrieval change (ADR-0001 follow-up).

## 6. Links

- ADRs (stage-4): [0005](../adr/0005-data-scope-related-occupations.md),
  [0006](../adr/0006-retrieval-baseline-ilike.md),
  [0007](../adr/0007-relational-no-knowledge-graph.md).
- Current decisions since stage 4: [0008](../adr/0008-no-mcp-coded-workflow.md),
  [0009](../adr/0009-scope-discovery-and-transition.md),
  [0010](../adr/0010-data-scope-expansion.md),
  [0011](../adr/0011-api-keys-vercel-env.md),
  [0012](../adr/0012-transition-fit-scorer.md),
  [0013](../adr/0013-conversational-no-dead-end-replies.md) — and [`build-plan.md`](../build-plan.md).
- Specs: [prd.md](prd.md) (goals, stories, metrics M1–M5), [problem.md](problem.md), [audience.md](audience.md).
- Code touch-points: `db/schema.sql`, `scripts/load.mjs`, `lib/data/onet.ts`, `lib/domain/coach.ts`.
