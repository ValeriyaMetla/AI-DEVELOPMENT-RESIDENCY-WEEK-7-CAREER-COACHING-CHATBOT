# ADR-0005 — Data scope: add Related Occupations + Interest High-Point

- **Status:** Superseded by ADR-0010
- **Date:** 2026-12-05
- **Stage:** 4 — technical-planning (resolves PRD open question **Q1**)
- **Builds on:** ADR-0002 (alternate-title crosswalk), ADR-0003 (grounded routing)

## Context

The PRD deferred **Q1** to technical-planning: *do we need O\*NET Related Occupations
(Story 3) and richer skills/interest fields (Stories 1–2) beyond the lean MVP set?* The
lean load holds occupations, tasks, skills (Importance only), knowledge (Importance),
interests (the six RIASEC `OI` scores), job zones, and the 54k alternate-title crosswalk.

Two facts from reading the **raw O\*NET CSVs** (not the loaded tables) decided the scope:

1. **Story 3 P1 ("what else is like this?") cannot be served today** — there is no
   occupation-to-occupation relatedness data in `data/`. The PRD flags this gap with a ⚠.
2. **The "richer fields" are mostly already downloaded.** `essential_skills.csv` ships both
   Importance (`IM`) *and* Level (`LV`) scales; `career_interest_types.csv` ships both the
   six RIASEC scores (`OI`) *and* Interest High-Point (`IH` — the ranked top-three interests
   per occupation). Only **Related Occupations** is genuinely absent and needs a new download.

So R1 ("O\*NET granularity may not support precise fit") is partly answered: the source
granularity for fit exists; the real question is how much of it our P0/P1 stories need.

## Decision

Adopt the **lean+** scope — add the one missing data edge plus the one near-free field,
and nothing speculative.

1. **Add Related Occupations.** Download O\*NET's Related Occupations crosswalk and load it
   as a new table `occupation_related` (`onet_soc_code` → `related_onet_soc_code`, plus
   O\*NET's relatedness rank/index if present, used only as a deterministic ordering).
   Foreign-keyed to `occupations`, RLS on + `service_role` grant, like every other table.
   `occupations` stays the **single source of truth**; this is a pure lookup into it.
   Serves Story 3 P1 with **grounded, citable** edges instead of substring overlap.
2. **Add Interest High-Point.** Extend `scripts/load.mjs` to also keep the `IH` rows already
   present in `career_interest_types.csv` (First / Second / Third Interest High-Point) —
   e.g. a ranked `high_point` field alongside the existing RIASEC scores. Lets interest
   matching lead with an occupation's **dominant** interest, sharpening Story 2.
3. **Do NOT load Skill Level (`LV`).** It is already downloaded, but no story reasons over a
   numeric skill level; the answer prompt lists skills by Importance. Deferred as YAGNI —
   loading it later is a one-file change if a requirement ever calls for it.

The Closed-RAG boundary is unchanged: code still does all retrieval; the new table is read
server-side only; answers continue to cite the occupation(s); no wage/outlook data is added.

## Consequences

- **Good:** Story 3 P1 becomes servable with O\*NET-**authored** similarity (a stronger,
  more defensible "related" than our keyword overlap); interest answers can lead with the
  dominant interest; only **one** new file is downloaded; `occupations` remains the anchor.
- **Cost:** one new table + its index, and two additions to the (idempotent, FK-safe) loader.
- **Limits:** still no Abilities / Work Values / Work Activities, and "fit" remains an
  attribute-overlap narrated by the model, not a formal fit model — that boundary is set in
  **ADR-0007** (relational, no knowledge-graph). Related-occupation edges are only as good
  as O\*NET's own crosswalk.

## Alternatives considered

- **Minimal / YAGNI (add nothing).** Serve "what else is like this?" from the existing
  "Other close matches" that retrieval already surfaces (`coach.ts` → `profileToText`).
  Rejected: substring-overlap "related" is a weak, non-authoritative proxy, and Story 3 is
  the **one** requirement the current data cannot honestly serve.
- **Rich (also load Skill Level + further O\*NET files).** Rejected: depth no P0/P1 story
  needs yet; it would add fit machinery ahead of a requirement for it.

## Links

- Resolves PRD Q1 — `docs/product/prd.md` (Open questions).
- Schema: `db/schema.sql` (new `occupation_related` table to be added here).
- Loader: `scripts/load.mjs` (Related Occupations + Interest High-Point).
