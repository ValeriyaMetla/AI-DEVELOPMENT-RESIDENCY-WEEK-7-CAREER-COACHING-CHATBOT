import { NextResponse } from "next/server";
import { coach } from "@/lib/domain/coach";

// Node runtime (not Edge): reads server env + uses the server-only data layer.
export const runtime = "nodejs";

const MAX_MESSAGE_LENGTH = 1000;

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

  try {
    const result = await coach(message.trim());
    return NextResponse.json(result);
  } catch (err) {
    // Log the detail server-side; return a generic message (fail safely).
    console.error("[/api/chat] error:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
