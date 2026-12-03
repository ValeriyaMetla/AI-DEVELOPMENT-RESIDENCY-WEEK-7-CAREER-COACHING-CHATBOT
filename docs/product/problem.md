# Problem — Career-switcher (exploration mode)

- **Stage:** 1 — Problem framing
- **Audience:** career-switcher in exploration mode
- **Status:** Confirmed (root + statement + checklist + user story)
- **Skill:** problem-framing (Tech Fleet Product Requirements Masterclass + 5 Whys)
- **Date:** 2026-12-02

## Formal problem statement

For someone changing careers who has real transferable skills but can't name the
options that fit them, career information is indexed by job title you must already
know, with no path from their own skills and interests to matching occupations.
This bites at the start of a switch, when they're trying to figure out what's even
possible before committing to a target — and left unsolved they stay stuck, or
switch blindly toward the handful of jobs they can already name, wasting time and
often landing back in the same dissatisfaction.

## Root (how we got there — 5 Whys)

Raw problem: a career-switcher can't name careers they could move into beyond the
obvious handful.

1. **Why can't she name them?** The careers you can picture are the ones you've been
   exposed to; of ~1,000 occupations, most are invisible to an outsider.
2. **Why can't she just look them up?** Career info is indexed by occupation title —
   you must already know the name. There's no "here's what I'm good at and like —
   show me what fits" entry point; search returns generic listicles, not a fit-ranked
   map from where she stands.
3. **Why does "from where she stands" matter?** She has transferable skills, interests,
   and constraints, but nothing translates "what I'm good at / enjoy" into "occupations
   that use that." The translation layer is missing.
4. **Why does that hurt?** Without it she stays stuck, moves blindly toward the few jobs
   she can name (often a lateral, same-dissatisfaction move), or outsources the decision
   to chance.

**Root:** Career information is organized around occupations you already know to look
up, not around the skills and interests a person already has — so a career-switcher has
no way to translate "what I'm good at and want" into "the careers that actually fit me."
The full range of options stays invisible, and she stays stuck or moves blindly toward
the few jobs she can already name.

## Problem checklist

**Audience (one):** A career-switcher in exploration mode — real work experience and
transferable skills, wants to change fields, can't yet name the careers that would fit
them.
> Assumption to validate: treated as one audience; may later split into "no idea at all"
> vs. "a vague direction." For the MVP, the shared problem is *can't name fitting options*.

**User goal (outcome, not a feature):** To see which careers genuinely fit her — ones
that use what she's already good at and wants more of — including options she'd never
have named herself.

**User needs (human expectations, not solutions):**
- Met where she is — understood through the skills and interests she already has, not
  asked to already know a job title.
- Trust the options are real and relevant to her, not generic listicle filler.
- Make enough sense of an unfamiliar option to judge whether it's worth a closer look.
- Explore without pressure — low-stakes, nothing committed.

**Consequences she's trying to avoid:**
- Staying stuck in a job she wants to leave.
- Switching blindly and landing back in the same dissatisfaction (wasted time, money,
  retraining).
- Missing careers that would have fit, because they stayed invisible.
- Letting the decision come down to chance — whoever she happened to ask.

## User story

> As a career-switcher who can't yet name the careers that fit me, I want to discover
> real options that match the skills and interests I already have, so that I can choose
> a next move by fit — instead of staying stuck or guessing from the handful of jobs I
> can name.

This story is the hand-off object; `mvp-scoping` and `product-specs` reuse it rather
than re-derive it.

## Assumptions to validate (carried forward)

- The audience may split (no-idea vs. vague-direction) — revisit in audience-segmentation.
- The magnitude of the problem (how common / costly career-changing is) is believed but
  **not yet sourced** — we skipped market-analysis, so treat it as an assumption, not a
  cited fact.

## What this implies downstream (not decided here)

The core job is a **translation from person → fitting occupations**, which points at
O\*NET data we may need beyond the lean MVP set — Skills, Interests/RIASEC, possibly
Abilities/Work Values, and Related Occupations for "more like this." These become
**requirements** in product-specs and technical-planning; they are not decided here.

## Sources

- problem-framing skill — Tech Fleet Product Requirements Masterclass; 5 Whys
  (Toyoda / Toyota).
- Confirmed with the product owner (a career-switcher), 2026-12-02.
