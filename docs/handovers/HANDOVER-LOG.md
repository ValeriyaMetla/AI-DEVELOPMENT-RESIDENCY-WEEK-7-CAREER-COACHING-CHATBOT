# Handover Log — Week 7 Career Coaching Chatbot

> Running handover for this repo. Newest entry on top. Keep entries to did / in progress / next
> plus any context the next session needs. This is a **standalone** Week 7 residency homework —
> **not** the Studio product repo.

---

## For a chat picking this up (read first)

**What this is:** an AI career-coaching **chatbot** over the U.S. Dept. of Labor **O\*NET** dataset,
built as a **Closed-RAG** app (answers come *only* from O\*NET; it cites the occupation; it says
"I don't have that" rather than guess). Hosted on **Vercel + Supabase**; the model is called via
**OpenRouter** from a **server-side** service layer (API key never in the browser).

**How to work here:** Val directs one step at a time and wants to stay in the loop. **Orient, then
wait** — read this log + the repo, give a short plain-language orientation, then **ask what's next;
build nothing unattended.** Always present choices as options with a recommendation. Val commits +
pushes herself in **GitHub Desktop** (don't commit from the CLI); when work is ready, give her the
**file list + a copy-ready commit message** together.

**Locked decisions:**
- **User:** career-switcher.
- **Data scope (Option A, lean MVP):** only the O\*NET files a switcher needs. **Salary/outlook
  excluded** — it's not in O\*NET (it's BLS), so the bot says it doesn't cover pay (this also
  demonstrates the "say what I don't know" requirement).
- **Architecture (Option 1):** SQL-relational in Supabase, curated at load time (Importance-scale
  skills/knowledge, Core tasks, OI/RIASEC interests). **No knowledge graph** for the MVP.
- **The model only ever reads text in the prompt** — our code retrieves from Supabase and assembles
  grounded text; the model never touches the DB. That's what keeps the RAG "closed."

**How to run:**
- `npm install` — install deps.
- `npm run load` — one-time: curate + load the O\*NET CSVs into Supabase (reads `.env.local`).
- `npm run dev` — dev server at http://localhost:3000.
- `npm run build` — production build (verified green).

**Credentials — `.env.local` (gitignored, never commit):**
- `SUPABASE_URL` — project URL (Supabase → Settings → API). The loader tolerates a trailing `/rest/v1`.
- `SUPABASE_SERVICE_ROLE_KEY` — the **secret** (`sb_secret_…`) key, server-side only.
- `OPENROUTER_API_KEY` — **set**: created on OpenRouter, saved to `.env.local`, verified present.
  Server-side only (never in the browser).
- `.env.local.example` is the committed template.

**Gotchas already hit + fixed:**
- **Node 20 + supabase-js:** supabase-js wants a global `WebSocket` (Node 22+). `scripts/load.mjs`
  shims it from the `ws` package. (Cleaner long-term: bump local Node to 22 — optional.)
- **Supabase URL:** the loader strips a trailing `/rest/v1` so a dashboard copy still works.
- **"permission denied for table":** the project was created with "auto-grant API access to new
  tables" **off**, so even the server role had no grant. Fixed with
  `grant all privileges on all tables in schema public to service_role;` (in `db/schema.sql`).
- **Supabase free tier = 2 active projects (account-wide).** Val **paused** the Studio
  `studio-pentest` project to free a slot for `week7-career-chatbot`. Unpause it later.
- **npm advisories:** 3 (2 moderate, 1 high) in transitive deps — review before deploy, don't
  `--force` fix blindly.

**Data facts (O\*NET 31.0, loaded + verified):** occupations 1,016 · tasks (Core) 14,071 ·
skills (IM) 9,100 · knowledge (IM) 30,030 · interests (OI/RIASEC) 5,538 · job_zones 923 ·
job_zone_reference 4 (zones 2–5; zone 2 is labeled "Job Zone 1-2" — only zones 2–5 are ever
assigned, so the FK is safe) · job_titles (alternate/reported, ADR-0002) 54,269.
Wages are intentionally absent.

---

## 2026-12-02 (cont. 5) — [Claude Code · Week 7 homework · this repo]

**Added conversation memory — multi-turn, stateless (ADR-0004). Walking skeleton now feels conversational.**

