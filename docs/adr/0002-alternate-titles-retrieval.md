# ADR-0002 — Alternate-title crosswalk for occupation retrieval

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

`findOccupations` (ADR data layer) matched free text against the occupation **title**,
then **description** (Option A: case-insensitive substring). Live testing surfaced a
recall gap: common real-world job titles that are **no occupation's O*NET title** returned
"no match" — even when O*NET clearly covers the work. The clearest example: *"What does a
data analyst do?"* → "no O*NET occupation matched," although the work lives under Data
Scientists, Business Intelligence Analysts, Statisticians, and others.

This made the bot's honest "I don't have that" fire on things it **did** have, just under a
different name — undercutting the whole point of the app. We needed better recall without
weakening the Closed-RAG grounding or regressing queries that already matched well.

## Decision

1. **Add an alternate-title crosswalk.** O*NET ships real-world job titles mapped to
   occupations. We use the **"Job Titles"** file (54,269 titles) rather than **"Sample of
   Reported Titles"** (8,190, curated). Evidence decided it: "Sample" maps "Data Analyst"
   to only *Survey Researchers* (wrong); "Job Titles" maps it to *Data Scientists*,
   *Business Intelligence Analysts*, and *Statisticians* (right). Breadth is exactly what
   the recall fix needs.
2. **New table `occupation_job_titles` (`onet_soc_code`, `job_title`, `source_count`).**
   Loaded from the original **tab-delimited** O*NET file (kept unmodified so titles with
   commas survive); we keep only the code, the title, and a count of how many O*NET
   `Source(s)` reported it. RLS on + `service_role` grant, like every other table.
   `occupations` stays the single source of truth — this table is a pure lookup into it.
3. **`findOccupations` becomes three-tier:** occupation **title** → occupation
   **description** → **alternate titles**. Each tier runs only if earlier ones left room
   under `limit`, so strong direct matches (e.g. "nurse") are untouched — the change is
   purely additive.
4. **Ranking in the alternate-title tier:** exact match > starts-with > contains; ties
   broken toward the title reported by **more O*NET sources** (more canonical), then by
   code for a deterministic order. This is why "data analyst" leads with Statisticians
   (3 sources) rather than a 1-source exact match.
5. **Closed-RAG boundary unchanged.** Code still does all retrieval; the model never
   queries the database. User text is passed as **escaped query values** (LIKE wildcards
   escaped), every query is bounded with `.limit()`, answers cite the occupation(s), and
   there is still no wage/outlook data.

## Consequences

- **Good:** markedly better recall on real-world titles; genuinely related occupations are
  surfaced and **grounded** (they are the other retrieval matches, not model invention);
  ranking is deterministic and testable; additive design means it cannot break a query that
  already matched.
- **Cost:** one extra bounded query, and only when direct matching is thin; a 54k-row
  lookup table (small). Loading now also loads this table (full rebuild stays idempotent).
- **Limits:** matching is still substring ILIKE, not fuzzy/semantic — a typo or very loose
  phrasing can still miss. For a term that maps to many occupations we lead with one and
  list the rest as related; we do not (yet) return multiple full profiles.

## Alternatives considered

- **"Sample of Reported Titles" file.** Cleaner and smaller, but too sparse and it led
  "data analyst" to the wrong occupation (Survey Researchers).
- **Loosen the title search (tokenize / match any keyword).** No new data, but noisy and
  low-precision — it would return weak matches for everyday words.
- **Trigram or semantic (embedding) search.** Better for typos and paraphrase, but adds a
  Postgres extension or an embeddings pipeline and cost — YAGNI for the MVP. Revisit if
  recall is still the bottleneck after this.
