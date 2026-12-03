import { NextResponse } from "next/server";
import { coach, type HistoryTurn } from "@/lib/domain/coach";

// Node runtime (not Edge): reads server env + uses the server-only data layer.
export const runtime = "nodejs";

const MAX_MESSAGE_LENGTH = 1000;
const MAX_HISTORY_TURNS = 8; // how many prior messages to keep as context
const MAX_HISTORY_ITEM_LENGTH = 2000; // cap each prior message (answers can be long)

// Validate + bound the client-supplied conversation history. It is untrusted input, so we
// keep only well-formed user/assistant turns, trim and cap each, and keep the most recent
// few. (It is context for the model; facts still come only from server-side retrieval.)
function parseHistory(payload: unknown): HistoryTurn[] {
  const raw =
    payload && typeof payload === "object" && "history" in payload
      ? (payload as { history?: unknown }).history
      : undefined;
  if (!Array.isArray(raw)) return [];
  const turns: HistoryTurn[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue;
    const trimmed = content.trim();
    if (trimmed) turns.push({ role, content: trimmed.slice(0, MAX_HISTORY_ITEM_LENGTH) });
  }
  return turns.slice(-MAX_HISTORY_TURNS);
}

export async function POST(req: Request) {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const message =
    payload && typeof payload === "object" && "message" in payload
      ? (payload as { message?: unknown }).message
      : undefined;

  if (typeof message !== "string" || message.trim().length === 0) {
    return NextResponse.json({ error: "A non-empty 'message' string is required." }, { status: 400 });
  }
  if (message.length > MAX_MESSAGE_LENGTH) {
    return NextResponse.json(
      { error: `Message is too long (max ${MAX_MESSAGE_LENGTH} characters).` },
      { status: 413 },
    );
  }

  const history = parseHistory(payload);

  try {
    const result = await coach(message.trim(), history);
    return NextResponse.json(result);
  } catch (err) {
    // Log the detail server-side; return a generic message (fail safely).
    console.error("[/api/chat] error:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
