# ADR-0001 — Service layer: OpenRouter two-step prompt chain (Gemini 2.5 Flash Lite)

- **Status:** Accepted
- **Date:** 2026-12-02

## Context

The app is a Closed-RAG career-coaching chatbot over the O*NET dataset. A user asks a
free-text question; we must return a grounded, cited answer, and say "I don't have that"
rather than guess. The data layer (`lib/data/onet.ts`) already retrieves O*NET records
from Supabase. We needed to decide how the service layer turns a question into a grounded
answer, which AI gateway and model to use, and where the safety boundary sits.

Running the Week 7 **agent-or-plain-code test**: the step order is fixed
(interpret the question → retrieve data → write the answer), so per Anthropic's guidance a
fixed chain is a **coded workflow**, not an autonomous agent. The model is used only for
the two genuinely open-ended parts: understanding a messy question, and writing prose.

## Decision

1. **Two-step prompt chain** (`lib/domain/coach.ts`):
   - **Call 1 — intent extraction.** The model reads the question and returns JSON
     `{ intent, occupationQuery?, riasecType? }` (`temperature: 0`, JSON mode).
   - **Code — retrieval.** Our code picks and runs the matching `lib/data/onet.ts`
     function. The model never queries the database.
   - **Call 2 — grounded answer.** The model writes the answer using ONLY a DATA block we
     assembled from the retrieved records, cites the occupation(s), and refuses
     out-of-scope questions.
2. **Gateway: OpenRouter** (required by the assignment; also lets us swap models via an
   OpenAI-compatible API).
3. **Model: `google/gemini-2.5-flash-lite`** for both calls — cheap
   (~$0.10/M in, $0.40/M out as of 2026-12-02 ≈ ~$0.0006 per question), fast, reliable at
   JSON output and instruction-following. Chosen by trying it, not by benchmark ("you be
   the judge"); swapping models later is a one-line change.
4. **The AI gateway is treated as an outside data source.** Every model call goes through
   one data-source module, `lib/data/openrouter.ts`, alongside `lib/data/supabase.ts` —
   not scattered across the app. (This restates our layering so a later change doesn't move
   the call into the route.)
5. **Safety stays in code + prompt, never the model's discretion:** the key is server-side
   only; user input is validated and length-capped in the route; the question is passed to
   the model as *data*, not instructions (prompt-injection defense); the answer prompt
   contains only retrieved O*NET text; and there is **no wage/outlook data** (not in O*NET),
   so the bot says it doesn't cover pay.

## Consequences

- **Good:** answers are grounded and cite their source; routing and safety are deterministic
  and testable; cost is negligible; each step can be evaluated/debugged on its own.
- **Cost:** two model calls per question (vs one) — acceptable at this price; a cheaper
  single-call or a more flexible tool-calling design can be revisited later.
- **Follow-up:** evaluate answer quality with a small eval set before trusting it broadly
  (see `ai-evaluation`); consider a second, stronger model for Call 2 only if needed.

## Alternatives considered

- **Tool/function-calling (model as router).** More "agentic," but adds nondeterminism and
  needs a tool-calling-capable model — overkill for the MVP.
- **Single call with keyword pre-retrieval.** Cheapest, but can't reliably map a described
  interest ("likes working outdoors") to an O*NET RIASEC type without the model.
