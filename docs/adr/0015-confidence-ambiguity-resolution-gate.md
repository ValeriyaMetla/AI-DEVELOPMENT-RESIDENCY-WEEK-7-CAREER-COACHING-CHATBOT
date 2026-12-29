# ADR-0015 — One confidence/ambiguity gate on every term→occupation resolution

- **Status:** Accepted
- **Date:** 2026-12-27
- **Refined:** 2026-12-27 — split "weak" into **collision** vs **near-miss** (same day,
  pre-implementation; same decision, more precise — not a superseding ADR). See Decision.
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
confidence bucket, and the bot applies a single rule. "Weak" is **not one bucket** — a weak match
is either a lexical accident or a genuine near-neighbour, and the two must be handled oppositely:

- **strong → proceed** (answer / run the analysis). *Always.* The gate may never downgrade a
  strong match to a question — this is the invariant that keeps the bot useful.
- **weak collision** (the query token matched only as a *buried substring* — it falls inside a
  larger word, never as a whole word, e.g. "product" inside "Produ**ction**" →
  *Industrial Production Managers*) **→ `no_match`; do not surface it.** This is the one that
  matters most: treating a collision as "confirm" would resurrect **F7**, asking the user to
  confirm the exact wrong role we worked to suppress.
- **weak near-miss** (a genuinely adjacent real role) **→ confirm / disclose** — name the single
  best guess and ask if it's the right direction; do **not** run transfer/gap or present a full
  answer until confirmed (no analysis on an unconfirmed premise).
- **ambiguous** (the term plausibly means several materially different occupations) **→ clarify** —
  offer the rival candidates to pick from, never pick one arbitrarily.

**Never assert a weak or ambiguous resolution as fact.** This generalises ADR-0013: 0013 said
*assert only retrieved facts*; 0015 adds *don't assert an uncertain interpretation of the
user's term as fact either*.

### Policy (set with the product owner, 2026-12-27)

- **Reuse existing branches — no new contract type.** Ambiguous → the **`disambiguate`** branch
  (rivals as pick-one chips). Weak near-miss → the **`clarify`** branch (name the one guess, ask
  to confirm). Weak collision → the existing **`no_match`** path (the role is simply not
  surfaced). The gate is a new *trigger* for branches the contract already has (judge-arch:
  keep the contract lean).
- **The collision-vs-near-miss boundary (the crux):** a weak match is a **collision** when the
  query token matched only as a *buried substring* (inside a larger word, never whole-word) —
  Lane A's `matchKind = substring`; it is a **near-miss** when it matched as a real alias,
  crosswalk pin, or typo-fuzzy (`matchKind = alias | pin | fuzzy`). A description-only hit
  (`matchKind = description`) is a **collision** too — an incidental mention in the description
  prose, not a real alternate title, so it is suppressed like a buried substring (collision =
  matched by accident of text; near-miss = matched to a real alternate identifier of a role).
  Lane B maps `matchKind → bucket`; the bucket **policy** stays in the domain
  layer (judge-arch) while the match **facts** stay in Lane A. We deliberately do **not** use
  SOC-major-family distance — that needs a resolved reference role a bare term doesn't have; the
  buried-substring test is what actually catches F7 (verified live: all four Production Managers
  return `substring`, while whole-word "Product Development Managers" returns `title`).
- **Rivals offered on ambiguous: top 3**, plus the standing "or tell me more" path.
- **Weak holds the analysis** — confirm before running transfer/gap (as F12 already does).
- **Transition with both ends uncertain: resolve source first, one question at a time** — the
  source is the premise; ground it before the target.
- **Strong-proceed is inviolable** — nurse/baker lookups answer; a clearly-stated strong
  transition runs. Over-asking is a regression, guarded by the eval set (Lane D).

### Division of labour

- **Lane A (data):** every match carries `confidence` (`strong`/`weak`), `matchKind`
  (`title | substring | alias | pin | description | fuzzy`), `matchedVia`, `onet_soc_code` and
  `title` — the facts the gate reads. `matchKind` is the computable collision input (buried
  substring vs alias/fuzzy); true SOC-family distance is **not** computable for a bare term, so the
  gate uses `matchKind`, not family distance. Ambiguity is a property of the *query*, not one match,
  so it is a separate additive helper `detectAmbiguity(term) → { ambiguous, rivals }` — its own full
  whole-word survey returning one representative per SOC family in deterministic SOC order;
  `findOccupations` keeps its signature (no breaking envelope). The RIASEC interest path resolves a
  type, not a term, so it is inherently non-ambiguous; its lexical topic goes through
  `detectAmbiguity` like any term.
