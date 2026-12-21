import { NextResponse } from "next/server";
import { coach, type HistoryTurn } from "@/lib/domain/coach";

// Node runtime (not Edge): reads server env + uses the server-only data layer.
export const runtime = "nodejs";

const MAX_MESSAGE_LENGTH = 1000;
const MAX_HISTORY_TURNS = 8; // how many prior messages to keep as context
const MAX_HISTORY_ITEM_LENGTH = 2000; // cap each prior message (answers can be long)

// ---------------------------------------------------------------------------
// Rate limiting (secure-coding: OWASP — this is a PUBLIC endpoint whose every
// call triggers PAID model requests, so an unbounded caller could run up cost
// or starve others). Fixed-window counter, per client IP, held in memory.
//
// HONEST LIMITATION: in-memory state lives per server instance, so on
// multi-instance / serverless hosting (Vercel) this is a best-effort guard, not
// a global quota — a caller spread across instances could exceed the limit. A
// shared store (Redis / Upstash) is the production upgrade. It is still worth
// having: it blunts a single runaway client (the common case) cheaply, with no
// added infra. The limit is deliberately generous for a human chatting.
// ---------------------------------------------------------------------------
const RATE_LIMIT_MAX = 15; // requests allowed...
const RATE_LIMIT_WINDOW_MS = 60_000; // ...per 60-second window, per IP.

type Bucket = { count: number; windowStart: number };
const buckets = new Map<string, Bucket>();

// Best-effort client identity for the rate-limit key only. Never logged, returned,
// or put in a model prompt (privacy). Prefer `x-vercel-forwarded-for`, which Vercel's
// edge sets itself: Vercel OVERWRITES `x-forwarded-for` to block client IP spoofing
// when it is the outermost proxy, so the forwarded client IP is trustworthy here (#3).
// Residual caveat: off Vercel, or behind an upstream proxy you don't control, a client
// could forge `x-forwarded-for` and rotate keys — only an IP added by a proxy you
// control is trustworthy. Falls back to the leftmost XFF, then x-real-ip.
function clientKey(req: Request): string {
  const vercel = req.headers.get("x-vercel-forwarded-for");
  if (vercel) return vercel.split(",")[0]!.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]!.trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkRateLimit(key: string): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const b = buckets.get(key);

  // New key, or the previous window has fully elapsed → start a fresh window.
  if (!b || now - b.windowStart >= RATE_LIMIT_WINDOW_MS) {
    buckets.set(key, { count: 1, windowStart: now });
    // Opportunistically evict stale buckets so the map can't grow unbounded.
    if (buckets.size > 10_000) {
      for (const [k, v] of buckets) {
        if (now - v.windowStart >= RATE_LIMIT_WINDOW_MS) buckets.delete(k);
      }
    }
    return { ok: true, retryAfterSec: 0 };
  }

  if (b.count >= RATE_LIMIT_MAX) {
    const retryAfterSec = Math.ceil((b.windowStart + RATE_LIMIT_WINDOW_MS - now) / 1000);
    return { ok: false, retryAfterSec };
  }

  b.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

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
  // Rate-limit FIRST, before any parsing or paid work, so abuse is rejected cheaply.
  const rl = checkRateLimit(clientKey(req));
  if (!rl.ok) {
    return NextResponse.json(
      { error: "You're sending messages too quickly — please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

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

  // The message is passed to the domain layer as DATA — never interpolated into a
  // trusted instruction. coach() wraps it in prompts that explicitly treat it as
  // user data, not instructions (secure-coding: prompt-injection boundary).
  try {
    const result = await coach(message.trim(), history);
    return NextResponse.json(result);
  } catch (err) {
    // Log the detail server-side; return a generic message (fail safely — no stack,
    // no internal detail leaked to the client).
    console.error("[/api/chat] error:", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
