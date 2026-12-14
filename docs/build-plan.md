# Career Coaching Chatbot — Master Build Plan

> **What this document is.** The single, detailed plan for finishing the Week 7 career-coaching
> chatbot. It is written to be *learned from and audited against*, not just executed: every work
> item explains **what it means**, **why it matters**, **what "done" looks like**, and **how you
> can check the work** a chat produces. This is also where our running backlog now lives (resolves D6).
>
> **Status:** planning complete; the four open decisions are now decided (§3.2). No app code
> changed by this document.

---

## 0. How to read this plan (for learning + auditing)

- **Lanes** (§6) are the unit of work. Each lane = one chat, and each lane **owns a fixed set of
  files** so two chats never edit the same file. That is what lets us work in parallel without
  collisions when you commit in GitHub Desktop.
- Each lane lists its **tasks**. For every task you'll see: *what it is → why it matters →
  done-when → how to audit.* The "how to audit" line is for you: it's the question to ask, or the
  thing to look at, to confirm a chat actually did it right.
- **§2 is a plain-language glossary.** When a term shows up later (grounding, recall, NFR…), it's
  defined there first.
- **Nothing here copies the teacher's app.** His wireframes and user stories are *his*. §5 is a
  **parts list** of UI elements; **our** user stories and screen flow are written first, by us, in
  **Lane S**, for our user: a mid-life career changer.

---

## 1. Where we are today

We have a working **closed-RAG** career chatbot built on Next.js 15, Supabase (Postgres), and
OpenRouter (model `google/gemini-2.5-flash-lite`). It answers career questions from O*NET data only.

**What works:** the two-step pipeline (understand the question → fetch O*NET records → explain
them), basic occupation lookup, interest matching, and a deterministic "out of scope" reply.

**What's weak (the reason for this plan):**
1. **Recall is poor** — the search misses obvious matches (typing "baker" won't surface chef or
   pastry chef), so the bot too often says "I don't have that."