- **Lane B (domain):** replace the scattered per-branch checks (no-source, inherited-source,
  ambiguous-source, weak-target) with this one gate at each term→occupation point. Map
  `match.matchKind → bucket` (title→strong, substring/description→collision, alias/pin/fuzzy→
  near-miss) and call `detectAmbiguity` for the ambiguous case; **own the which-kind→which-bucket
  policy** (it supersedes the ad-hoc F7 `isModifiedAliasCousin` / `nearMiss` checks, which this
  generalises). Consume the signal; never recompute relevance (that stays Lane A's — judge-arch).
- **Lane D (eval):** reconcile `expected_branch` to the 4-way policy (F8/F10/F11 may move;
  **F7 must stay `no_match`**; teacher-ux resolves to clarify) and add cases that assert the gate —
  collision → no_match, near-miss → confirm, ambiguous → clarify — **plus** strong-match controls
  that must still proceed (nurse / baker / strong transition: the over-ask regression guard).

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
- **Treat all weak matches the same (one "weak → confirm" rule).** Rejected — the audit (Lane D)
  showed it regresses F7: a collision like "product manager" → *Industrial Production Managers* is
  weak, so a single rule would *confirm* it, re-surfacing the exact wrong role F7 suppressed. Weak
  must split into collision (drop) and near-miss (confirm).

## Consequences

- **Positive:** one documented rule is the single source of truth for the assert-as-fact
  family; it subsumes F12 and F17 and blocks future variants by construction. The grounding
  guarantee now covers the *resolution*, not just the *facts*.
- **Negative:** depends on Lane A exposing the uniform `confidence`+`ambiguous` signal on every
  path before Lane B can build the gate (a cross-lane sequencing constraint). The eval set must
  actively guard against over-asking, not just under-asking.
- **Neutral:** reuses `disambiguate`/`clarify`, so no contract or renderer changes; the user
  sees a confirm/clarify only where the bot genuinely isn't sure.

## Multi-turn follow-through (F22) — 2026-12-28

The gate above resolves each turn correctly in isolation (verified live, 28/28). A later human-eval
pass found the layer *under* it was missing: across turns the transition didn't thread state — it
kept a target the user **corrected** on the next turn and re-asked a source they had already stated
("I'm a barista moving into UX" → turn 2 "user experience researcher" → it kept Web & Digital
Interface Designers and re-asked "are you coming from barista?"). Single-turn resolution was not at
fault; this layer was never built.

Decision: thread the state in the **router** (`extractIntent`) — the only layer with the whole
conversation — not in a per-message keyword check:

- **The user's latest named role wins.** A correction becomes the new `targetQuery` and re-enters
  the gate (→ strong/near-miss/no_match on the user's word); a role the *assistant* suggested is
  never the target unless the user affirms it.
- **A new `sourceStated` flag** on the intent records whether the user stated the current role as
  THEIR OWN (true) or merely looked it up (false). `handleTransition` trusts it —
  `intent.sourceStated ?? mentionsRole(message, …)` — re-asking only when the source was not stated
  as theirs. This preserves **F12** (don't assert a looked-up role) *and* fixes **F22** (don't
  re-ask a stated one) — a distinction a single-message keyword test cannot make. `??` not `||`: a
  router `false` is a real "not stated" and must not fall through to the keyword check.

Trade-off: the "is this really their role?" judgment moves from a deterministic keyword check into
the LLM router — the right place (only it has the context), explicit and eval-able via the flag, but
verified by Lane D's live eval, with the keyword check kept as a deterministic fallback.

## Links

- **Generalises ADR-0013** (ask-vs-assert) from facts to term resolutions. Builds on ADR-0012
  (deterministic domain-layer scoring), ADR-0001 (two-step chain; safety in code).
- Uniform signal: Lane A (data). Gate: Lane B (`handleTransition` + the lookup/interest
  resolution points). Eval (gate assertions + over-ask guard): Lane D.
- Closes the F12 / F17 family; the 2026-12-28 addendum extends it to multi-turn follow-through (F22).
