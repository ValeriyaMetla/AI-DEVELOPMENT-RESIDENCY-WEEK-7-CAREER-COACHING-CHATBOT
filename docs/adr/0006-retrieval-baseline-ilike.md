# ADR-0006 — Retrieval: keep the three-tier `ILIKE` baseline; upgrades are eval-gated

- **Status:** Accepted
- **Date:** 2026-12-05
- **Stage:** 4 — technical-planning (resolves PRD open question **Q2**)
- **Builds on:** ADR-0001 (two-step chain), ADR-0002 (alternate-title crosswalk), ADR-0003 (grounded routing)

## Context

The PRD deferred **Q2**: *is `ILIKE` keyword retrieval enough for "skills/interests →
occupation," or do we need semantic / embeddings?*

Reframing it against the actual chain changed the answer. The **semantic translation already
happens in Call 1**: the LLM router turns messy free text ("I like making things with my
hands and being outdoors") into a clean `{ riasecType, topicQuery / occupationQuery }`
(`lib/domain/coach.ts`). `ILIKE` only ever matches that **distilled keyword** against
occupation title → description → the 54k alternate-title crosswalk (`lib/data/onet.ts`,
`findOccupations`). So there are already two semantic layers (the LLM + a large reported-title
crosswalk) before any substring match runs.

The logged failures in ADR-0002/0003 are therefore **precision/ranking, not recall**:
e.g. "3D" leads with Fine Artists rather than Special Effects Artists; "baking" pulls in a few
machine-operator roles. Recall itself is strong (that was ADR-0002's point). The corpus is
tiny — **1,016 occupations, 54,269 alternate titles** — so the compute cost of any approach
is negligible; the real cost of "going semantic" is new moving parts, not CPU.

Crucially, *"is `ILIKE` enough?"* is a **measurement** question, and the PRD's M1
(fit-relevance) / M3 (coverage) eval set **does not exist yet**. Declaring `ILIKE` sufficient
*or* pre-building embeddings would both be guesses.

## Decision

1. **Keep the three-tier `ILIKE` retrieval as the baseline** (title → description →
   alternate-title crosswalk). The semantic layer lives in the LLM router, not the database;
   we do not duplicate it in SQL.
2. **Any upgrade is eval-gated, not pre-built.** Build the M1/M3 eval set first (under
   `ai-evaluation`); adopt a heavier retrieval mechanism **only if** the eval shows retrieval
   — not prompting — is the bottleneck. The specific pass/fail thresholds that would *fire*
   an upgrade are recorded with the eval set, not invented here.
3. **One zero-infra lever is available meanwhile:** tune the router prompt to emit a
   *canonical* and/or *multiple* candidate keyword(s), widening lexical hits with no schema
   change, no new datastore, and no per-query embedding call.

## Consequences

- **Good:** no new extension, datastore, or embedding pipeline; grounding stays tight —
  conservative retrieval plus the deterministic no-match reply (ADR-0003) are preserved; the
  one cheap improvement (prompt) is in reach; the decision is reversible and evidence-driven.
- **Cost / limits:** the logged ranking nits persist until the eval justifies a fix; a
  pure-concept query whose keyword shares **no word** with any occupation text still falls to
  the lossy RIASEC fallback.
- **Scale note:** at 1,016 rows, embeddings would be *cheap to compute* — so the case against
  them is the added dependency (pgvector), the re-embed-on-load pipeline, a query-time
  embedding API call (latency + a second external dependency), and **grounding-dilution
  risk**, not cost.

## Alternatives considered

- **Postgres full-text search / trigram now (Option B).** `tsvector` + `ts_rank` (stemming,
  real ranking) and/or `pg_trgm` (typo tolerance) — built into Supabase, no pipeline. Fixes
  the typo/ranking nits but is still lexical and, so far, **unmeasured**. Deferred behind the
  eval trigger rather than rejected.
- **Embeddings / pgvector now (Option C).** The only option that matches by *meaning* with no
  shared words, but it adds a dependency and grounding-dilution risk for a gap we have not
  measured. ADR-0002 already pre-judged this "YAGNI for the MVP."

## Links

- Resolves PRD Q2 — `docs/product/prd.md` (Open questions); success metrics M1/M3.
- Retrieval: `lib/data/onet.ts` (`findOccupations`, three-tier). Router: `lib/domain/coach.ts`.
- Eval set + upgrade thresholds: `ai-evaluation` (build phase).
