# Career Coaching Chatbot

An AI career-coaching chatbot over the U.S. Department of Labor **O\*NET** dataset. Ask about
a career — what it involves, the skills and knowledge it takes, the education level, or which
careers fit your interests — and get an answer grounded **only** in O\*NET, with the occupation
it came from cited. If the data doesn't cover something, the bot says so instead of guessing.

> **Live demo:** <https://ai-development-residency-week-7-car.vercel.app/>
> **Built for:** AI Development Residency — Week 7 (AI agent–based app experiences).

---

## What it does

- **Explains an occupation** — tasks, top skills and knowledge (by O\*NET Importance), and the
  typical education/experience (O\*NET Job Zone). _e.g._ "What skills do I need to become a nurse?"
- **Matches careers to interests** — maps a described interest to a RIASEC type and returns
  fitting occupations. _e.g._ "What careers fit someone who likes working outdoors?"
- **Finds the right occupation from everyday words** — a real-world title like "data analyst"
  (which is no occupation's official O\*NET title) still reaches Data Scientists / Business
  Intelligence Analysts / Statisticians, via an alternate-title crosswalk (see ADR-0002).
- **Stays honest** — every answer cites its occupation(s); out-of-scope questions get a clear
  "I don't have that." **Pay and job outlook are intentionally not covered** — they aren't in
  O\*NET (that's BLS data) — and the bot says so.

## How it works (Closed-RAG)

The app is **Closed-RAG**: our code retrieves records from the database and assembles a grounded
text block; **the model never touches the database.** That boundary is what keeps answers
grounded and citable.

Each question runs a fixed **two-step chain** (a coded workflow, not an autonomous agent):

1. **Interpret** — the model reads the question and returns structured intent (JSON).
2. **Retrieve** — our code runs the matching O\*NET query in `lib/data/`.
3. **Answer** — the model writes the reply using **only** the retrieved O\*NET text, and cites
   the occupation(s).

See [`docs/adr/`](docs/adr/) for the decisions: **ADR-0001** (service layer, OpenRouter two-step
chain, model choice) and **ADR-0002** (the alternate-title retrieval crosswalk).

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
  page.tsx            # landing page (server component)
  Chat.tsx            # client chat UI (markdown answers, example chips)
  api/chat/route.ts   # POST endpoint: validates input, calls the domain layer
lib/
  domain/coach.ts     # the two-step chain (interpret → retrieve → grounded answer)
  data/onet.ts        # O*NET retrieval (occupations, profiles, interest + title matching)
  data/openrouter.ts  # the model call (treated as an outside data source)
  data/supabase.ts    # server-only Supabase client
db/schema.sql         # the 8 curated tables + RLS
scripts/load.mjs      # loads the curated O*NET data from data/ into Supabase
data/                 # the curated O*NET CSVs + the job-titles crosswalk
docs/adr/             # architecture decision records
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

This clears and reloads the tables (idempotent, safe to re-run) and prints a row count per table.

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
- **Substring matching** — title search is literal (not fuzzy/semantic), so a typo or very loose
  phrasing can still miss. Possible future work: trigram or embedding search (see ADR-0002).
- **Single-turn** — each question is answered on its own; there's no conversation memory yet.