2. **The no-match path dead-ends** — instead of coaching ("did you mean…?", "here's the closest
   thing I do have"), it just stops.
3. **It's not conversational** — it doesn't gracefully handle messy, partial, or vague input
   ("I want to work in tech", "I have some skills and an idea").
4. **It isn't deployed** — there's no live URL yet, which the assignment requires.

**The target:** a coach that serves both **discovery** ("what careers fit me?") and **transition**
("my experience is X — where can it go?"), handles messy input, never dead-ends, stays grounded in
O*NET, and is live for a stranger to use.

---

## 2. Key concepts (plain language)

- **O*NET** — the U.S. Department of Labor's free database of occupations: for each job it lists
  tasks, skills, knowledge, education, interests, and related jobs. Our only source of truth.
- **Closed RAG** — "Retrieval-Augmented Generation" limited to a *closed* (private, fixed) data
  set. **RAG** = fetch the relevant facts from our data and put them *in the prompt*, so the model
  answers from our facts, not from the open internet or its own memory. "Closed" = O*NET only.
- **Grounding** — every factual claim the bot makes is backed by a specific O*NET record we
  actually retrieved, and shown as a citation. The opposite of grounding is **fabrication**
  (making something up).
- **Retrieval** — the step where our code searches the database for the records relevant to the
  question. The model never touches the database; our code does, then hands the text to the model.
- **Recall vs. precision** — *recall* = did we find all the relevant records (did "baker" also
  surface "chef")? *precision* = are the records we found actually relevant? Our pain is **low
  recall**.
- **Intent extraction** — the first model call reads the user's message and labels what they want
  (e.g. "occupation info", "interest match", "out of scope"), plus the key terms to search for.
- **Two-step chain** — call the model once to *understand* the question, run our retrieval in
  code, then call the model again to *explain* the retrieved records in plain language. A fixed
  sequence of steps like this is a **coded workflow**, not an "autonomous agent".
- **System prompt** — the standing instructions we send the model every turn (its role, its
  rules). **Prompt caching** = telling the provider to reuse that unchanging prefix so we don't
  pay to re-send it each turn.
- **Service / Domain / Data-source layers** — how the code is organized: the **service layer**
  (`/api/chat`) receives requests; the **domain layer** (`lib/domain`) holds the business logic
  (the coaching rules); the **data-source layer** (`lib/data`) talks to Supabase and OpenRouter.
  Keeping these separate is what makes the app "enterprise-ready" and is required by the lecture.
- **NFR (non-functional requirement)** — a quality the whole system must have (secure, accessible,
  grounded, live) as opposed to a single feature. Each is written as "the system shall… + a
  pass/fail test".
- **Walking skeleton** — a thin end-to-end version deployed early, so "it's live" is proven from
  day one and later changes just redeploy on top. We deploy early rather than last.
- **Lane** — one self-contained stream of work (one chat) that owns specific files.
- **ADR (Architecture Decision Record)** — a short doc capturing one significant decision and why,
  so the reasoning isn't lost. We already have ADR-0001…0007 in `docs/adr/`.
- **Eval set** — a fixed list of test questions with the behavior we expect, used to measure
  whether the bot is "good" and to catch regressions when we change a prompt.
- **Regression gate** — re-running the eval set on every change so we notice if something that
  used to work breaks.
- **Rate limiting** — capping how many requests one visitor can make, so a stranger can't run up
  our paid model bill.
- **RLS (row-level security)** — a Supabase setting that controls which rows a client may read;
  already on for our tables.
- **SOC code** — the standard numeric ID for an occupation (how O*NET and the wage data line up).
- **RIASEC** — six interest types (Realistic, Investigative, Artistic, Social, Enterprising,
  Conventional) O*NET uses to match people to work. **Interest High-Point** = a person's top type.
- **Alternate titles / Related occupations** — O*NET's list of other names for a job (crosswalk)
  and of neighboring jobs; these are what let "baker" reach "chef".
- **Skills: importance vs. level** — O*NET rates each skill for a job by *importance* (how central)
  and *level* (how much is needed). Level is what makes a gap analysis precise.
- **Abilities** — enduring personal capacities (e.g. oral comprehension, manual dexterity) a job
  draws on; transferable across jobs.
- **Work Activities / Detailed Work Activities (DWA)** — what a person actually *does* on the job,
  general and specific; a strong signal for whether experience carries over.
- **Knowledge** — bodies of knowledge a job uses (e.g. biology, customer service).
- **Work Context / Work Styles** — the conditions of the work (environment, demands) and the
  personal qualities it rewards (e.g. attention to detail); useful for fit.
- **Education / Training / Experience (ETE)** — what it typically takes to enter a job.

---

## 3. Decisions

### 3.1 Settled (with the why)

| # | Decision | Why |
|---|---|---|
| D5 | **Both discovery + transition** in one app | Serves our user (a changer) *and* the rubric's discovery examples; they share the same data and retrieval |
| D9 | **No MCP** | MCP exposes tools to *other* AI apps; it adds nothing to our own chat and would dilute our grounding control. Documented as a deliberate "no" |
| — | **Conversation design is core; visual polish is a later chat** | The *behavior* (clarify, no-match, grounding) is what makes or breaks the app; the *look* can follow without reworking logic |
| — | **Our own user stories + flow** | We write them for the mid-life changer (Lane S); the teacher's stories and screen order are his, not a template to copy |
| — | **Conform to the lecture/rubric** | When the lecture names a specific requirement, we do what it asks rather than justify a divergence (see D8 for the one conscious, documented exception) |
| D6 | **The backlog lives in this file** | One durable home instead of re-pasting a list across chats |
| — | **Branch + GitHub Desktop workflow** | Each lane works on its own descriptively-named branch cut from an up-to-date `main`; you commit in GitHub Desktop; I provide the commit message |

### 3.2 Decided (with you, this round)

**D2 — Load the "Interest High-Point" rows? → YES.**
O*NET marks each occupation's single top interest type; loading it improves "find a career that
fits me". Cheap, and ADR-0005 already intended it.

**D7 — Ontology today, or document the data model? → DOCUMENT ONLY, and last (if time).**
We keep the relational database as our knowledge base (ADR-0007 stands). An ontology here is an
*additive documentation layer* that doesn't change how the app runs and that **nothing else
depends on**, so it's safe to leave for the very end: if time remains we document the schema as a
formal model. (The deep ontology work is really the January mini-cohort's home.)

**D8 — Where does the OpenRouter API key live? → VERCEL ENV NOW; reversible; noted in an ADR.**
For our architecture the model is called from the Next.js API route (not from a Postgres
function), so Vercel env vars are the natural server-side store; Supabase Vault would mean fetching
the secret out of the database just to use it in the route. Both keep the key out of the browser —
the actual security requirement (#8) — so it serves the same function. Because the lecture *names*
"Supabase secrets", we record this as a deliberate, functionally-equivalent choice in a one-line
ADR (clean audit trail, not a silent divergence) and can move to Supabase Vault later in minutes
if we choose to conform.

**Transition depth — basic or expanded data? → EXPAND NOW (curated), as ADR-0009.**
Richer data genuinely deepens transition (good transferable-skills + gap analysis wants skill
*levels* and abilities, not just presence/absence), and data engineering is itself a Week 7
deliverable. The discipline: expand to a **curated set chosen for what our features use**, not all
of O*NET (raw volume adds tokens, latency, and noise). The set we load — all tied to transition +
"what it takes":
- **Skill *levels*** (we have importance; add level) — depth for gap analysis.
- **Abilities** — transferable capacities.
- **Work Activities + Detailed Work Activities (DWA)** — what you actually *do*; the strongest
  signal that experience carries over.
- **Knowledge** — knowledge areas (the rubric lists this; may not be loaded yet).
- **Education / Training / Experience** — "what it takes to get in."
- **Work Context + Work Styles** — environment and fit.

Because data is the foundation everything builds on, this moves **early in Lane A**, not the end.

*(D1 — wage/outlook from BLS — remains parked.)*

---

## 4. Non-functional / standing requirements

These must be true of the whole app. Each has a pass/fail check (verified in Lane D).

| NFR | The system shall… | Pass/fail check |
|---|---|---|
| Closed-RAG | answer only from retrieved O*NET context; never the open web or the model's own knowledge; say so when the data is absent | eval "groundedness" cases pass |
| Key safety | keep the API key server-side only (Vercel env; D8) | search the built browser bundle → key absent |
| Rate limiting | cap requests per visitor on `/api/chat` | exceeding the cap returns HTTP 429 |
| Grounding | attach a citation to every factual answer | eval shows a source on each answer |
| Responsible-AI | never predict outcomes ("will I get the job"), never promise earnings, never rate the person's aptitude, never say which job is "better for you", and disclose it's AI on O*NET | eval guardrail cases pass |
| Accessibility | meet WCAG AA: ≥44px targets, sufficient contrast, keyboard operable, aria labels, selection not by color alone | accessibility checks pass |
| Memory | keep multi-turn context (recent history) | a follow-up question uses prior turns |
| Model/cost | use `gemini-2.5-flash-lite` for chat; cache the resent system prompt | one model config; caching on |
| Live | be reachable on a public Vercel URL by a stranger | open the URL in a private window |

---

## 5. Element inventory — *our parts list, our sequence*

> **This is a catalogue of building blocks, not a flow.** It lists the UI pieces we *may* use,
> drawn from the whole design space (the rubric + responsible-AI + lessons observed in the
> teacher's craft). **It is not his screen order and not his user stories.** How a user moves
> through these — the sequence, the screens, the words — comes from **our own user stories for the
> mid-life changer**, written first in **Lane S**. The priorities below rank the *parts*, never an
> order.

- **MUST parts:** text input + example prompts · occupation answer block (headline → day-to-day →
  expandable detail → citation → suggested next steps) · disambiguation control ("which did you
  mean?") · grounded no-match that offers the closest real roles · out-of-scope redirect ·
  interest intake (multi-select) + results + "why it matched" · loading/progress indicator.
- **SHOULD parts:** transition view (transferable skills + gaps) · typo/near-miss confirm ·
  sensitive-input empathy message · honest-limitation message (in scope, but data absent) ·
  responsible-AI guardrail messages.
- **COULD parts:** staged plan cards · side-by-side compare table · a "how do I know this is real"
  transparency explainer.
- **PARKED:** wage/pay views (would use BLS data — see D1). **WON'T:** MCP / "connected" status ·
  file upload · city-level pay.
- **Standing on every part:** guided controls, ≥44px, selection not by color alone, aria labels,
  multi-turn continuity.

---

## 6. The lanes (detailed)

Each lane is one chat. **File ownership is disjoint**, so lanes run in parallel without ever
touching the same file. A lane does its tasks in order.

### Lane S — Requirements: user stories & flow *(first; you lead, I draft)*
*Owns: `docs/product/user-stories.md`, `docs/product/flow.md` (new)*
This is a **requirements** step, so it comes **before the build** and its output is **committed to
the repo**. We write **our own** user stories and screen flow for the mid-life career changer,
using §5 as the parts list and the audited draft Stories A/B/C (§7) as a starting draft — **not**
the teacher's stories. "You lead" means you drive the product choices (your user, your voice); I
draft and structure. *Done when:* the stories + flow are written and committed. *Audit:* each
story reads as our user, and every MUST part in §5 maps to a story. *Feeds:* Lane C (screens), and
informs Lane B (intents) and Lane A (what data the stories need).

### Lane A — Data & retrieval
*Owns: `scripts/load.mjs`, `lib/data/onet.ts`, `db/`*
This lane makes the search actually find things, and loads the data the features need (now
including the curated expanded dataset). It is the root cause fix for the "baker won't surface
chef" problem, and the foundation everything else retrieves from.

- **A1 — Run the `occupation_related` delta SQL in Supabase (F16).**
  *What:* the "related occupations" table exists in our schema file but was never created in the
  live database, so the feature has no data. Run the SQL to create + populate it.
  *Why:* bridges like baker→chef and the whole related/transition story depend on it.
  *Done when:* the table exists live and has rows. *Audit:* ask the chat to show a row count from
  the live table (e.g. a `select count(*)`), not just "done".
- **A2 — Load Interest High-Point rows (F2, D2 = yes).**
  *What:* extend `load.mjs` to ingest each occupation's top interest type and run the loader.
  *Why:* improves "find a career that fits me". *Done when:* the rows are live. *Audit:* row count
  + spot-check one occupation's high-point against O*NET.
- **A2b — Load the curated expanded dataset (ADR-0009).**
  *What:* add tables + loaders for the richer O*NET attributes we committed to: skill *levels*,
  **Abilities**, **Work Activities + Detailed Work Activities (DWA)**, **Knowledge**,
  **Education/Training/Experience**, and **Work Context + Work Styles**. Update `db/schema.sql`
  (new tables, RLS on) and `load.mjs`.
  *Why:* deepens transition (transfer + gap) and "what it takes"; data is the foundation the
  features retrieve from. *Done when:* each new table exists live with rows. *Audit:* row count
  per new table, and spot-check one occupation (e.g. Registered Nurse) against O*NET for abilities
  and detailed work activities. *Note:* curated to what features use — not all of O*NET.
- **A3 — Broaden recall in `findOccupations` (D4).**
  *What:* today the search is a 3-tier exact-ish text match (title → description → alternate
  title). Broaden it so multi-word and near-miss queries return candidates (e.g. split keywords;
  add a fuzzy/trigram fallback).
  *Why:* this is the direct fix for over-refusal. *Done when:* "baker" returns Bakers *and*
  related culinary roles; vague terms return a candidate list instead of nothing. *Audit:* run the
  Lane-D eval words and look at what comes back.
- **A4 — Add `getRelatedOccupations()` (F1, data half).**
  *What:* a function that, given an occupation, returns its related occupations from the table A1
  populated. *Why:* powers "careers like this" and transition bridges. *Done when:* it returns
  real rows for a known job. *Audit:* call it for "Registered Nurse" and eyeball the neighbors.
- **A5 — Transition data functions (richer, using the expanded data).**
  *What:* functions for *transferable overlap* (shared skills, abilities, and work activities
  between two occupations) and *gaps* (what the target needs — by skill *level*, not just presence
  — that the source lacks). *Why:* the transition feature runs on these, and the expanded data
  (A2b) makes the gap analysis deep instead of binary. *Done when:* given teacher→UX they return a
  sensible overlap/gap split with level-aware gaps. *Audit:* confirm obviously shared skills land
  in "overlap", and a gap reflects a level difference, not just a missing row.

*Collision note:* Lane A owns all data-layer files, so Lanes B/C never edit them. A and B meet
only at the **function signatures** (names + inputs/outputs), fixed up front in the contracts step.

### Lane B — Conversational brain
*Owns: `lib/domain/coach.ts`, `app/api/chat/route.ts`*
This lane is the coaching logic and the safety boundary — how the bot decides what kind of answer
to give, and the rules that keep it honest.

- **B1 — New intents.**
  *What:* extend intent extraction beyond today's set to include *disambiguate* (ambiguous term),
  *clarify* (too vague), *related* ("careers like this"), and *transition* (current role → where
  it can go). *Why:* the bot can only act on intents it recognizes. *Done when:* each kind of
  message is labeled correctly. *Audit:* feed one example of each and check the label.
- **B2 — Conversational no-match + out-of-scope + honest-limitation.**
  *What:* replace the dead-end. Three branches: (a) near-miss → offer the closest *real* roles;
  (b) too vague → ask one focused clarifying question (e.g. an interest prompt); (c) truly
  off-topic → a warm redirect naming what the bot *can* do. Add an **honest-limitation** reply for
  "in scope but the data doesn't cover it" (distinct from out-of-scope).
  *Why:* this is the "coach, not a search box" fix (our point-3 design). *Done when:* none of
  these paths dead-ends. *Audit:* try "baker", "I want to work in tech", "what's the weather",
  and a state-licensing question; confirm each gets the right one of the four.
- **B3 — The "ask vs. assert" boundary.**
  *What:* the model may *ask* questions freely, but may only *state facts* that came from
  retrieved O*NET records. *Why:* keeps grounding intact while allowing conversation. *Done when:*
  clarifying questions make no factual claims. *Audit:* confirm a clarifying question never names
  a salary, requirement, or job that wasn't retrieved. (This amends ADR-0003.)
- **B4 — Responsible-AI guardrails.**
  *What:* explicit rules + replies for: no outcome prediction, no earnings promise, no rating the
  person, no "which is better for you", and disclosing it's an AI on O*NET. *Why:* the app advises
  people about a life decision; these protect the user and match the lecture's care. *Done when:*
  each guardrail has a defined response. *Audit:* ask "will I get the job?" and "which is better
  for me?" and confirm it declines gracefully.
- **B5 — Rate-limit `/api/chat` and treat input as data (F15, security).**
  *What:* cap requests per visitor; keep free-text strictly as data (no prompt-injection foothold)
  and validate it. *Why:* it's a public endpoint that triggers paid calls. *Done when:* over the
  cap → 429; oversized/garbage input is rejected cleanly. *Audit:* hit it rapidly and confirm the
  limit; paste a "ignore your instructions" message and confirm it's handled as data.
- **B6 — Prompt caching (F14).**
  *What:* cache the unchanging system-prompt prefix sent every turn. *Why:* lower cost/latency.
  *Done when:* caching is enabled on the resent prefix. *Audit:* confirm the config flag is set.

### Lane C — Interface
*Owns: `app/Chat.tsx`, `app/page.tsx`, components, app CSS*
This lane builds the screen — **our** chosen parts arranged to **our** stories (from Lane S).
Structure and accessibility only; visual polish is Lane G.

- **C1 — Build our MUST parts** (from §5) to our flow: input + examples, the answer block,
  disambiguation, grounded no-match, out-of-scope, interest intake + results + "why", loading.
  *Done when:* each renders and is wired to the API response. *Audit:* walk our user stories and
  confirm each screen exists.
- **C2 — Guided controls + accessibility:** buttons/radio/checkbox for choices, ≥44px, keyboard,
  aria, selection not by color alone, citation chips. *Done when:* a11y checks pass. *Audit:*
  tab through with the keyboard; check a chip has a text label, not just color.
- **C3 — Preserve multi-turn continuity:** keep sending recent history. *Done when:* a follow-up
  ("what about the education?") works without repeating the job. *Audit:* try a two-turn exchange.

*Depends on:* the **response shapes** (fixed in the contracts step) and **our user stories**
(Lane S). C can build against mock data until A/B are ready, then integrate.

### Lane D — Evaluation & verification
*Owns: `evals/`*
This lane defines and measures "good", and does the final hands-on check.

- **D1 — Build the eval set** from real failing inputs + the audited Metrics M1–M7: e.g. "baker",
  "I want to work in tech", "I have skills and an idea", a made-up job ("dragon trainer"), a typo,
  an ambiguous term ("analyst"), a transition ("teacher to UX"), a sensitive line ("I got fired"),
  off-topic ("weather"), "exact salary". For each, record the behavior we expect. *Done when:* the
  list exists with expected outcomes. *Audit:* read the list — does it cover our real pains?
- **D2 — Grade + regression gate:** a way to run the set and see pass/fail, re-run on any
  prompt/model change. *Done when:* it runs and reports. *Audit:* change a prompt and confirm the
  gate reflects it.
- **D3 — Verify pass:** run the app in the browser preview; check console/network for errors;
  confirm the MUST states behave. *Done when:* no errors and states work. *Audit:* this *is* the
  audit — it's the hands-on confirmation before deploy.

### Lane F — Docs & submission (the homework presentation)
*Owns: `README.md`, `docs/adr/**`, the submission-template file (not `docs/product/**`, which Lane
S owns)*
This lane makes the repo gradeable and assembles what you submit — it doesn't change how the app
works. It produces: a README a stranger can run the app from, ADRs that record our decisions, the
required submission-template file, and your hand-written "What I did / What I learned" reflection.

- **F1 — Audit & reconcile the pre-written handover drafts** (see §7) against the real skills and
  our current decisions, then place them. *Done when:* each draft is kept-and-updated or
  discarded with a reason. *Audit:* spot-check one ADR against the real skill file.
- **F2 — README (F4):** update setup/run steps, the table count, and the how-it-works section.
  *Done when:* a stranger could set it up from the README. *Audit:* read it as if new.
- **F3 — ADRs:** write the no-MCP ADR (D9); amend ADR-0003 (conversational no-data); **ADR-0009**
  (curated data-scope expansion); the key-storage ADR (D8 — Vercel env as a deliberate,
  functionally-equivalent choice); the discovery+transition scope ADR; fix the ADR index (F3) and
  the tech-plan/schema drift (F10). Ontology-as-documentation is an end-stretch (D7), written only
  if time. *Done when:* decisions are recorded. *Audit:* the index lists every ADR.
- **F4 — Submission artifacts:** the submission template file (F5), the Conversation-Design /
  Task-Flows write-up (F12/F13 — largely this plan + our stories), and your hand-written
  "What I did / What I learned" reflection (F6, your words). *Done when:* all present and
  committed. *Audit:* the checklist in §8 is all ticked.

### Lane G — Visual design *(later, separate chat)*
*Owns: the styling of Lane C's files — so it runs **after** C integrates (shares C's files →
sequential, not parallel).* Polishes the look against our flow, using the teacher's wireframes only
as a craft reference. Not required for a passing submission; it makes a working app look good.

### Stays in this chat (no lane — handled here with you)
- **Orchestration + the contracts** — this chat holds the plan, coordinates the lanes, and defines
  the **contracts** (the data-function signatures A↔B agree on + the API response shapes B↔C agree
  on), handed into each lane's brief so the lanes don't collide.
- **Deploy & ops** — deploy the walking skeleton early, set Vercel env vars, npm-audit (F9), make
  the repo public (F7) — mostly your clicks with my guidance.
- **Housekeeping** — merge governance + this plan → `main` (F8), the stale Notion checkbox (F11),
  and emailing the instructor the GitHub + Vercel URLs at the end.
- **Any drift or quick one-off fixes** that pop up.

---

## 7. Pre-written assets to reuse (audit first → then place)

These real drafts already exist in the handover files on your Desktop
(`HANDOVER-2026-12-10-transition-pivot.md`, `HANDOVER-ontology-chat-2026-12-10.md`). They are
**seed material**, not finished work: each is audited against the real skills *and* our current
decisions before it lands. (The descriptions below are from an earlier read; the reusing lane
re-opens the actual file and audits the real text.)

| Pre-written asset | Lands in | Audit note |
|---|---|---|
| User Stories A / B / C (transition) | **Lane S** (starting draft) | Adapt for the mid-life changer; don't start blank |
| Metrics M1–M7 | **Lane D** (eval success criteria) | Audit → use as our measurable "good" |
| Draft ADR-0008 (ontology as model) — *two versions exist* | **Lane F**, end-stretch (D7) | Reconcile the two; we keep relational, so 0008 becomes "ontology as *documentation*", **not** superseding ADR-0007; written only if time |
| Draft ADR-0009 (data scope) | **Lane F** (+ Lane A loads it) | **Expand** per decision: records the curated richer attribute set we load (skill levels, abilities, work activities + DWA, knowledge, ETE, work context, work styles) |
| Draft ADR-0010 (Postgres + **MCP** + recursive SQL) | **Discard** | MCP is dead; the no-MCP decision gets its own ADR |
| Draft ADR-0011 (fit-scorer in Domain) | **Lane B** + **Lane F** | Audit → informs transition fit/match logic |

---

## 8. Sequence & dependencies

### Build order (by dependency, not calendar)
1. **Here first (sequential):** commit this plan + merge governance → `main` · deploy the walking
   skeleton (E1) · produce the **contracts** (data-function signatures + API response shapes).
2. **Parallel build:** Lanes S · A · D · F start at once (independent); B and C join as their
   inputs land.
3. **Integrate & verify:** wire A+B+C together; run Lane D (eval + browser verify); fix to green.
4. **Finish:** final redeploy + secrets · Lane F submission docs + your reflection · repo public ·
   email the instructor · then Lane G (visual) later.

### Dependency map (what's parallel, what waits)
- **First, here (sequential):** commit + merge to `main` · deploy the skeleton · produce the
  **contracts**.
- **Then, in parallel (independent of each other):** **Lane S** (stories & flow) · **Lane A**
  (data) · **Lane F** early tasks (audit drafts, submission template, settled-decision ADRs) ·
  **Lane D** (write the eval set).
- **Waits on the contracts + Lane A's signatures:** **Lane B** (can scaffold against the agreed
  signatures, integrates when A's functions land).
- **Waits on Lane S + the contracts:** **Lane C** (builds against mock data, integrates when B
  lands).
- **Waits on A + B + C integrated:** **Lane D's grading run** and the final deploy.
- **Waits on Lane C integrated:** **Lane G** (visual, later).

So Lanes **S, A, D, and F-early run at the same time**; **B and C join** as their inputs land; **D's
grading run and the visual come last**. The only hard "do-first" is the here-step (merge + deploy +
contracts).

### If time or credits run short — protect the grade in this order
stories (S) → data live incl. the expanded set (A) → contracts → recall + no-match (A + B) →
interface MUST (C) → deploy (E) → submission docs (F) → eval run (D) → transition feature (C, uses
the loaded data) → COULD parts → wage → ontology (last).

---

## 9. Traceability — nothing dropped

| Item | Lives in |
|---|---|
| D1 wage | Parked (§3.2 note / §5) |
| D2 Interest High-Point | Decided: yes → Lane A2 |
| D3 eval set | Lane D |
| D4 recall ranking | Lane A3 |
| D5 branches | Ground rules (§3.1) |
| D6 backlog home | This file |
| D7 ontology | Decided: document-only, last if time → Lane F |
| D8 key storage | Decided: Vercel env + ADR → here (deploy) / Lane F |
| D9 no-MCP | Lane F (ADR) |
| D10 discovery+transition | Settled (§3.1) |
| F1 related fn + intent | Lane A4 + Lane B1 |
| F2 load IH | Lane A2 |
| F3 ADR index | Lane F3 |
| F4 README | Lane F2 |
| F5 submission template | Lane F4 |
| F6 reflection | Lane F4 (you) |
| F7 repo public | Here (ops) |
| F8 merge governance | Here (housekeeping) |
| F9 npm advisories | Here (ops) |
| F10 doc drift | Lane F3 |
| F11 Notion checkbox | Here (housekeeping) |
| F12 Task Flows | Lane F4 |
| F13 Conversation Design doc | Lane F4 |
| F14 prompt caching | Lane B6 |
| F15 rate-limit | Lane B5 |
| F16 delta SQL | Lane A1 |

Audit additions: deploy-early (here), transition depth — expand, curated (§3.2 → Lane A2b,
ADR-0009), responsible-AI guardrails (B4 + §4), honest-limitation (B2 + §5), input-as-data (B5),
verify gate (D3), visual design (Lane G), submission checklist + email (here), the NFR section
(§4), and Lane S (stories & flow, committed to `docs/product/`).

---

## 10. Per-lane audit checklist (quick confirmation you can run)

- **Lane S:** each story reads as our user (the mid-life changer); every MUST part in §5 maps to a
  story; the flow is committed to `docs/product/`.
- **Lane A:** live row counts shown (not just "done"), including each new expanded table; "baker"
  returns chef/pastry chef; related occupations return real neighbors; a transition gap reflects a
  skill *level* difference.
- **Lane B:** each test message gets the right branch (answer / disambiguate / clarify / no-match /
  out-of-scope / limitation); "will I get the job?" declines gracefully; no fabricated facts; rate
  limit returns 429.
- **Lane C:** every MUST part from our stories exists; keyboard-navigable; chips have text labels;
  a two-turn follow-up works.
- **Lane D:** the eval list covers our real pains; the gate reflects a prompt change; the browser
  verify pass shows no console errors.
- **Lane F:** README is enough for a stranger; the ADR index lists every ADR; the submission
  template + your reflection are committed.

---

*Backlog home. Update this file as decisions resolve and lanes complete.*
