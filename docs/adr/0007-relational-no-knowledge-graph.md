# ADR-0007 — Architecture: the relational schema suffices; no knowledge-graph / ontology

- **Status:** Accepted
- **Date:** 2026-12-05
- **Stage:** 4 — technical-planning (resolves PRD open question **Q3**)
- **Builds on:** ADR-0001 (layering), ADR-0005 (`occupation_related`), ADR-0006 (eval-gated upgrades)

## Context

The PRD deferred **Q3**: *does "fit" logic need a knowledge-graph / ontology, or does the
relational schema suffice?* The brief was explicit — **weigh it against requirements, don't
default it either way**. So the question we actually asked was "where would a graph earn its
place, and do the stories go there?" Four findings:

1. **"Fit" today is emergent.** There is no explicit fit model: retrieval surfaces candidates
   and the model *narrates* why they fit (`lib/domain/coach.ts`). Nothing scores or ranks the
   person against an occupation.
2. **O\*NET is already an ontology.** Every skill/knowledge/interest element carries a
   hierarchical Content-Model ID (`2.A.1.a` skills, `1.B.1.a` RIASEC, `2.C.1.a` knowledge) and
   ships as relational tab files. We would not be *building* an ontology — only choosing how to
   store one we already have.
3. **A graph is a storage/traversal choice, not a capability.** Any "fit" query — occupations
   sharing the most high-importance skills with X, or related to Y — is a SQL join/aggregation
   over tables we already have (`occupation_skills`, `occupation_interests`) plus
   `occupation_related` (ADR-0005). A graph DB makes *multi-hop* traversal ergonomic; it unlocks
   nothing new here.
4. **No story needs multi-hop, and the scale is tiny.** Story 1/2 are 1-hop joins; Story 3's
   "what else is like this?" is `occupation_related` — a **pre-computed 1-hop edge**. 1,016
   occupations and ~6 stable attribute types make relational joins instant.

## Decision

1. **The relational schema suffices; no knowledge-graph, triplestore, or graph DB.** The O\*NET
   ontology is stored relationally; "fit" queries are SQL joins over
   `occupation_skills` / `occupation_interests` / `occupation_related`. `occupations` remains the
   **single source of truth**.
2. **"Fit" stays emergent for now** (retrieval + LLM narration), consistent with ADR-0006's
   measure-before-upgrading stance.
3. **The first upgrade — IF the M1 (fit-relevance) eval shows ranking is the bottleneck — is an
   explicit deterministic fit-scorer in the Domain layer**, not a graph: importance-weighted
   skill overlap + interest high-point match + related-occupation adjacency. Still pure
   relational.
4. **Guardrail (responsible-ai N3):** any fit score ranks **option-fit** (an occupation for her
   stated inputs), and **never rates the person**. Framed as "how well this role matches what you
   described," never as a judgement of her.
5. **Layering (judge-arch):** fit logic lives in the **Domain layer** (`lib/domain`), never in
   the data layer or the UI; the data layer stays pure retrieval.

## Consequences

- **Good:** no new datastore, query language, or sync pipeline; joins are trivially fast at this
  scale; grounding and single-source-of-truth are untouched; the upgrade path is clear, reversible,
  and stays relational.
- **Cost / limits:** "fit" stays unranked and model-narrated until the eval justifies the scorer;
  there are no multi-hop *explainable* fit paths ("your skill → skill-family → occupation") — but
  no story asks for them.
- **Why record a "no":** this ADR exists so a later reader sees the graph was *considered and
  declined on requirements*, not merely never tried.

## Alternatives considered

- **Knowledge-graph / ontology (graph DB, or an RDF triplestore).** Expressive for multi-hop
  reasoning, but the ontology already exists relationally, no story needs traversal, and it adds a
  whole datastore + query language for zero required capability. Rejected on requirements.
- **Build the code-level fit-scorer now (relational, no graph).** The genuine "fit" improvement,
  but it is a ranking change built *before* the M1 eval shows it is needed; folded into the
  eval-gated upgrade path (decision 3) rather than built now.

## Links

- Resolves PRD Q3 — `docs/product/prd.md` (Open questions); non-goal N3; metric M1.
- Schema: `db/schema.sql`. Fit logic (future): `lib/domain/`.
- Eval trigger for the fit-scorer: `ai-evaluation` (build phase).