**Did:**
- **Conversation memory.** Was single-turn (cold start every message). Now the browser sends
  the recent turns (last ~6) with each request; threaded into BOTH model calls so follow-ups
  resolve. Changes: `app/Chat.tsx` (send history), `app/api/chat/route.ts` (validate + bound
  the untrusted history — role/string checks, cap 2000 chars × 8 turns), `lib/domain/coach.ts`
  (new `HistoryTurn` type; history passed to `extractIntent` + `writeAnswer`). Server stays
  stateless (no DB/session). ADR-0004.
- **Grounding preserved (verified live):** history is context only; facts still come from the
  current DATA block, citations from the current retrieval. Multi-turn tests: "pastry making"
  → "what about a pastry chef?" resolved + referenced the prior turn; "what does a baker do"
  → "what skills do **they** need?" resolved the pronoun; → "and the pay?" still declined
  (no fabrication). Build green.

**In progress:** uncommitted on `feat/alt-title-recall` (Chat.tsx, route.ts, coach.ts,
ADR-0004, ADR index, this log). Val commits/pushes/opens the PR in GitHub Desktop.

**Next:** commit + PR → hand-written "What I Did / What I Learned". Memory is **per-browser
session** only (a refresh clears it) — intentional for the MVP (no accounts/chat storage).
Possible future work: server-side/cross-device memory; sharper keyword ranking (e.g. "3D").

---

## 2026-12-02 (cont. 4) — [Claude Code · Week 7 homework · this repo]

**Fixed a grounding leak + lossy interest matching (ADR-0003). README added.**

**Did:**
- **README** written (was a stub): setup/run/architecture/deploy/license, live Vercel URL
  (`ai-development-residency-week-7-car.vercel.app`) added; the URL is also in the Notion
  submission doc's Links.
- **ADR-0003 — grounded routing + deterministic no-data replies.** User testing found the bot
  **inventing careers**: on the out-of-scope path the model named occupations from its own
  training knowledge (e.g. "Multimedia Artists and Animators", O*NET's old name for Special
  Effects Artists and Animators) — then couldn't find them next turn. Also, described interests
  ("pastry making") were funneled through the 6 RIASEC buckets and lost the words (→ design jobs).
  Fix, all in `lib/domain/coach.ts`: (1) router extracts a `topicQuery` and sends topic-bearing
  advice/pay questions to a grounded lookup; `out_of_scope` only for topicless messages;
  (2) interest path is keyword-first (`findOccupations` → Bakers/Chefs for "pastry"), RIASEC as
  fallback; (3) **no-data / out-of-scope replies are deterministic (no model call)** so the model
  can't name an occupation it didn't retrieve.
- Verified live: "3D career" → real occupations (no fabrication); "pastry making" → Bakers +
  Chefs; "multimedia artists…" → clean no-match; "what should I do with my life" → safe reply;
  "pay for software engineer" → grounded + declines pay; nurse control unchanged. Build green.

**In progress:** uncommitted on `feat/alt-title-recall` (README.md, coach.ts, ADR-0003, ADR index,
this log). Val commits/pushes/opens the PR in GitHub Desktop.

**Next:** commit + PR → hand-written "What I Did / What I Learned" → optional next improvement:
**conversation memory** (multi-turn) is the remaining lever for the "feels conversational" goal
(would be its own ADR, reverses the single-turn decision). Minor known refinements (not blockers):
"3D" leads with Fine Artists rather than Special Effects Artists; a broad keyword like "baking"
pulls in a few machine-operator roles; interest path cites all matches (incl. an occasional noisy
one) even when the answer only uses the clean ones.

---

## 2026-12-02 (cont. 3) — [Claude Code · Week 7 homework · this repo]

**Deployed to Vercel (live). Then fixed retrieval recall with an alternate-title crosswalk (ADR-0002).**

**Did:**
- **Deployed to Vercel (production)** — env set (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
  `OPENROUTER_API_KEY`); live + verified (nurse → grounded & cited; pay → refused). The
  `.vercel.app` URL is submittable (no custom domain needed). Live URL still to add to the
  submission doc.
