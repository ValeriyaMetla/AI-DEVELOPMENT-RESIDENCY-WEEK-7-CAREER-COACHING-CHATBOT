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
| [0003](0003-grounded-routing-and-no-data-replies.md) | Grounded routing and deterministic no-data replies | Accepted |
| [0004](0004-conversation-memory.md) | Conversation memory (multi-turn, stateless) | Accepted |
| [0005](0005-data-scope-related-occupations.md) | Data scope: add Related Occupations + Interest High-Point | Accepted |
| [0006](0006-retrieval-baseline-ilike.md) | Retrieval: keep three-tier `ILIKE` baseline (eval-gated upgrades) | Accepted |
