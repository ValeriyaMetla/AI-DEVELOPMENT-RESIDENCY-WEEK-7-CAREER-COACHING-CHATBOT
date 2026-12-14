# ADR-0008 — No MCP server; retrieval stays a code-orchestrated workflow

- **Status:** Accepted
- **Date:** 2026-12-14
- **Stage:** 4 — technical-planning (settles decision **D9**)
- **Builds on:** ADR-0001 (service layer, two-step prompt chain)

## Context

Week 7 is about *agent* experiences, and the reference app we studied served its
retrieval "via MCP." An uncommitted draft (the pivot handover's draft ADR-0010)
proposed adding a read-only **MCP server** exposing retrieval tools
(`find_roles`, `get_occupation_profile`, `get_requirements`, `find_transition_path`),
with model-driven tool-calling deferred behind an eval. The instructor's guidance was
that MCP is **not needed** here. So the question this ADR settles: does our app need an
MCP server or model-driven tool-calling at all?

Run the lecture's **agent-or-plain-code test** (Step 2) on our pipeline. Each question
runs a fixed sequence: the model extracts **intent**, then **our code** retrieves the
matching O\*NET records, then the model **narrates only the retrieved text**. That is "a
known, fixed sequence of steps (a workflow)" — the lecture's ❌ "don't build an agent"
case — and Anthropic classes prompt chaining as a **workflow**, not an agent. The
retrieval query for each intent is predeterminable in code; the model never chooses
*which* tool to call or *what* to fetch. MCP's purpose is to standardise exposing tools
to a model (or to *other* AI apps) so they can be selected and called — a capability our
fixed pipeline does not use.

## Decision

1. **No MCP server.** Retrieval stays code-orchestrated inside the Domain and Data
   layers (the two-step chain of ADR-0001). The model extracts intent and writes prose;
   **our code decides what to retrieve.**
2. **The app is a coded workflow, not a tool-calling agent** — the lecture's "Pretend
   Agent." Per the Step 2 test, the sequence per intent is fixed, so the model must not
   pick the next step or select tools.
3. **Grounding and safety stay in code + prompt** (closed-RAG preserved): retrieval is
   server-side and read-only, free-text input is treated as **data, not instructions**,
   the no-data / out-of-scope / guardrail replies are deterministic, and the answer is
   written **only** from the assembled retrieved text. The model decides the *wording*;
   code decides what is *retrieved* and what is *sent*.
4. **The model call stays in the data-source layer** (`lib/data/openrouter.ts`), treated
   as an outside data source like the database — not moved into the Service Layer. (Noted
   so a future change doesn't "fix" it to the lecture's Service-Layer slide.)
5. **Reversible "not now."** If an eval ever shows the coded pipeline cannot handle real
   compound questions, model-driven tool-calling (via MCP or native tools) can be added
   later as a one-layer change behind the same read-only retrieval functions. We record
   the "no" so it is a *considered* decision, not an omission.

## Alternatives considered

- **Add an MCP server now** (reference app / draft ADR-0010). Rejected: MCP standardises
  exposing tools to a model or to *other* apps; our app is the only consumer and
  `lib/data` is already a clean internal retrieval boundary, so MCP adds infrastructure
  and indirection for **zero required capability** — and letting the model call the tools
  would move tool-choice, and with it grounding control, toward the model. The lecture
  itself never requires MCP.
- **Model-driven agentic tool-calling** (native tools, no MCP). Rejected on the Step 2
  test: non-deterministic, would need a stronger tool-calling model, and would place a
  grounding decision in the model — before any eval shows the fixed pipeline insufficient.
- **Recursive-SQL multi-hop "stepping-stone path" traversal** (also in draft ADR-0010).
  Out of scope: the transition feature as scoped is **pairwise** (transferable-overlap +
  gaps between two occupations) — a 1-hop join. No story needs multi-hop traversal,
  consistent with ADR-0007.

## Consequences

- **Positive:** the simplest design that meets the requirement; closed-RAG and
  determinism preserved; no new infrastructure or protocol; grounding control stays in
  our code; a clean, reversible upgrade path if a real need appears.
- **Negative:** we forgo the "agent with tools / MCP" flourish Week 7 showcases and the
  standardised tool boundary MCP would provide — so exposing retrieval to other apps, or
  going model-driven, is new work *then*. A future reader must know this "no" was
  deliberate before adding MCP.
- **Neutral:** `lib/data` already **is** the clean retrieval boundary MCP would have
  formalised — the boundary exists, just not exposed over a protocol.

## Links

- Settles **D9** (no-MCP) — `docs/build-plan.md` §3.1.
- Builds on ADR-0001 (two-step chain). Supersedes nothing.
- Discards the uncommitted draft ADR-0010 (Postgres + MCP + recursive SQL).
- Code: `lib/domain/coach.ts`, `lib/data/` (retrieval), `lib/data/openrouter.ts` (model call).
- Lecture grounding: Step 2 (agent-or-plain-code), Step 4 (prompt chaining as a workflow).
