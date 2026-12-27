# ADR-0015 — One confidence/ambiguity gate on every term→occupation resolution

- **Status:** Accepted
- **Date:** 2026-12-27
- **Stage:** 4 — technical-planning
- **Builds on:** ADR-0013 (ask-vs-assert boundary), ADR-0012 (transition fit-scorer), ADR-0001 (two-step chain)

## Context

ADR-0013 drew the **ask-vs-assert** boundary: the bot may ask freely, but may only assert a
**fact** that came from a retrieved O\*NET record. That closed fabrication of *facts about a
role*. It did **not** cover a subtler leak: the bot can assert an uncertain **resolution of a
vague term** as fact — it picks one specific occupation for an ambiguous or weak input and
states it as established.

Two findings are the same bug at different code paths:

- **F12** — a transition inherited its source role from earlier conversation (the user only
  *looked up* "registered nurse", never claimed it) and asserted "your current role as a
  Registered Nurse…".
- **F17** — "I'm a teacher moving to UX" silently resolved **source** to an arbitrary slice of
  "teacher" (Business Teachers, Postsecondary) and **target** to a **weak** match (Web &
  Digital Interface Designers, via the alias "user experience"), then asserted both as fact.

Each was found and patched on its own path (an unstated-source check here, a weak-target check
there). That is waste: the defect is one rule missing at the **matching layer**, and new
variants (ambiguous interest terms, weak lookups) would each need their own patch. A
per-candidate confidence signal (`strong`/`weak`) already exists for the headline occupation
and the transition target (Lane A, ADR-0012 lineage); it just isn't applied uniformly.

## Decision

**One gate, at every point a vague user term resolves to a specific O\*NET occupation —
source OR target, on the transition OR the lookup/interest path.** The resolution carries a
confidence, and the bot applies a single rule:

- **strong → proceed** (answer / run the analysis). *Always.* The gate may never downgrade a
  strong match to a question — this is the invariant that keeps the bot useful.
- **weak → confirm** — name the single best guess and ask if it's the right direction; do **not**
  run transfer/gap or present a full answer until it's confirmed (no analysis on an unconfirmed
  premise).
- **ambiguous → clarify** — the term plausibly means several materially different occupations;
  offer the rival candidates to pick from, never pick one arbitrarily.

**Never assert a weak or ambiguous resolution as fact.** This generalises ADR-0013: 0013 said
*assert only retrieved facts*; 0015 adds *don't assert an uncertain interpretation of the
user's term as fact either*.

### Policy (set with the product owner, 2026-12-27)

- **Reuse existing branches — no new contract type.** Ambiguous → the **`disambiguate`** branch
  (rivals as pick-one chips). Weak → the **`clarify`** branch (name the one guess, ask to
  confirm). The gate is a new *trigger* for branches the contract already has (judge-arch:
  keep the contract lean).
- **Rivals offered on ambiguous: top 3**, plus the standing "or tell me more" path.
- **Weak holds the analysis** — confirm before running transfer/gap (as F12 already does).
- **Transition with both ends uncertain: resolve source first, one question at a time** — the
  source is the premise; ground it before the target.
- **Strong-proceed is inviolable** — nurse/baker lookups answer; a clearly-stated strong
  transition runs. Over-asking is a regression, guarded by the eval set (Lane D).

### Division of labour

- **Lane A (data):** expose a **uniform** signal on *every* resolution path — `confidence`
  (`strong`/`weak`) plus an **`ambiguous`** flag and the rival candidates when the top matches
  share the query token but span materially different SOC families. Deterministic (the
  `onet_soc_code` tie-break). Today `handleTransition` takes `[0]` blindly; it needs the signal
  to branch.
- **Lane B (domain):** replace the scattered per-branch checks (no-source, inherited-source,
  ambiguous-source, weak-target) with this one gate at each term→occupation point. Consume the
  signal; never recompute relevance (that stays Lane A's — judge-arch).
- **Lane D (eval):** reconcile `expected_branch` to the policy and add cases that assert the
  gate — ambiguous → clarify, weak → confirm — **plus** strong-match controls that must still
  proceed (the over-ask regression guard).

## Alternatives considered

- **Keep patching per path** (the F12/F17 approach). Rejected: this ADR exists to end that
  waste — the same bug kept reappearing on new paths, each needing its own fix.
- **A new dedicated `confirm` branch.** Rejected: `disambiguate` (rivals) and `clarify` (ask)
  already express "confirm / choose before I proceed"; a new branch would bloat the contract
  and every lane's rendering for no new capability.
- **Prompt-only ("don't assert uncertain picks").** Rejected, consistent with ADR-0003/0013: a
  prompt rule the model can still violate. The gate is **structural** — code reads the
  confidence and selects the branch; the model never decides whether a resolution was certain.
- **Clarify on every non-exact match.** Rejected: that is the over-ask regression — it would
  turn strong, useful answers (nurse/baker) into questions. Strong always proceeds.

## Consequences

- **Positive:** one documented rule is the single source of truth for the assert-as-fact
  family; it subsumes F12 and F17 and blocks future variants by construction. The grounding
  guarantee now covers the *resolution*, not just the *facts*.
- **Negative:** depends on Lane A exposing the uniform `confidence`+`ambiguous` signal on every
  path before Lane B can build the gate (a cross-lane sequencing constraint). The eval set must
  actively guard against over-asking, not just under-asking.
- **Neutral:** reuses `disambiguate`/`clarify`, so no contract or renderer changes; the user
  sees a confirm/clarify only where the bot genuinely isn't sure.

## Links

- **Generalises ADR-0013** (ask-vs-assert) from facts to term resolutions. Builds on ADR-0012
  (deterministic domain-layer scoring), ADR-0001 (two-step chain; safety in code).
- Uniform signal: Lane A (data). Gate: Lane B (`handleTransition` + the lookup/interest
  resolution points). Eval (gate assertions + over-ask guard): Lane D.
- Closes the F12 / F17 family.