- **Recall fix (ADR-0002).** Live testing showed real-world titles with no matching
  occupation title (e.g. "data analyst") returned "no match" though O*NET covers the work.
  Added O*NET's **"Job Titles"** crosswalk (54,269) as new table **`occupation_job_titles`
  (`code`, `job_title`, `source_count`)** — table #8 in `db/schema.sql`, RLS + `service_role`
  grant, loaded from the original tab-delimited file (`data/job_titles.txt`). `findOccupations`
  is now **three-tier** (title → description → alternate titles); each tier only fills if
  earlier ones leave room, so direct matches (nurse) are unchanged. Alt-title ranking:
  exact > starts-with > contains, ties broken by O*NET source count (more canonical) then code.
- Verified live: "data analyst" → **Statisticians (15-2041.00)** + related (BI Analysts,
  Data Scientists…); nurse + pay controls unchanged; production build green.
- Supabase migrations run: created `occupation_job_titles`, added `source_count`;
  `npm run load` repopulated all tables (job titles = 54,269 rows).

**In progress:** changes are **uncommitted** — Val commits/pushes/opens the PR in GitHub
Desktop. Suggested branch: `feat/alt-title-recall`.

**Next:** commit + PR → add the live Vercel URL to the submission doc → write the full
**README** (still a 59-byte stub) → hand-written "What I Did / What I Learned" → remaining
ADRs (SQL-not-KG; curated load). Reminder: make the repo public / add the instructor before
submitting.

---

## 2026-12-02 (cont. 2) — [Claude Code · Week 7 homework · this repo]

**Chat UI built + verified live. Walking skeleton complete end-to-end. Vercel deploy is next.**

**Did:**
- Built the chat UI on branch `feat/chat-ui` (off `feat/service-layer`): `app/page.tsx` (header) +
  `app/Chat.tsx` (client chat: transcript, example-question chips, "Thinking…" loader, error state,
  cited-occupation line) + chat styles in `app/globals.css`. Added `react-markdown` (answers render
  lists/bold; no raw HTML → no XSS).
- Accessible: semantic form + labels, Enter-to-send (Shift+Enter = newline), `aria-live` log,
  visible focus, AA contrast, reduced-motion respected.
- Build green; verified live in-browser — asked "nurse skills" → rendered the grounded answer +
  "Based on O*NET: Registered Nurses (29-1141.00)".

**In progress:** three stacked PRs — retrieval → service → chat-ui. Merge in that order so each is
clean against `main`.

**Next:** deploy to Vercel (set env: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`OPENROUTER_API_KEY`) → README (setup + run) → hand-written "What I Did / What I Learned" →
remaining two ADRs (SQL-not-KG; curated load). Reminder: make the repo public or add the instructor
before submitting.

---

## 2026-12-02 (cont.) — [Claude Code · Week 7 homework · this repo]

**Service layer built (two-step chain, Gemini 2.5 Flash Lite) + ADR-0001. Chat UI is next.**

**Did:**
- Chose the model: **`google/gemini-2.5-flash-lite`** via OpenRouter (~$0.0006/question; "you be
  the judge" — swap is one line). Recorded in **ADR-0001** (new `docs/adr/` + README).
- Built the service layer on branch `feat/service-layer` (off the retrieval branch):
  `lib/data/openrouter.ts` (model call treated as an outside data source, key server-side),
  `lib/domain/coach.ts` (two-step chain: extract intent → retrieve → grounded, cited answer),
  `app/api/chat/route.ts` (POST; input validated + length-capped; fails safe).
- Build green; tested live end-to-end: "nurse skills" → cites Registered Nurses + skills/education;
  "likes outdoors" → Realistic matches (Landscaping, Tree Trimmers); "software engineer pay" →
  correctly refuses (no wage data). Closed-RAG + "say I don't know" both working.

**In progress:** two stacked PRs — **retrieval** (`feat/data-retrieval-layer`) then **service**
(`feat/service-layer`, branched off it). **Merge retrieval → main first**, so the service PR shows
only service changes.

**Next:** chat UI (`app/page.tsx` calls `/api/chat`; show the answer + cited occupation(s) + a
loading state) → Vercel deploy → README + hand-written reflections → the remaining two ADRs
(SQL-not-KG; curated load).

**Known refinement (not a blocker):** O*NET's RIASEC "Realistic" is broader than "outdoors", so an
interest match can include non-outdoor jobs; the model filters sensibly, but we could tighten later.

---

## 2026-12-02 — [Claude Code · Week 7 homework · this repo]

**OpenRouter key set up; Notion submission + homework progress updated. Retrieval layer is next.**

**Did:**
- Created the OpenRouter account (Google sign-in) and saved the API key to `.env.local` as
  `OPENROUTER_API_KEY` (verified present; server-side only). Added the var to `.env.local.example`.
  Step 2 (service layer) is now unblocked — no missing keys.
- Checked the build against the instructor's Week 7 brief. **Reconfirmed the wage/outlook call:**
  the brief's requirement #6 lists wage/outlook, but O\*NET has no wage data (that's BLS), so we
  **keep O\*NET-only and document it** — the bot says it doesn't cover pay ("say what I don't know").
  A future add via BLS / CareerOneStop is possible but out of scope for the MVP.
