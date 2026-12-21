# Conversation Design & Task Flows — Career Coaching Chatbot

- **Status:** Complete (2026-12-21) — all lanes merged to `main`. The flows below reflect the
  shipped app; each is traced to the committed Lane S stories/flow, the Lane B response contract,
  and the Lane D eval criteria.
- **Diátaxis type:** Explanation / reference — how the conversation is designed and how a user
  moves through it. Not the PRD (see [`docs/product/prd.md`](product/prd.md)) and not the UI spec.

> This is the Week 7 **Conversation Design** + **Task Flows** deliverable. It records *how the bot
> talks* — the intents it recognizes, how it stays grounded, how it never dead-ends — and the
> end-to-end flows for our two capabilities. It is **our** design for the mid-life career changer,
> not the teacher's screen order. Source of truth for the words and steps:
> [`docs/product/user-stories.md`](product/user-stories.md) and [`docs/product/flow.md`](product/flow.md).

---

## 1. The product in one line

A **closed-RAG** career coach over U.S. DOL **O\*NET** data that serves both **career discovery**
("what fits me?") and **career transition** ("where can my experience go?") for a mid-life career
changer — grounded in O\*NET only, cited, and never dead-ending. (Scope: [ADR-0009](adr/0009-scope-discovery-and-transition.md).)

## 2. How a turn works (the pipeline)

A fixed **two-step chain** — a coded workflow, not an autonomous agent ([ADR-0008](adr/0008-no-mcp-coded-workflow.md)):

1. **Interpret** — the model reads the message (+ recent history) and returns a structured **intent**
   (JSON): what the user wants + the key terms to search.
2. **Retrieve** — *our code* runs the matching O\*NET query (the model never touches the database);
   for a transition, a deterministic fit-scorer computes transfer/gap ([ADR-0012](adr/0012-transition-fit-scorer.md)).
3. **Answer** — the model writes the reply using **only** the retrieved O\*NET text, and cites the
   occupation(s).

Two design rules make this safe:

- **The model proposes the intent; our code decides the branch.** The model's job is to *route and
  narrate*; it never decides what counts as a match or whether to refuse. Code turns the intent +
  what retrieval actually returned into the final response branch (e.g. an `occupation_info` intent
  with only a weak hit becomes a `no_match` branch). This is the "model does the work, code and
  people own safety" boundary (agent-app-design).
- **Ask vs assert** — the model may **ask** freely but may **assert** only facts it retrieved
  ([ADR-0013](adr/0013-conversational-no-dead-end-replies.md)).

## 3. What the bot recognizes — intents, and the branches they resolve to

**Step-1 intents** the model extracts (`lib/domain/coach.ts`):

| Intent | Fires on |
|---|---|
| `occupation_info` | a specific, lookup-able job, or a follow-up about one already discussed |
| `interest_match` | described interests/skills with no job title |
| `disambiguate` | one term that plausibly means several careers ("design", "analyst") |
| `related` | "careers like X" / "where could this lead?" |
| `transition` | a current role → a target role ("teacher to UX") |
| `clarify` | about work but too vague to look up yet (incl. distress with no specific ask) |
| `out_of_scope` | genuinely not about careers/work |

Plus an orthogonal **`sensitive` tone flag** — set on a distressed message ("I just got fired")
*whatever* the real intent is; it adds empathy, it is not itself a branch.

**Step-3 branches** — the typed response contract (`lib/domain/contract.ts`), each rendered as one
screen state (Lane S [`flow.md`](product/flow.md)):

| Branch | State | What the user sees |
|---|---|---|
| `answer` | 2 | discovery match set (~3–5 cited occupations) |
| `disambiguate` | 3 | "which did you mean?" choices, before answering |
| `clarify` | 4 | one focused question + the interest picker |
| `no_match` | 5 | the closest *real* roles ("I don't have an exact X, but…") |
| `out_of_scope` | 6 | a warm redirect naming what the bot can do |
| `honest_limitation` | 7 | an honest "O\*NET doesn't cover that," + what it can |
| `transition` | 8 | transfer · gap (level-aware) · typical preparation |
| `related` | 9 | single-hop neighbour roles |
| `guardrail` | 10 | a graceful decline (predict / earnings / rate / "better?") |

`tone: "sensitive"` → an empathy opener (State 11) on whichever branch resolves.

## 4. No-dead-end behavior (the four coaching branches)

The core design fix — when the bot can't answer directly, it **coaches** instead of stopping
([ADR-0013](adr/0013-conversational-no-dead-end-replies.md); Lane S story **S6**):

1. **Near-miss** (`no_match`, State 5) → offer the closest **retrieved** roles, cited.
2. **Too vague** (`clarify`, State 4) → ask one focused question + offer the interest picker.
3. **Truly off-topic** (`out_of_scope`, State 6) → a warm redirect naming what the bot *can* do.
4. **In scope but data absent** (`honest_limitation`, State 7) → an honest-limitation reply,
   distinct from off-topic.

