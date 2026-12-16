# Conversation Design & Task Flows — Career Coaching Chatbot

- **Status:** Working skeleton (2026-12-14) — assembled from [`build-plan.md`](build-plan.md) and
  the ADRs. Sections marked ⬜ **TODO** wait on other lanes (Lane S stories/flow, Lane B final
  intents, Lane C screens, Lane D eval) and are filled when those land.
- **Diátaxis type:** Explanation / reference — how the conversation is designed and how a user
  moves through it. Not the PRD (see [`docs/product/prd.md`](product/prd.md)) and not the UI spec.

> This is the Week 7 **Conversation Design** + **Task Flows** deliverable. It records *how the bot
> talks* — the intents it recognizes, how it stays grounded, how it never dead-ends — and the
> end-to-end flows for our two capabilities. It is **our** design for the mid-life career changer,
> not the teacher's screen order.

---

## 1. The product in one line

A **closed-RAG** career coach over U.S. DOL **O\*NET** data that serves both **career discovery**
("what fits me?") and **career transition** ("where can my experience go?") for a mid-life career
changer — grounded in O\*NET only, cited, and never dead-ending. (Scope: [ADR-0009](adr/0009-scope-discovery-and-transition.md).)

## 2. How a turn works (the pipeline)

A fixed **two-step chain** — a coded workflow, not an autonomous agent ([ADR-0008](adr/0008-no-mcp-coded-workflow.md)):

1. **Interpret** — the model reads the message and returns structured **intent** (JSON): what the
   user wants + the key terms to search.
2. **Retrieve** — *our code* runs the matching O\*NET query (the model never touches the database).
3. **Answer** — the model writes the reply using **only** the retrieved O\*NET text, and cites the
   occupation(s).

The grounding guarantee: the model may **ask** freely but may **assert** only facts it retrieved
(the ask-vs-assert boundary — [ADR-0013](adr/0013-conversational-no-dead-end-replies.md)).

## 3. Intents the bot recognizes

Extended beyond the original set for discovery + transition (Lane B1). Current design set:

| Intent | Fires on | Leads to |
|---|---|---|
| `occupation_info` | a named/evoked job or field | grounded occupation answer |
| interest match | described interests/activities | RIASEC + keyword-first match |
| `disambiguate` | an ambiguous term ("analyst", "design") | "which did you mean?" branches |
| `clarify` | too vague ("work in tech") | one focused clarifying question |
| `related` | "careers like this?" | O\*NET related occupations |
| `transition` | "my role is X → where can it go?" | transfer + gap (pairwise) |
| `out_of_scope` | greetings, meta, off-topic | warm redirect |

⬜ **TODO (Lane B):** confirm the final intent labels and the extraction prompt once Lane B1 lands.

## 4. No-dead-end behavior (the four branches)

The core design fix — the no-match path **coaches** instead of stopping ([ADR-0013](adr/0013-conversational-no-dead-end-replies.md)):

1. **Near-miss** → offer the closest **retrieved** roles, cited.
2. **Too vague** → ask one focused clarifying question (an interest prompt).
3. **Truly off-topic** → a warm redirect naming what the bot *can* do.
4. **In scope but data absent** → an honest-limitation reply (distinct from out-of-scope).

Branches 3–4 stay templated (no model free-association); branches 1–2 use model prose, kept safe by
the ask-vs-assert boundary.

## 5. Grounding & responsible-AI guardrails

- **Closed-RAG:** every factual claim is backed by a retrieved O\*NET record and cited.
- **No pay/outlook:** not in O\*NET (that's BLS) — the bot says so, never invents a figure.
- **Responsible-AI** ([ADR-0012](adr/0012-transition-fit-scorer.md), build-plan §4): never predict
  outcomes ("will I get the job"), never promise earnings, never rate the person, never say which
  job is "better for you"; disclose it's an AI working from O\*NET.

## 6. Task flows

### 6.1 Discovery flow — "what careers fit me?"

```
User describes interests/skills (no title)
  → Interpret: interest match (+ topicQuery keywords)
  → Retrieve: keyword-first occupations; RIASEC fallback
  → Answer: real O*NET roles, each with why-it-fits + citation
  → [if vague] ask one focusing question   [if nothing] offer closest retrieved roles
```

### 6.2 Transition flow — "my experience is X, where can it go?"

```
User gives current role (+ optional target)
  → Interpret: transition intent (source, optional target)
  → Retrieve + score (pairwise, Domain layer — ADR-0012):
       • Transfer: shared high-importance skills/abilities/work activities
       • Gap: what the target needs at higher level that the source lacks (level-aware)
       • "What it takes": education/training/experience delta
  → Answer: transfers + gap + prep, all grounded + cited; never scores the person
```

⬜ **TODO (Lane S):** replace these sketched flows with the committed **user stories** and **screen
flow** from `docs/product/user-stories.md` + `flow.md` once that branch merges. The stories drive
the exact steps, the words, and which §5 parts each screen uses.

## 7. The parts inventory (UI building blocks)

The MUST/SHOULD/COULD parts catalogue lives in [`build-plan.md`](build-plan.md) §5 (our parts list,
our sequence — not the teacher's screen order). Lane C builds the MUST parts to Lane S's flow.

⬜ **TODO (Lane C):** reference the built screens/components once Lane C integrates.

## 8. How "good" is measured

The eval set + rubric (Lane D) grade groundedness, coverage (no false "no match"), transfer/gap
correctness, no-person-scoring, and multi-turn continuity.

⬜ **TODO (Lane D):** link the eval set and the metric definitions (M1–M7) once Lane D lands.

---

*Working skeleton — update as Lanes S/B/C/D land. Source of truth for scope and decisions:
[`build-plan.md`](build-plan.md) and the ADRs.*