- Updated the Notion homework copy (added a Progress checklist) and the submission doc
  (GitHub link in; Vercel pending; Documents → homework-brief link). Reflections left blank
  (brief says write "What I Did / What I Learned" by hand — no AI).

**In progress:** **data retrieval layer built** on branch `feat/data-retrieval-layer`
(`lib/data/supabase.ts` server-only client + `lib/data/onet.ts`: `findOccupations` [Option A
ILIKE, title-first], `getOccupationProfile`, `matchByInterest`; added `server-only` dep).
Build green; smoke-tested live (nurse → Registered Nurses; profile → skills/tasks/Job Zone 4;
Realistic → outdoor/hands-on careers). **Pending Val's PR.**

**Next (the walking skeleton continues):** service layer (`app/api/chat/route.ts`, OpenRouter,
key server-side) → chat UI → grounding/citation → Vercel deploy → README + hand-written
reflections → two ADRs (SQL-not-KG; curated load).

**Reminders:** repo is **private** — make it public or add the instructor before submitting.
Unpause the Studio `studio-pentest` Supabase project when convenient.

---

## 2026-12-01 — [Claude Code · Week 7 homework · this repo]

**Data foundation + app scaffold done; retrieval/model/UI next.**

**Did:**
- Created the repo (private, Node `.gitignore` + MIT) and oriented on the homework (plan-walked the
  9-step method; locked the decisions above).
- Downloaded O\*NET 31.0, kept the 7 files we use in `data/` (`Add O*NET … dataset files`).
- Created the Supabase project `week7-career-chatbot` (paused `studio-pentest` for a free slot);
  ran `db/schema.sql` (7 curated tables, server-only RLS + `service_role` grant).
- Wrote `scripts/load.mjs` (curates + loads CSVs → Supabase; idempotent, FK-safe); ran it — all row
  counts verified, server-side read-back confirms the chatbot's query patterns work
  (e.g. Registered Nurses → top skills; "Realistic" interest → outdoorsy careers; job-zone → schooling).
- Scaffolded the Next.js app (App Router + TypeScript), merged into the existing `package.json` so the
  loader stays. Builds green; runs at `localhost:3000` (placeholder landing page).

**In progress:** none — working tree clean, all pushed (`c12db5f Scaffold Next.js app`).

**Next (the "walking skeleton" — one question → retrieve → answer, end to end):**
1. **Data/retrieval layer** — `lib/data/`: Supabase client + O\*NET retrieval functions (find
   occupation; top skills/tasks/knowledge; RIASEC interest match; job-zone → schooling). **No new keys.**
2. **Service layer** — `app/api/chat/route.ts`: retrieve → build grounded prompt → call OpenRouter
   (key server-side). **Needs `OPENROUTER_API_KEY`** (Val sets up OpenRouter first).
3. **Chat UI** — `app/`: the chat screen (polish + "which occupation(s) referenced" display).
4. **Grounding rules** — cite the occupation(s); graceful "no good match / out of scope"; disclosure.
5. **Deploy** to Vercel; **README** + hand-written "What I Did / What I Learned".
6. **Two ADRs** — SQL-relational (not knowledge graph); curated load. (Documentation, any time.)

**Repo:** `github.com/ValeriyaMetla/AI-DEVELOPMENT-RESIDENCY-WEEK-7-CAREER-COACHING-CHATBOT` (private).
Note: commit `00bfed6` is mislabeled ("docs(adr)…") but actually holds the data CSVs — left as-is.
