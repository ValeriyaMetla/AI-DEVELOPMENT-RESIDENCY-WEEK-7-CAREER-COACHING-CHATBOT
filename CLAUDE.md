# Week 7 — Career Coaching Chatbot

This repo follows the **AI Development Residency skill governance**. The skill catalog,
authoring template, and operating model live in the sibling repo and are the source of truth:
`/Users/valeriyametla/Desktop/AI-Development-Residency/` — see its `docs/SKILLS-LIBRARY.md`,
`CLAUDE.md`, and `.claude/skills/<name>/SKILL.md`. If anything here disagrees, **they win.**

The skills are available account-wide (synced to `~/.claude/skills/`), so they load here
automatically. The rules below make routing, following, and logging them **required**.

## Routing check — before producing anything
Run before any spec, code, or design (don't rely on auto-triggering):
1. **Place the task** in the six skill categories (see the library).
2. **Scan** the matched category/categories — each skill's "Use when…" and "Do NOT use (use X)".
3. **Always check the cross-cutting standards**, whatever the category: `secure-coding`
   (untrusted data), `testing-code-review` (before "done"), `accessibility` + `ux-usability`
   (any UI), `documentation` (any README/API/comment), `judge-arch` (any app-code change),
   `responsible-ai` (any AI feature).
4. **State the routing in one line** before producing: name each skill loaded + the phrase
   that fired it; name any skill considered and ruled out, and why.
5. **Load and follow** every matching skill — skills compose; one task can load several.
Skip the routing line only on pure Q&A that produces no deliverable.

## This repo is an AI feature over user input
`responsible-ai` and `secure-coding` fire on most work here (an LLM career coach that takes
free-text input and returns advice to a person). Read `docs/adr/` before changes; write an
ADR for any costly-to-reverse decision (stack, data model, layering, routing).

## 🧾 Skill receipts — every working turn
End every turn that produced work with a **🧾 Skill receipts** block:
- **Which** skill(s) applied, by name.
- **Why** — what in the request triggered each.
- **How** — what you did differently because of it.
One or two lines per skill. If none: "🧾 No skills applied — outside their scope." The
PostToolUse hook logs Skill-tool calls to `.claude/skill-usage.log`; the receipt covers
*all* skills applied, including those followed by reading their rules.

## Working norms
- **Full final versions, not diffs** on any deliverable content.
- **Show the digging** — reasoning and trade-offs as you go, not pre-baked conclusions.
- **One step at a time; collaborate** — get input/approval before moving on; don't one-shot.
- **Sourcing integrity** — quotes only around verbatim sourced text; synthesis stated as ours.
