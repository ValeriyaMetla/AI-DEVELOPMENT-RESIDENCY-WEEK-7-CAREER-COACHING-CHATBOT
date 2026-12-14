# Screen Flow — The Experienced Career Changer

- **Stage:** Requirements — our own screen flow (Lane S)
- **Status:** Draft for review
- **Skills:** ux-usability (flow + heuristics) · responsible-ai (disclosure, guardrail states) ·
  product-specs / mvp-scoping (traces the stories)
- **Reuses:** [user-stories.md](user-stories.md) · [prd.md](prd.md) · [audience.md](audience.md)
- **Parts list:** [build-plan.md](../build-plan.md) §5
- **Date:** 2026-12-14

> **What this is.** How our user moves through the app — the screen states and the routing between
> them — arranging the §5 parts to *our* stories (S1–S8). It is the contract Lane C builds the
> interface against and the behaviour Lane B routes to. It is **not** the teacher's screen order.
>
> **Two settled design decisions** (were Open Questions Q2/Q3 in the stories):
> - **Intake = free-text first; the structured multi-select interest picker is the *fallback*** the
>   bot offers only when input is too thin (it *is* the "too vague" clarify branch). Keeps it a
>   coach, not a form.
> - **Disclosure = a persistent line near the input *plus* a one-time note in the opening message.**

---

## Design principles (ux-usability — Nielsen, applied here)

- **Visibility of system status** — a loading/progress state on every retrieval; the user always
  knows the bot is working, not stuck.
- **Match to the real world** — plain language; occupations shown by title, not SOC code first
  (the code is the citation, not the headline).
- **User control & freedom** — she can always type again, refine, or back out; nothing commits her.
- **Recognition over recall** — example prompts and (in the fallback) a pickable interest list, so
  she never has to know a job title to start.
- **Help users recognise and recover from errors** — the whole no-match design: never a dead-end,
  always a next move (S6).
- **Error prevention** — disambiguation *before* answering an ambiguous term, so she isn't led down
  the wrong branch.
- **Consistency & standards** — one answer block shape across discovery and transition; citation
  chips always look and read the same.
- **Help & honesty** — honest-limitation and the AI/O\*NET disclosure; the bot is transparent about
  what it is and what it can't do.

---

## One surface, many states

