"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";

type Cited = { onet_soc_code: string; title: string };
type Msg =
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; cited: Cited[] };

const EXAMPLES = [
  "What does a data analyst do?",
  "What skills do I need to become a nurse?",
  "What careers fit someone who likes working outdoors?",
];

export default function Chat() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function send(question: string) {
    const q = question.trim();
    if (!q || loading) return;

    setError(null);
    setMessages((m) => [...m, { role: "user", content: q }]);
    setInput("");
    setLoading(true);

    try {
      // Send the recent turns so the bot can follow context across messages.
      // (`messages` here is the transcript before this question — exactly the history.)
      const history = messages.slice(-6).map((m) => ({ role: m.role, content: m.content }));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: q, history }),
      });
      const data = (await res.json()) as {
        answer?: string;
        citedOccupations?: Cited[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? "Request failed. Please try again.");
      setMessages((m) => [
        ...m,
        { role: "assistant", content: data.answer ?? "", cited: data.citedOccupations ?? [] },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(input);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter sends; Shift+Enter makes a new line.
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  }

  return (
    <section className="chat" aria-label="Career coaching chat">
      <div className="transcript" role="log" aria-live="polite" aria-busy={loading}>
        {messages.length === 0 && !loading && (
          <div className="empty">
            <p>
              Ask me about careers — what they involve, the skills and education they
              take, or which careers fit your interests. I answer only from O*NET, and
              I&apos;ll tell you if I don&apos;t have something.
            </p>
            <p className="empty-label">Try one:</p>
            <ul className="examples">
              {EXAMPLES.map((ex) => (
                <li key={ex}>
                  <button type="button" className="chip" onClick={() => send(ex)}>
                    {ex}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}`}>
            <div className="bubble">
              {m.role === "assistant" ? (
                <ReactMarkdown>{m.content}</ReactMarkdown>
              ) : (
                <p>{m.content}</p>
              )}
            </div>
            {m.role === "assistant" && m.cited.length > 0 && (
              <p className="cited">
                Based on O*NET:{" "}
                {m.cited.map((c) => `${c.title} (${c.onet_soc_code})`).join(", ")}
              </p>
            )}
          </div>
        ))}

        {loading && (
          <div className="msg assistant">
            <div className="bubble thinking" aria-label="Thinking">
              <span className="dot" />
              <span className="dot" />
              <span className="dot" />
            </div>
          </div>
        )}
      </div>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}

      <form className="composer" onSubmit={onSubmit}>
        <label htmlFor="q" className="sr-only">
          Ask a career question
        </label>
        <textarea
          id="q"
          ref={inputRef}
          className="input"
          rows={1}
          placeholder="Ask about a career, its skills, or your interests…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={loading}
        />
        <button type="submit" className="send" disabled={loading || !input.trim()}>
          {loading ? "…" : "Ask"}
        </button>
      </form>
    </section>
  );
}
