# ADR-0011 — API keys live in Vercel environment variables, not Supabase secrets

- **Status:** Accepted
- **Date:** 2026-12-14
- **Stage:** 4 — technical-planning (settles decision **D8**)
- **Builds on:** ADR-0001 (the model call lives in the data layer / Next.js API route)

## Context

The Week 7 lecture (Step 5) names **Supabase secrets** as where the AI gateway API key is
stored. Our architecture doesn't match the shape that advice assumes: our model call runs
in the **Next.js API route** (the Vercel app server), not in a Supabase Edge Function or a
Postgres function. So the running code that needs the key is the Vercel server — and
Supabase's secrets store is designed to be read by Supabase Edge Functions, not by an
external app server.

The **actual security requirement** (NFR "Key safety", security requirement #8) is narrow
and clear: the key must stay **server-side and never reach the browser bundle.** Both
Vercel env vars and Supabase secrets satisfy that; the choice between them is about where
the code that uses the key runs, not about security strength.

## Decision

1. Store the **OpenRouter API key** and the **Supabase service-role key** in **Vercel
   environment variables** (Production + Preview; `.env.local` for local dev), read
   **server-side only** in the API route / data layer. **Never** prefixed `NEXT_PUBLIC_`
   (that prefix would inline the value into the browser bundle).
2. This is a **deliberate, functionally-equivalent divergence** from the lecture's
   "Supabase secrets": the key lives where the code that reads it runs. Using Supabase
   Vault would mean fetching the secret *out of* the database just to use it in the Vercel
   route — a round-trip for no security gain.
3. The security requirement is **met and testable**: build the app, search the client
   bundle for the key → **absent**; confirm no `NEXT_PUBLIC_` prefix on any secret.
4. **Reversible.** Moving to Supabase Vault later (to conform literally) is a minutes-long
   change; this ADR records why we didn't, so it's an auditable choice, not a silent one.

## Alternatives considered

- **Supabase secrets / Vault** (the lecture's literal instruction). Rejected as the default
  *here*: it fits an app whose model call runs inside Supabase Edge Functions; ours runs in
  the Vercel API route, so Vault adds a DB round-trip to fetch the secret for no security
  benefit. Kept as the documented fallback.
- **Commit the key, or expose it via `NEXT_PUBLIC_`.** Rejected outright: puts the secret
  in the repo or the browser — the exact failure the requirement forbids.

## Consequences

- **Positive:** the key lives where the code that uses it runs; no DB round-trip; the same
  browser-safety guarantee as the slide's approach; one obvious place to rotate it.
- **Negative:** a conscious divergence from the lecture's named tool, so it needs this
  record to avoid looking like an oversight; secrets live in two operational places (Vercel
  env for prod, `.env.local` for dev) — standard, but must stay in sync and out of git.
- **Neutral:** reversible to Supabase Vault in minutes if we later choose literal
  conformance.

## Links

- Settles **D8** — `docs/build-plan.md` §3.2, §9. NFR "Key safety" — build-plan §4.
- Builds on ADR-0001 (model call in the data layer). Security basis: `secure-coding`
  (secrets & configuration).
- Code: `lib/data/openrouter.ts` (OpenRouter key), `lib/data/supabase.ts` (service-role
  key). Env vars listed in `README.md` (Deployment).
- Lecture: Step 5 (Supabase secrets slide) + Part C "where we differ" (Vercel env, no
  `NEXT_PUBLIC_`).
