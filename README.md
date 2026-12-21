# Career Coaching Chatbot

An AI career-coaching chatbot over the U.S. Department of Labor **O\*NET** dataset. It helps a
career changer in two ways — **discover** careers that fit ("what careers suit someone who likes
working outdoors?") and plan a **transition** ("I'm a teacher moving toward UX — what transfers and
what's the gap?") — with every answer grounded **only** in O\*NET and citing the occupation it came
from. If the data doesn't cover something, the bot says so instead of guessing.

> **Live demo:** <https://ai-development-residency-week-7-car.vercel.app/>
> **Built for:** AI Development Residency — Week 7 (AI agent–based app experiences).

---

## What it does

- **Explains an occupation** — tasks, top skills and knowledge (by O\*NET Importance), abilities,
  work activities, work context, and typical education/experience. _e.g._ "What skills do I need to
  become a nurse?"
- **Matches careers to interests** — maps a described interest to its RIASEC type (and the
  occupation's dominant **interest high-point**) and returns fitting occupations. _e.g._ "What
  careers fit someone who likes working outdoors?"
- **Plans a transition** — between a current role and a target, it shows **what transfers** (shared
  skills, abilities, and work activities), **the gap** (what the target needs at a higher level,
  level-aware), and **typical preparation** (education/training/experience) — all grounded and cited.
- **Finds the right occupation from everyday words** — a real-world title like "data analyst" or an
  acronym like "UX" still reaches the right O\*NET roles, via multi-word keyword search and an
  alternate-title crosswalk.
- **Suggests related careers** — "careers like this one" from O\*NET's own related-occupations data.
- **Coaches instead of dead-ending** — a near-miss offers the closest *real* roles, a vague message
  gets one clarifying question, an off-topic one gets a warm redirect, and an in-scope-but-absent
  topic gets an honest "I don't have that" — never an invented career.
- **Stays honest** — every factual answer cites its occupation(s) and discloses it's an AI working
  from O\*NET. **Pay and job outlook are intentionally not covered** — they aren't in O\*NET (that's
  BLS data) — and the bot says so.

## How it works (Closed-RAG)

The app is **Closed-RAG**: our code retrieves records from the database and assembles a grounded
text block; **the model never touches the database.** That boundary is what keeps answers grounded
and citable. It's a **coded workflow, not an autonomous agent** — no MCP, no model-driven tool
selection (see ADR-0008).

Each question runs a fixed **two-step chain**:

1. **Interpret** — the model reads the question (plus recent conversation) and returns structured
   intent (JSON).
2. **Retrieve + score** — our code runs the matching O\*NET query in `lib/data/`, and for transition
   questions a deterministic **fit-scorer** (`lib/domain/`) computes transfer and gap from the
   retrieved records (ADR-0012).
3. **Answer** — the model writes the reply using **only** the retrieved O\*NET text, and cites the
   occupation(s).

The grounding rule that lets it converse safely: the model may **ask** questions freely, but may
**assert** only facts that were retrieved (the ask-vs-assert boundary, ADR-0013). It keeps **recent
conversation context** (multi-turn) so follow-ups work (ADR-0004).

**Layered, keys server-side:**

| Layer | Where | Role |
|-------|-------|------|
| Presentation | `app/page.tsx`, `app/Chat.tsx` | the chat UI |
| Service | `app/api/chat/route.ts` | validates + rate-limits input, calls the domain layer |
| Domain | `lib/domain/` (`coach.ts`, `fit-scorer.ts`, `contract.ts`) | the pipeline, coaching rules, fit logic |
| Data source | `lib/data/` (`onet.ts`, `openrouter.ts`, `supabase.ts`, `keywords.ts`) | O\*NET retrieval + the model call (treated as an outside data source) |

The OpenRouter and Supabase keys are read **server-side only** and never reach the browser
(ADR-0011). See [`docs/adr/`](docs/adr/) for all the decisions (ADR-0001–0013) and
[`docs/build-plan.md`](docs/build-plan.md) for the plan.

## Tech stack

| Layer | Choice |
|-------|--------|
| Framework | Next.js 15 (App Router) · React 19 · TypeScript |
| Data | Supabase (Postgres + Row-Level Security) |
| Model gateway | OpenRouter → `google/gemini-2.5-flash-lite` |
| Source data | O\*NET 31.0 (curated subset, shipped in `data/`) |

## Project structure

```
app/
  page.tsx            # landing page
  Chat.tsx            # client chat UI (markdown answers, example chips, cited sources)
  api/chat/route.ts   # service layer: validates + rate-limits input, calls the domain layer
lib/
  domain/coach.ts     # the two-step chain (interpret → retrieve → grounded answer)
  domain/fit-scorer.ts# deterministic transfer/gap scorer for transitions (ADR-0012)
  domain/contract.ts  # the typed /api/chat response contract
  data/onet.ts        # O*NET retrieval (occupations, profiles, interest + transition data)
  data/keywords.ts    # query tokenization + acronym expansion (recall)
  data/openrouter.ts  # the model call (treated as an outside data source)
  data/supabase.ts    # server-only Supabase client
db/schema.sql         # the 17 curated tables + RLS
scripts/load.mjs      # loads the curated O*NET data from data/ into Supabase
data/                 # the curated O*NET source files + the job-titles crosswalk
evals/                # the eval set, graders, LLM judge, and baseline run
docs/adr/             # architecture decision records (0001–0013)
docs/product/         # problem, audience, PRD, user stories, flow, tech plan
docs/conversation-design.md  # conversation design & task flows
```

## Getting started

### Prerequisites

- **Node.js 20+** (22+ recommended — `@supabase/supabase-js` prefers it; the loader shims the
  one Node 20 gap).
- A **Supabase** project (free tier is fine).
- An **OpenRouter** API key (<https://openrouter.ai>).

### 1. Install

```bash
npm install
```

### 2. Configure environment

Copy the template and fill in your own values:

```bash
cp .env.local.example .env.local
```

`.env.local` (git-ignored — **never commit it**; all three are **server-side only**, never
exposed to the browser):

| Variable | What it is |
|----------|-----------|
| `SUPABASE_URL` | Your project URL (Supabase → Settings → API) |
| `SUPABASE_SERVICE_ROLE_KEY` | The **secret** service-role key (server-only) |
| `OPENROUTER_API_KEY` | Your OpenRouter key (`sk-or-…`) |

### 3. Create the database tables

In the **Supabase SQL Editor**, paste the contents of [`db/schema.sql`](db/schema.sql) and run it.
⚠️ Choose **"Run without RLS"** — the script enables RLS itself, and "Run and enable RLS" mangles
self-RLS scripts.

### 4. Load the data

The curated O\*NET data ships in `data/`, so no download is needed:

```bash
npm run load
```

This clears and reloads the 17 tables (idempotent, safe to re-run) and prints a row count per table.

### 5. Run it

```bash
npm run dev
```

Open <http://localhost:3000>.

## Scripts

| Command | Does |
|---------|------|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run load` | Load the curated O\*NET data into Supabase |

## Evaluation

The bot's behavior is graded against a fixed eval set in [`evals/`](evals/) — groundedness,
recall, routing, guardrails, and transition transfer/gap — with code graders and an LLM judge, run
as a regression gate on prompt/model changes. See [`evals/success-criteria.md`](evals/success-criteria.md)
and the latest run under [`evals/results/`](evals/results/).

## Deployment (Vercel)

1. Import the repo as a new Vercel project.
2. Add the same three environment variables (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
   `OPENROUTER_API_KEY`) for the Production environment.
3. Deploy. (If a build error mentions WebSocket, set the project's Node.js version to **22.x**.)

The database is loaded once from your machine (`npm run load`); Vercel only serves the app.

## Data source & license

This project incorporates information from **O\*NET 31.0** by the U.S. Department of Labor,
Employment and Training Administration (USDOL/ETA), used under the
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license. **O\*NET®** is a trademark of
USDOL/ETA. Wage and employment-outlook data are **not** part of O\*NET and are intentionally out
of scope here.

## Scope & limitations

- **No pay / outlook** — not in O\*NET (it's BLS); the bot says so.
- **Transition is pairwise** — it compares a source and a target occupation (1-hop); it doesn't
  plan multi-step "stepping-stone" career paths (ADR-0008).
- **Fit is a plausibility signal** — the transfer/gap scorer ranks *option-fit* from shared O\*NET
  attributes; it never rates the person and never predicts whether you'll get a job (ADR-0012).
- **Rate limiting is per-instance** — the request cap is held in memory per server instance, so it's
  best-effort across a scaled deployment (noted honestly in `app/api/chat/route.ts`).
- **No Work Values** — O\*NET 31.0 ships none, so that dimension isn't available.
