# ADR-0004 — Conversation memory (multi-turn, stateless)

- **Status:** Accepted
- **Date:** 2026-12-02
- **Supersedes:** the single-turn stance of the earlier MVP (see ADR-0001). Builds on
  ADR-0001 (two-step chain) and ADR-0003 (grounded routing).

## Context

The app was **single-turn**: every question was answered on its own with no memory of prior
turns. In testing this felt like a scripted support bot — follow-ups failed. For example,
after "my interest is pastry making", asking "what about becoming a pastry chef?" was a cold
start with no idea what "pastry chef" referred to. We wanted it to follow a conversation
**without** weakening the Closed-RAG grounding we had just hardened in ADR-0003.

## Decision

1. **Multi-turn via stateless, client-passed history.** The browser already holds the
   transcript, so it sends the **recent turns** (last ~6 messages) with each request. The
   server keeps **no session state** — the simplest design and a good fit for Vercel's
   serverless functions (no chat database, no session store).
2. **History threads into both model calls** (`lib/domain/coach.ts`):
   - **Intent extraction** gets the history so it can resolve references ("it", "that one",
     "what about X", "tell me more") into a concrete query.
   - **Answer writing** gets the history for continuity, so replies acknowledge the thread.
3. **Grounding is preserved (the key constraint).** History is **context only**. The answer
   prompt states that facts must come **only from the current DATA block**, and citations
   still come from the **current** retrieval. Verified live: after discussing Bakers, "and
   the pay?" still declined (no fabrication), and "what skills do they need?" resolved "they"
   to the grounded occupation — context flowed, facts did not leak in.
4. **Security (untrusted input).** The history comes from the client, so
   `app/api/chat/route.ts` validates it: each turn must be a `user`/`assistant` role with
   string content; we trim and cap each item (2000 chars) and keep only the most recent few
   (8). The "treat messages as data, not instructions" guard now covers the whole thread.

## Consequences

- **Good:** follow-ups and pronouns resolve; the bot references earlier turns; it reads as a
  conversation instead of a lookup — all while staying grounded and citing real O*NET data.
- **Cost:** each turn's two model calls now carry a bounded slice of history (more tokens).
  Capped by turn count and per-item length to keep it cheap and predictable.
- **Limits:** memory is **per-browser-session** only — it lives in the page's state, so a
  refresh or a new device starts fresh. There is no long-term or cross-device memory, and no
  server-side history. That's intentional for the MVP (no user accounts, no chat storage).

## Alternatives considered

- **Server-side session store.** Durable across refresh, but needs a datastore and session
  handling — unnecessary complexity for this MVP.
- **History to the router only** (not the answer writer). Follow-ups would resolve, but
  answers would stay single-turn in tone — less conversational. Rejected in favor of the
  fuller experience, since the grounding guard already keeps the answer honest.
- **Summarize the history** instead of sending raw turns. Overkill at this scale; the capped
  recent-turns window is small enough to send as-is.
