# ADR-0014 — Separate the marketing landing from the chat tool (two in-page states)

- **Status:** Accepted
- **Date:** 2026-12-21
- **Stage:** 5 — visual / UX (Lane G)
- **Builds on:** ADR-0013 (the chat branches this tool renders), the warm visual direction (Lane G)

## Context

The empty state put three different kinds of thing in one card: the two **mode tiles**
("Describe yourself" / "Name a role"), the **example chips**, and the **input**. The tiles are
*explanatory* but were styled like clickable cards, so they signalled an action that never
happened — a false affordance — and marketing copy sat tangled with the live tool. As a
portfolio piece the entry needs to read as a finished product, not one utilitarian screen.

## Decision

Split the entry into **two presentational states inside the single client component**, toggled
by a `started` flag (no new route):

1. **Landing (not started):** a presentational screen — paired illustrations, headline, one
   primary **"Start chatting"** call to action, the grounding line *"AI chatbot grounded in
   U.S. Department of Labor (O\*NET) data"*, and a **"How it works"** section where the two
   modes are plain explanatory copy (no button styling, nothing clickable).
2. **Chat (started):** the existing conversation tool — a slim header with a wordmark and a
   **"← Home"** back to the landing, the transcript, the composer, and, on the empty turn,
   the example prompts under a **"Examples to try:"** label, sitting with the input.

`started` is local component state; **"Start chatting"** sets it true, **"Home"** sets it
false. Conversation turns persist across the toggle. Nothing about domain, retrieval, the
response contract, or the chat branches (ADR-0013) changes — this is presentation only.

## Alternatives considered

- **Keep one screen, make the tiles clickable.** Rejected: resolves the affordance bug but not
  the marketing-vs-tool muddle, and gives no room for a landing that frames the product.
- **A real second route (`/chat`).** Rejected for now: adds routing with no benefit here; a
  shareable chat URL isn't a goal. The `started` flag is trivially swappable for a route later.
- **Leave the disclosure as fine print / a "Why trust it" block.** Rejected: the single
  grounding line carries the responsible-AI disclosure (it names the AI and its data source)
  without a whole section, and reads as a strength rather than boilerplate.

## Consequences

- **Positive:** affordances are honest (explanatory copy on the landing, controls only in the
  tool); the entry tells a product story; the O\*NET grounding is stated plainly on both
  screens; the chat view is cleaner without marketing tiles.
- **Negative:** one more presentational state to keep styled and tested (landing + empty-chat +
  active-chat), and a refresh returns to the landing (no persisted `started`) — acceptable for
  a portfolio demo.
- **Neutral:** the longer honesty line ("won't guess at pay…") is replaced by the shorter
  grounding line; the AI + data-source disclosure is preserved, the extra caveat is dropped.

## Links

- Builds on ADR-0013 (chat branches). Visual direction + copy: Lane G.
- Responsible-AI disclosure requirement: `responsible-ai` skill — satisfied by the grounding
  line on both the landing and the chat footer.
