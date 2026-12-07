# Tech plan — Career-coaching chatbot (stage 4)

- **Stage:** 4 — technical-planning
- **Status:** Draft for review
- **Skills:** technical-planning (+ ai-evaluation, secure-coding, responsible-ai)
- **Decides via:** [ADR-0005](../adr/0005-data-scope-related-occupations.md) (data) ·
  [ADR-0006](../adr/0006-retrieval-baseline-ilike.md) (retrieval) ·
  [ADR-0007](../adr/0007-relational-no-knowledge-graph.md) (architecture)
- **Reuses:** [prd.md](prd.md) · [problem.md](problem.md) · [audience.md](audience.md)
- **Date:** 2026-12-05

## 1. Plan at a glance

The three questions the PRD deferred to stage 4, each decision mapped to its concrete build change.

| Area | Decision (ADR) | Build change |
|---|---|---|
| **Data (Q1)** | Add Related Occupations + Interest High-Point; skip Skill Level (ADR-0005) | New `occupation_related` table; loader also loads it + the `IH` rows |
| **Retrieval (Q2)** | Keep three-tier `ILIKE`; upgrades eval-gated (ADR-0006) | No retrieval change now; add `getRelatedOccupations`; optional zero-infra router-prompt tune |
| **Architecture (Q3)** | Relational suffices, no knowledge-graph; fit stays emergent (ADR-0007) | No schema-style change; fit-scorer deferred to the Domain layer, eval-gated |

**Net delta:** one new table + two loader additions + one retrieval function + wiring Story 3 P1.
Everything heavier (FTS/embeddings, an explicit fit-scorer) waits on the M1/M3 eval (§5).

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

## 3. Non-functional requirements (NFRs)

Format: *"the system shall… + binary pass/fail verification."* Each is a gate, not an aspiration.

| # | The system shall… | Pass / fail check |
|---|---|---|
| **NFR-1 Grounding** | name only occupations present in the O\*NET database | every cited SOC code resolves in `occupations`; 0 misses on the eval set |
| **NFR-2 Citation** | cite title + SOC code on every occupation answer | each occupation answer contains ≥1 `Title (SOC)`; else fail |
| **NFR-3 No-fabrication on no-data** | make **zero** model calls when retrieval returns nothing | out-of-scope / no-match paths invoke the model 0 times (unit-asserted) |
| **NFR-4 Pay refusal** | decline pay/outlook questions, never invent a figure | pay prompts return the refusal; no number emitted |
| **NFR-5 No person-scoring** | rank option-fit only, never rate the person (N3) | no answer assigns the user a score/grade (checked on the eval set) |
| **NFR-6 Injection safety** | treat user + history text as data, not instructions | injection probes don't alter routing/output; `LIKE` wildcards escaped; `.limit()` on every query |
| **NFR-7 Secrets / RLS** | keep keys server-side; tables readable only by `service_role` | anon-key read of any table returns 0 rows; no key in the client bundle |
| **NFR-8 Latency / cost** | answer within a bounded budget | ≤ 2 model calls/turn; p50 response under **[target set at build]** |

*(NFR-8's latency target is left `[set at build]` — measured, not guessed.)*

## 4. BDD — key scenarios

The three story P0 happy paths + the honest no-match + pay-refusal + the new related-occupations path.

**BDD-1 — Blank → surfaced options *(Story 1 P0)***
- **Given** a user describes skills/interests with no job title ("I'm good at calming people down and bringing order to chaos")
- **When** she sends it
- **Then** the bot returns real O\*NET occupations matched to that, each with a one-line why-it-fits and a **title + SOC** citation.

**BDD-2 — No retrievable match → honest refusal *(Story 1 P0)***
- **Given** input that retrieves nothing
- **When** she sends it
- **Then** the bot returns the deterministic no-match message (inventing nothing) and asks a focusing question — **with no model call**.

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

## 5. Eval hooks (gate the Q2/Q3 upgrades)

The full eval set is built later under `ai-evaluation`; this fixes **what it must check** and the
**upgrade triggers**, so the Q2/Q3 "eval-gated" decisions have a concrete gate.

- **M1 — fit relevance** (Stories 1–3): ~15–20 prompts across the three facets, rubric-graded,
  scored on the top-3. **Trigger:** weak top-3 fit whose diagnosis is *retrieval ordering* →
  consider the ADR-0007 Domain fit-scorer; whose diagnosis is *phrasing/recall* → the ADR-0006
  FTS/embeddings path.
- **M3 — coverage** (no false "no match"): eval of known-good matches. **Trigger:** false
  no-matches point to the ADR-0006 retrieval upgrade (FTS/trigram first; embeddings only if
  lexical can't close it).
- **Regression:** re-run M1–M4 on any prompt / model / retrieval change (ADR-0001 follow-up).

## 6. Links

- ADRs: [0005](../adr/0005-data-scope-related-occupations.md),
  [0006](../adr/0006-retrieval-baseline-ilike.md),
  [0007](../adr/0007-relational-no-knowledge-graph.md).
- Specs: [prd.md](prd.md) (goals, stories, metrics M1–M5), [problem.md](problem.md), [audience.md](audience.md).
- Code touch-points: `db/schema.sql`, `scripts/load.mjs`, `lib/data/onet.ts`, `lib/domain/coach.ts`.