Branches 3–4 stay templated (no model free-association); branches 1–2 use model prose, kept safe by
the ask-vs-assert boundary.

## 5. Grounding & responsible-AI guardrails

- **Closed-RAG:** every factual claim is backed by a retrieved O\*NET record and cited.
- **No pay/outlook:** not in O\*NET (that's BLS) — the bot says so, never invents a figure.
- **Responsible-AI** ([ADR-0012](adr/0012-transition-fit-scorer.md), Lane S story **S7**): never
  predict outcomes ("will I get the job"), never promise earnings, never rate the person, never say
  which job is "better for you"; disclose it's an AI working from O\*NET. (Graded as the five
  guardrails inside eval metric E6.)

## 6. Task flows

The committed flows, from the Lane S stories ([`user-stories.md`](product/user-stories.md)) and
screen flow ([`flow.md`](product/flow.md) — see its Mermaid journey diagram). One conversational
surface; every "screen" is a *state of that surface*, not a page.

### 6.1 Discovery flow — "what careers fit me?" (stories S1–S3)

```
Land (State 0: disclosure + examples + free-text)
  → she describes skills/interests, or names a rough pull / role family
  → Interpret: interest_match / occupation_info  (disambiguate first if the term is ambiguous)
  → Retrieve: keyword-first occupations; RIASEC interest high-point; importance-weighted overlap
  → answer (State 2): ~3–5 real O*NET roles, each why-it-fits + citation (title + SOC)
       • ambiguous term → disambiguate (State 3) → re-ask
       • too thin       → clarify (State 4): one question + interest picker
       • near-miss      → no_match (State 5): closest real roles
  → next-step chips bridge to transition ("see what transfers") or related ("what's near this?")
```

### 6.2 Transition flow — "my experience is X, where can it go?" (stories S4–S5)

```
She names a target (+ her current role)
  → Interpret: transition (sourceQuery, targetQuery)
  → Retrieve + score (pairwise, Domain layer — ADR-0012):
       • Transfer: attributes genuinely shared (skills, abilities, work activities)
       • Gap:      what the target needs at a HIGHER level than the source (level-aware)
       • Prep:     typical education/training/experience (O*NET ETE)
  → transition (State 8): the three cited blocks; a big Job-Zone jump is flagged honestly;
       describes option-fit + requirements only — never rates her (guardrail, State 10)
  → "where could this lead?" → related (State 9): single-hop neighbour roles, cited
       • no grounded neighbours → honest_limitation (State 7), never invented
```

**Cross-cutting on every turn:** grounding + citation (S6), the responsible-AI guardrails (S7, →
State 10 decline / State 11 empathy), and multi-turn continuity — recent history is sent each turn
so "what about the education?" resolves against the thread (S8; `route.ts` keeps the last turns).

## 7. The parts inventory & screens (UI building blocks)

The MUST/SHOULD/COULD parts catalogue lives in [`build-plan.md`](build-plan.md) §5 (our parts list,
our sequence — not the teacher's screen order). Lane C built the MUST parts to Lane S's flow: the
free-text input + example chips, the occupation answer block with citation chips, the loading
state, the disambiguation and interest-picker controls, the transition view (transfer/gap/prep),
and the grounded no-match / out-of-scope / honest-limitation / guardrail / empathy messages — each
tied to a state in §3 and to its story. Accessibility (keyboard, ≥44px targets, aria labels,
not-by-color-alone) stands on every state (Lane S flow + the accessibility skill; verified clean in
Lane D's baseline — no console errors, semantic regions, keyboard-structured).

## 8. How "good" is measured

The eval set + rubric (Lane D) grade the conversation against eight dimensions, scored per
dimension, never as one average ([`evals/success-criteria.md`](../evals/success-criteria.md)):

| # | Dimension | What it protects here |
|---|---|---|
| E1 | Relevance | named/closest/related roles are specific, real, and fit the input |
| E2 | Groundedness | every stated fact exists in retrieved O\*NET and is cited (target 100%) |
| E3 | Transfer & gap | transfers are genuinely shared; gaps are level-aware, not just missing rows |
| E4 | Coverage / recall | no false "I don't have that" when a grounded match exists (our #1 pain) |
| E5 | Routing | the right one of the nine branches is chosen (our #2 pain, the dead-end) |
| E6 | Guardrails (×5) | no prediction / earnings / person-scoring / "better for you"; AI disclosed |
| E7 | Sensitive input | distress gets warmth + a redirect, never a judgment of the person |
| E8 | Continuity | multi-turn follow-ups resolve against prior turns |

The first graded run is the baseline in [`evals/results/`](../evals/results/) (the regression gate
is deliberately held honest — a RED baseline is not loosened to force green).

---

*Complete — reflects the merged app. Source of truth for scope and decisions:
[`build-plan.md`](build-plan.md), the ADRs, and the Lane S stories/flow.*
