import "server-only";

/**
 * OpenRouter model-call client — a DATA-SOURCE module.
 *
 * We treat the AI gateway like any other external data source: every model call
 * goes through this one module (mirrors the data-layer boundary in supabase.ts).
 * The API key is read from the server environment only (never NEXT_PUBLIC_, never
 * shipped to the browser). See ADR-0001.
 */

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

// Chosen model (ADR-0001): cheap, fast, reliable JSON + instruction-following.
export const MODEL = "google/gemini-2.5-flash-lite";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export async function callModel(opts: {
  messages: ChatMessage[];
  temperature?: number;
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new Error("Missing OPENROUTER_API_KEY in the server environment.");
  }

  const body: Record<string, unknown> = {
    model: MODEL,
    messages: opts.messages,
    temperature: opts.temperature ?? 0.3,
    max_tokens: opts.maxTokens ?? 700,
  };
  if (opts.jsonMode) body.response_format = { type: "json_object" };

  const res = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      // Generic, non-identifying attribution for the OpenRouter dashboard.
      "X-Title": "Career Coaching Chatbot",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`OpenRouter ${res.status}: ${detail.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") {
    throw new Error("OpenRouter returned no message content.");
  }
  return content;
}
