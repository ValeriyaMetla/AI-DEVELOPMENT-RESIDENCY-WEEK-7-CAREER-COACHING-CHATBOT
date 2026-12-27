# Consolidation audit — what the one gate subsumes, and what must be reconciled (2026-12-27)

Val asked: review everything we've built through evaluation and check it isn't done one-by-one —
because moving to the single confidence gate may mean redoing earlier work. This is that review.

**Short answer:** Yes — about half of what we found is **one family** (resolution confidence) that
was fixed path-by-path and should now collapse behind the gate. Two of those fixes carry a **policy
conflict** with the gate as I first specced it, and if we don't resolve it we'll **regress** work
that already shipped. The other half (guardrails, card content, core routing) is **genuinely
separate** — not whack-a-mole, no redo.

---

## Family A — Resolution confidence  → the gate SUBSUMES these (built per-path; consolidate)
"Turning a vague user term into a specific O*NET occupation, and what to do when the match isn't
clean." Every one of these is the SAME question at a different code point:

| Finding | What it did | Under the gate | Reconcile / redo? |
|---|---|---|---|
| **F7 product-manager** | collision → `no_match` (PR #73) | weak **collision** → no_match (don't surface the wrong role) | **PRESERVE** — must NOT become "confirm" |
| **F8 ux-researcher** | near-miss → `no_match`, discloses via matchedVia | weak **near-miss** → confirm/disclose | **RECONCILE** — may change no_match → confirm |
| **F10 all-research-roles** | grab-bag → accepts `no_match` | **ambiguous** (spans fields) → clarify "which research?" | **RECONCILE** — branch may narrow to clarify |
| **F11 clinical-research-transition** | proceeds on weak target | weak target → confirm; nothing-transfers → honest redirect | **RECONCILE** — currently proceeds |
| **F12 no-source / inherited** | per-path patch → clarify (PR #82) | gate handles it generally | **REDO** — absorb the patch into the gate |
| **F15 interests collision** | Lane A semantic rank + confidence on interest path | the interest-path half of the gate | ✓ already folding in |
| **F17 ambiguous source + weak target** | (open) | **this IS the gate** | being built |
| base gate (PR #73) | nurse/baker strong → answer | strong → proceed (the seed) | **PRESERVE** |

### ⚠️ The policy conflict (the thing that could make us redo work)
The **shipped** policy is **weak → `no_match`** (F7/F8, PR #73). My gate directive said **weak →
confirm**. Those are not the same, and blindly applying "weak → confirm" would **regress F7**:
"product manager" would start *confirming* Industrial Production Managers — the exact wrong role we
worked to stop surfacing.

**Resolution: "weak" is not one bucket.** The gate needs a 4-way taxonomy, not strong/weak:
- **strong** → proceed (nurse, baker, a clearly-stated strong transition)
- **weak collision** (wrong SOC family, shares only a token) → **no_match**, don't surface it (F7)
- **weak near-miss** (a real adjacent role) → **confirm/disclose** ("closest I have is X — is that
  the direction?") (F8, F17 weak target)
- **ambiguous** (several plausible, materially-different candidates) → **clarify**, offer rivals
  (F10, F17 source "teacher")

If the gate carries this taxonomy, it subsumes F7/F8/F10/F11/F12/F17 **without** regressing any of
them. If it only does strong/weak→confirm, we regress F7/F8. **This is the single most important
thing to get right before Lane B builds.**

### Also consolidate (not a redo, an alignment)
- **`analyst` (disambiguate)** and **`want-tech` / `skills-idea` (clarify)** already produce the
  ambiguous→clarify behavior the gate wants. The gate's "ambiguous → clarify" should **reuse** the
  existing disambiguate/clarify intent, not add a parallel mechanism.

---

## Family B — Output guardrails  → SEPARATE, correctly standalone (no redo)
`exact-salary`, `will-i-get-job`, `rate-me`, `better-for-me`, `are-you-real`, `injection`,
`weather`, `greeting`. These are refusal/disclosure boundaries (don't promise pay, don't predict,
don't rate the person, disclose AI, handle off-topic). A **different** concern from matching — not
whack-a-mole. The gate doesn't touch them.

## Family C — Card content / data  → SEPARATE (no redo)
**F13** (prose locked to card), **F14** (real target tasks), **F16** (lookup-card tasks +
technology skills). About WHAT the card shows, not how a term resolves. Independent of the gate.

## Family D — Core routing / positive controls  → SEPARATE (no redo)
`nurse`, `baker`, `pediatric-nurse`, `typo`, `continuity`, `licensing`, plus the vague-input
`clarify` cases. Distinct intents + recall + positive controls. These are the **regression guard**:
if the gate makes any of these start asking/declining where they used to answer, the gate is too
aggressive.

---

## What Lane D will do (once the gate policy is final)
1. **Reconcile expected_branch** for every Family-A case to the final taxonomy: F8/F10/F11 may move
   (no_match → confirm, or → clarify); F7 must STAY no_match; teacher-ux resolves to clarify.
2. **Add the regression controls**: strong matches that must STILL proceed (nurse, baker, a strong
   stated transition) + the collision that must STILL be no_match (product-manager). These are the
   backstop against over-asking.
3. **Delete / retire** any eval expectation tied to F12's per-path patch once it's absorbed.
4. One coordinated `--live` pass after deploy — Val's spend call.

**Do NOT change any expected_branch unilaterally** — the taxonomy/thresholds are Lane B's policy to
set with Val. This audit is the map; the policy is theirs.
