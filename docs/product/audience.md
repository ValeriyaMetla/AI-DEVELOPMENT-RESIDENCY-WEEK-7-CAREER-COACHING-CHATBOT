# Audience — The Experienced Career Changer

- **Stage:** 2 — Audience segmentation & use cases
- **Status:** Confirmed (one focus audience + use-case table)
- **Skill:** audience-segmentation (Tech Fleet Audience Segmentation Workshop)
- **Reuses:** [stage 1 problem + user story](problem.md)
- **Date:** 2026-12-03

## Focus audience (one)

**The Experienced Career Changer** — an adult with real work experience, often from a
different field or academia, trying to find a role that fits them better in a shifting,
AI-era economy. They **can't pin which roles actually fit, even once they have a rough
direction** — this isn't a blank-résumé college grad; it's someone with assets who needs
a new route.

> v1 audience assumption, owned by the PM, grounded in the product owner's own switch
> (academia → "maybe UX research" → really wanting more projects → leaning product/PM, and
> *still* pinning the exact role today).

Lens note: the high-signal trait is **behavioral** (how they arrive at the switch).
Geographic / demographic / socioeconomic lenses are low-signal for this product, so we
don't force them.

## One person, three facets (not three audiences)

The journey shows up at three zoom levels — the same person, different moments. These are
the rows of the use-case table, not separate segments:

| Facet | The moment |
|---|---|
| **Blank** | "I want out but can't name what else" |
| **Vague pull** | "Drawn toward *something* but don't know the real options" |
| **Narrowing** | "I know roughly — but which *specific* roles fit me?" |

The translation problem repeats at every zoom level: **field → role family → specific role.**
So the product can't serve only the blank-slate start.

## Motivations (the why beneath it)

- Desire to do more of what energizes her
- Desire to stop guessing, move with confidence
- Desire to stay relevant as AI reshapes work
- Desire to not waste another long detour
- Desire for a move that *fits her*, not just one that's open

## Goals

- **Situational** — See options she'd never name · Recognize her skills in real roles ·
  Tell whether a role truly fits · Narrow a vague pull to specific roles
- **Life** — Land in work that fits and lasts · Feel in control of her direction ·
  Build a career that holds up in the AI age

## Use-case table

One row per problem aspect; cells kept solution-free (the challenge and the outcome, not
the feature).

| Scenario-based problem aspect (today) | Customer experience (when) | Business goal (we want…) | Future scenario to support (helping…) |
|---|---|---|---|
| **Blank** — no way to name careers beyond the few she's been exposed to | At the start — "I want out but don't know to what" | …her to see fitting options she'd never name | …her surface real careers from her own skills + interests |
| **Vague pull** — a rough interest maps to no occupation names | Mid-search — drawn toward a direction, stuck on specifics | …to turn a vague pull into concrete, fitting roles | …her translate an interest into real occupations to compare |
| **Narrowing** — knows the role family (e.g. PM) but not which specific roles fit | Late — has a direction, can't pin the exact role | …her tell apart the roles that fit from the look-alikes | …her compare related roles and see where she fits best |

**Cross-cutting quality:** answers must be **grounded, not generic** — the Closed-RAG
discipline. A standing requirement across all rows, not its own row.

## Data implications (surface as requirements — not decided here)

- Every row needs the **person → occupation translation**: Skills, Interests/RIASEC
  (possibly Abilities / Work Values).
- The **Narrowing** row needs **"roles related to this one"** → points at O\*NET's
  **Related Occupations** file (left open in the MVP data decision).
- Settled in product-specs and technical-planning, not here.

## Sources

- audience-segmentation skill — Tech Fleet "Audience Segmentation, Goals, Motivations and
  Use Cases Workshop."
- Grounded with the product owner (a career-changer), 2026-12-03.
