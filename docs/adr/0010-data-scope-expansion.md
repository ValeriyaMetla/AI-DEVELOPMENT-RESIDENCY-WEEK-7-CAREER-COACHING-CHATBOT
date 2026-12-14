# ADR-0010 — Data scope: expand O*NET coverage for the transition capability

- **Status:** Accepted
- **Date:** 2026-12-14
- **Stage:** 4 — technical-planning (settles the "expand now, curated" decision)
- **Supersedes:** ADR-0005 (lean+ data scope)
- **Builds on:** ADR-0001 (pipeline), ADR-0006 (retrieval baseline), ADR-0009 (transition in scope)

## Context

ADR-0005 set a **lean+** data scope: it added Related Occupations and intended Interest
High-Point, and **deferred Skill Level and the richer O\*NET domains as YAGNI** — no story
needed them. ADR-0009 changes that: the transition capability needs *depth* — a gap
analysis that reasons over skill **levels** and transferable attributes (abilities, work
activities), not mere presence/absence. The rule we apply: **load an attribute when a
feature will show it.**

What is actually loaded today (Lane A ground truth, 2026-12-14 — loader row counts):

- **Loaded:** Occupations (1,016) · Tasks (14,071) · Skills by **Importance** (9,100) ·
  Knowledge by **Importance** (30,030) · Interests RIASEC/OI (5,538) · Job Zones (~1,016) ·
  Alternate titles (54,269). Related Occupations (loader fills 18,460) exists but is **not
  live until the A1 delta SQL runs**.
- **Not loaded (the expansion set):** Skill **Level** · Knowledge **Level** · Interest
  High-Point · Abilities · Work Activities · Detailed Work Activities · Work Context ·
  Work Styles · Education/Training/Experience.

The raw O\*NET 31.0 source files for the whole expansion set were **staged into `data/`
today** (source only; schema and loaders are the next step — Lane A2/A2b).

## Decision

Adopt the **curated expansion** — add each attribute below because a discovery or
transition answer will show it. Not all of O\*NET.

| Attribute | O\*NET scale | Serves | Source note |
|---|---|---|---|
| **Skill Level** | LV | transition **gap depth** (level, not just presence) | sourced; loader next |
| **Knowledge Level** | LV | gap depth for knowledge (Importance already loaded) | sourced; loader next |
| **Interest High-Point** | IH | discovery — lead with the **dominant** interest | sourced; completes ADR-0005's intent |
| **Abilities** | IM | transferable capacities | sourced |
| **Work Activities** | IM | what transfers | sourced |
| **Detailed Work Activities** | — | finer transfer signal | needs tasks→DWA map + DWA-id→text reference |
| **Work Context** | CX | environment fit | sourced |
| **Work Styles** | **DR / WI** (not IM) | environment fit / distinctiveness | O\*NET 31.0 dropped IM for Work Styles |
| **Education/Training/Experience** | distributions | "what it takes" — role-specific prep | **two files**: Education + Training-and-Experience |

- Each is a **new Postgres table**, foreign-keyed to `occupations` (which stays the
  **single source of truth**), with **RLS on + `service_role` grant**, loaded by an
  idempotent, FK-safe loader — the same pattern as every existing table.
- **Excluded, deliberately:** wages (parked — D1) · Work Values (O\*NET 31.0 ships none) ·
  O\*NET's own transferable-skills matrix (we **derive** transfer from shared attributes) ·
  software/tech lists.

## Alternatives considered

- **Keep ADR-0005 lean.** Rejected: transition transfer/gap can't be served with depth —
  a gap would be binary (has / lacks), not the level-aware gap ADR-0009 promises.
- **Load all of O\*NET.** Rejected: raw volume adds tokens, latency, and noise; load **by
  feature need**, not by availability.
- **Import O\*NET's transferable-skills matrix.** Deferred: derive transfer from shared
  attributes (YAGNI); revisit only if derivation proves weak in the eval.

## Consequences

- **Positive:** transition transfer/gap rest on real attributes **with level depth** (a
  gap reflects a level difference, not a missing row); ETE gives role-specific "what it
  takes"; Interest High-Point sharpens discovery; data engineering is itself a Week 7
  deliverable.
- **Negative:** a materially bigger build — ~9 new attribute loads, new tables, loader
  work, and a **bigger prompt surface**. DWA needs two source files (map + reference) and
  ETE needs two — more loader complexity. The larger surface raises the
  **grounding-dilution** risk from ADR-0006.
- **Constraint (ADR-0006):** retrieval must feed the **top-N salient** rows per attribute
  into the prompt, never the full matrix. Mechanics belong to Lane A/B retrieval, not here.
- **Neutral / honest limits:** curated, not complete — the Work Values gap persists (no
  data); Work Styles is distinctiveness on DR/WI, stated as such; transfer is derived from
  shared attributes, not O\*NET's own matrix.

## Links

- **Supersedes ADR-0005** (mark it `Superseded by ADR-0010`); carries forward its Related
  Occupations and Interest High-Point intents.
- Scope driver: ADR-0009 (transition). Grounding-dilution constraint: ADR-0006.
- Schema + loaders: `db/schema.sql`, `scripts/load.mjs` — Lane A2 (Interest High-Point) /
  A2b (expanded set). Source files staged by Lane A, 2026-12-14.