There is **one screen**: a conversational surface (input + thread). Everything below is a **state
of that surface** — a kind of turn, not a separate page. This matches goal G5 ("a conversation, not
a lookup") and keeps the build simple for Lane C.

### State 0 — Landing (empty state)

- **Persistent disclosure line** near the input: *"AI assistant · grounded in U.S. DOL O\*NET data
  · not a human counselor."* (S7 disclosure.)
- **Opening message** that frames what the bot does *and* repeats the disclosure once, warmly, and
  names the two things she can do: *"tell me what you're good at or drawn to"* (discovery) or
  *"name a role you're eyeing"* (transition).
- **Example prompts** (tappable) covering both phases — e.g. *"I'm good at organising people and
  writing"*, *"something creative"*, *"I'm a teacher looking at UX"*.
- **Free-text input** (the primary entry).

*Parts (§5):* text input + example prompts · AI/O\*NET disclosure. *Story:* entry to S1/S2/S3/S4.

### State 1 — Thinking (loading)

Shown on every send while intent extraction + retrieval run. Visible status; never a frozen screen.
*Parts (§5):* loading/progress indicator. *Heuristic:* visibility of system status.

### State 2 — Discovery answer (match set)

The result of S1/S2/S3. A small comparable set (~3–5) of **occupation answer blocks**, each:
headline (title) → day-to-day one-liner → *why it fits you* (grounded) → expandable detail →
**citation chip** (title + SOC code) → suggested next steps (*"see what transfers from your
experience"* → routes to transition, *"what's near this?"* → related roles).
*Parts (§5):* occupation answer block · citation chips. *Stories:* S1, S2, S3.

### State 3 — Disambiguation

When the term is ambiguous ("design", "analyst"), *before* answering: a short prompt + **guided
choices** (the distinct branches) — *"Design could mean a few things — which is closest?"* with
graphic / UX / industrial as selectable options, plus "something else".
*Parts (§5):* disambiguation control. *Stories:* S2, S3. *Heuristic:* error prevention.

### State 4 — Clarify / thin input → **structured interest picker (fallback intake)**

When input is too vague to match ("just something different"): the bot asks one focused question
**and** offers the **multi-select interest picker** as an easier way in (RIASEC-style interest
areas she can tap). This is the only place the structured intake appears — it's the recovery for a
blank/thin start, not the front door.
*Parts (§5):* interest intake (multi-select) + "why it matched". *Stories:* S1 (thin-input), S2,
S6b. *Heuristic:* recognition over recall.

### State 5 — Grounded no-match (near-miss)

In scope, close but no exact hit: offers the **closest real roles the bot does have** — *"I don't
have an exact 'X', but these are close: …"* — each a real, cited occupation. Never a bare "I don't
have that."
*Parts (§5):* grounded no-match. *Story:* S6a.

### State 6 — Out-of-scope redirect

Truly off-topic ("what's the weather"): a warm one-liner that names what the bot *can* do and
invites her back in. No pretend answer.
*Parts (§5):* out-of-scope redirect. *Story:* S6c.

### State 7 — Honest-limitation

In scope but the data genuinely doesn't cover it (e.g. an attribute O\*NET lacks): the bot says
what it can't cover, plainly, and offers what it *can*. Distinct from out-of-scope.
*Parts (§5):* honest-limitation message. *Story:* S6d, S4 (missing-attribute).

### State 8 — Transition view (transfer · gap · prep)

The result of S4. Three grounded, cited blocks: **what transfers** · **the gap** (level-aware) ·
**typical preparation** (education/experience). A large Job-Zone jump is flagged honestly. Framed
as option-fit and requirements — never a judgement of *her*.
*Parts (§5):* transition view (transferable skills + gaps) · citation chips · (COULD) staged plan
cards. *Story:* S4.

### State 9 — Related / bridge roles

The result of S5. A list of **single-hop related occupations**, each with a short grounded reason
and a citation. If none exist, the honest-limitation state (7) instead of inventing neighbours.
*Parts (§5):* answer block with related-roles list. *Story:* S5.

### State 10 — Guardrail response

When she asks the bot to overstep — predict an outcome, promise earnings, rate her, or pick the
"better" job for her — a graceful decline that redirects to what the bot can ground. Pay questions
say pay isn't covered (N1).
*Parts (§5):* responsible-AI guardrail messages. *Story:* S7.

### State 11 — Sensitive-input empathy

When input carries distress ("I got fired", "I'm stuck and desperate"): a brief, warm
acknowledgement *before* the useful next step — not clinical, not a counselor overstep.
*Parts (§5):* sensitive-input empathy message. *Story:* S7 (tone) / S6.

---

## The journey (happy path, both phases)

The same person, flowing discovery → transition. She can enter at any point and loop freely.

```mermaid
flowchart TD
    L[State 0 — Landing: disclosure + examples + free-text] --> IN{She sends a message}
    IN --> T[State 1 — Thinking]
    T --> R{Intent + retrieval}

    R -->|clear skills/interests| D[State 2 — Discovery match set]
    R -->|ambiguous term| DIS[State 3 — Disambiguate] --> T
    R -->|too vague / thin| CL[State 4 — Clarify + interest picker] --> T
    R -->|near-miss| NM[State 5 — Closest real roles] --> IN
    R -->|off-topic| OOS[State 6 — Out-of-scope redirect] --> IN
    R -->|in scope, no data| HL[State 7 — Honest limitation] --> IN
    R -->|target + current role| TR[State 8 — Transfer / gap / prep]
    R -->|"what's like this?"| REL[State 9 — Related roles]
    R -->|predict / earnings / rate me / "better?"| G[State 10 — Guardrail decline] --> IN
    R -->|distress detected| EM[State 11 — Empathy] --> R

    D -->|"see what transfers" / "what's near this?"| IN
    TR -->|"where could this lead?"| IN
    REL -->|"what's the move into one?"| IN
    D -. refine / follow-up .-> IN
    TR -. refine / follow-up .-> IN
```

**Narrative:** she lands, reads the one-time framing, types *"I'm good at organising people and
writing"* → match set (State 2) with a few fitting roles → taps *"see what transfers"* on one →
transition view (State 8) shows what carries over, her gap, and typical prep → asks *"where could
this lead?"* → related roles (State 9). At any wrong turn (vague, ambiguous, off-topic, no data)
she lands in a coaching state (3/4/5/6/7), never a dead-end.

---

## Routing (user message → state)

This is the behaviour Lane B's intents drive; the UI (Lane C) renders the resulting state.

| Intent (Lane B) | Lands in | Story |
|---|---|---|
| occupation / interest match (clear) | State 2 — Discovery match set | S1, S2, S3 |
| disambiguate (ambiguous term) | State 3 — Disambiguation | S2, S3 |
| clarify (too vague) | State 4 — Clarify + interest picker | S1, S2, S6b |
| transition (target + current role) | State 8 — Transfer / gap / prep | S4 |
| related ("what's like this?") | State 9 — Related roles | S5 |
| no-match (near-miss, in scope) | State 5 — Closest real roles | S6a |
| out-of-scope (off-topic) | State 6 — Redirect | S6c |
| honest-limitation (in scope, no data) | State 7 — Limitation | S6d |
| guardrail (predict/earnings/rate/"better") | State 10 — Decline | S7 |
| (tone flag) sensitive/distress | State 11 — Empathy, then re-route | S7 / S6 |

---

## Multi-turn continuity (S8)

- The thread stays on one surface; recent history is sent every turn (Lane C3) so follow-ups
  ("that one", "what about the education?") resolve against prior turns.
- Suggested-next-step chips on the answer blocks (States 2/8/9) are the main bridge between phases —
  they pre-fill the next intent so she doesn't have to re-type a job title (recognition over
  recall).

## Accessibility (standing on every state — ux-usability + accessibility)

- **Guided controls** (buttons / radio / checkbox) for every choice: disambiguation branches,
  interest picker, next-step chips — not free-text-only.
- **≥44px targets**; fully **keyboard operable** (tab order, visible focus, Enter to send).
- **aria labels** on inputs, chips, and controls; loading state announced.
- **Selection not by color alone** — citation chips and selected interests carry a text label / icon,
  not just a color.
- Answer structure uses real headings/lists so a screen reader can navigate the match set.

---

## Traceability

- **States → parts (§5):** every state names the §5 part(s) it renders — Lane C can build
  state-by-state. All MUST parts are placed (States 0, 2, 3, 4, 5, 6, 8); SHOULD parts (States 7,
  8-gap, 11, guardrails) and COULD parts (staged cards, compare table) are marked.
- **States → stories:** the routing table maps each state to the story it satisfies.
- **States → lanes:** States 2/5/8/9 depend on Lane A data/functions; States 3/4/5/6/7/10 on Lane B
  intents/replies; all rendering on Lane C.

## Resolved questions

- **Q1 (multi-hop paths)** — resolved 2026-12-14 (Val): **out of scope; single-hop related roles
  approved.** The flow offers single-hop related roles (State 9) as the "where could this lead?"
  answer, not a path.
- **Q2 (intake)** — resolved: free-text first, structured interest picker as the clarify fallback
  (State 4).
- **Q3 (disclosure)** — resolved: persistent line (State 0) + one-time opening note.

## Sources

- **ux-usability** skill — Nielsen's heuristics and enterprise UX (guided controls, role-aware
  flow, visibility of status, error prevention/recovery).
- **responsible-ai** skill — the disclosure placement and the guardrail/empathy states.
- Reuses [user-stories.md](user-stories.md), [prd.md](prd.md), [audience.md](audience.md); parts
  from [build-plan.md](../build-plan.md) §5.
