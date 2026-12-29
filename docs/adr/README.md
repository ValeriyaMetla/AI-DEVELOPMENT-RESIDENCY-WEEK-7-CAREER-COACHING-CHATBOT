# Architecture Decision Records (ADRs)

Short, immutable records of the decisions that are costly to reverse on this project
(stack, data model, layering, the AI call). Each ADR captures the **context**, the
**decision**, and the **consequences** at the time it was made.

## Conventions

- One file per decision: `NNNN-short-title.md` (zero-padded, sequential).
- **Immutable:** once a decision is Accepted, don't rewrite history. To change course,
  write a **new** ADR that supersedes the old one, and mark the old one
  `Status: Superseded by ADR-XXXX`.
- **Status:** `Proposed` → `Accepted` → (`Superseded` / `Deprecated`).
- Keep them short. Link to code, not the other way around.

## Index

| ADR | Title | Status |
|-----|-------|--------|
| [0001](0001-service-layer-openrouter-two-step-chain.md) | Service layer: OpenRouter two-step prompt chain (Gemini 2.5 Flash Lite) | Accepted |
| [0002](0002-alternate-titles-retrieval.md) | Alternate-title crosswalk for occupation retrieval | Accepted |
| [0003](0003-grounded-routing-and-no-data-replies.md) | Grounded routing and deterministic no-data replies | Accepted (decision 3 amended by ADR-0013) |
| [0004](0004-conversation-memory.md) | Conversation memory (multi-turn, stateless) | Accepted |
| [0005](0005-data-scope-related-occupations.md) | Data scope: add Related Occupations + Interest High-Point | Superseded by ADR-0010 |
| [0006](0006-retrieval-baseline-ilike.md) | Retrieval: keep three-tier `ILIKE` baseline (eval-gated upgrades) | Accepted |
| [0007](0007-relational-no-knowledge-graph.md) | Architecture: relational schema suffices; no knowledge-graph / ontology | Accepted |
| [0008](0008-no-mcp-coded-workflow.md) | No MCP server; retrieval stays a code-orchestrated workflow | Accepted |
| [0009](0009-scope-discovery-and-transition.md) | Scope: serve both career discovery and career transition | Accepted |
| [0010](0010-data-scope-expansion.md) | Data scope: expand O\*NET coverage for the transition capability | Accepted |
| [0011](0011-api-keys-vercel-env.md) | API keys in Vercel environment variables, not Supabase secrets | Accepted |
| [0012](0012-transition-fit-scorer.md) | Explicit, deterministic transition / fit-scorer in the Domain layer | Accepted |
| [0013](0013-conversational-no-dead-end-replies.md) | Conversational no-dead-end replies; the ask-vs-assert boundary | Accepted |
| [0014](0014-landing-then-chat-two-states.md) | Separate the marketing landing from the chat tool (two in-page states) | Accepted |
| [0015](0015-confidence-ambiguity-resolution-gate.md) | One confidence/ambiguity gate on every term→occupation resolution | Accepted |
| [0016](0016-false-friend-semantic-relevance-gate.md) | Semantic relevance gate for false-friend no-match offers (LLM now, embeddings later) | Accepted |
