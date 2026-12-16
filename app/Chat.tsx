"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import type { Citation, CoachResponse, OccupationBlock, Turn } from "./coach-contract";
import { mockCoach } from "./mock/responses";

// Lane B's API isn't contract-shaped yet, so build against the mock (see lane-c-ui-contract.md).
// When the real /api/chat returns a CoachResponse, set this to false — renderers don't change.
const USE_MOCK = true;

// Example prompts cover BOTH phases (discovery + transition), per flow State 0.
const EXAMPLES = [
  "I'm good at organising people and writing",
  "Something creative",
  "I'm a teacher looking at UX",
];

const DISCLOSURE = "AI assistant · grounded in U.S. DOL O*NET data · not a human counselor";

async function getResponse(message: string, history: { role: string; content: string }[]): Promise<CoachResponse> {
  if (USE_MOCK) {
    // Small delay so the "Thinking" state (flow State 1) is visible while building.
    await new Promise((r) => setTimeout(r, 550));
    return mockCoach(message);
  }
  const res = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history }),
  });
  const data = (await res.json()) as CoachResponse & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Request failed. Please try again.");
  return data;
}

export default function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function send(question: string) {
    const q = question.trim();
    if (!q || loading) return;

    setError(null);
    setTurns((t) => [...t, { role: "user", content: q }]);
    setInput("");
    setLoading(true);

    try {
      // Send the recent turns so the bot can follow context across messages (continuity, S8).
      const history = turns
        .slice(-6)
        .map((t) => ({ role: t.role, content: t.role === "user" ? t.content : t.response.text }));
      const response = await getResponse(q, history);
      setTurns((t) => [...t, { role: "assistant", response }]);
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
        {turns.length === 0 && !loading && <Landing onPick={send} />}

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="msg user">
              <div className="bubble">
                <p>{t.content}</p>
              </div>
            </div>
          ) : (
            <div key={i} className="msg assistant">
              <AssistantTurn response={t.response} onChip={send} />
            </div>
          ),
        )}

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
          placeholder="Tell me what you're good at or drawn to, or name a role you're eyeing…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={loading}
        />
        <button type="submit" className="send" disabled={loading || !input.trim()}>
          {loading ? "…" : "Ask"}
        </button>
      </form>

      {/* Persistent AI/O*NET disclosure near the input (responsible-ai S7 / flow State 0). */}
      <p className="disclosure">{DISCLOSURE}</p>
    </section>
  );
}

// ---- State 0: Landing (empty state) ----------------------------------------

function Landing({ onPick }: { onPick: (q: string) => void }) {
  return (
    <div className="empty">
      {/* One-time opening note: frames the two things she can do + repeats the disclosure once. */}
      <p>
        I'm a career coach grounded only in U.S. Department of Labor <strong>O*NET</strong> data —
        not a human counselor. Tell me <strong>what you're good at or drawn to</strong> and I'll
        suggest real careers, or <strong>name a role you're eyeing</strong> and I'll show what the
        move takes. I don't cover pay, and I'll say so when something isn't in the data.
      </p>
      <p className="empty-label">Try one:</p>
      <ul className="examples">
        {EXAMPLES.map((ex) => (
          <li key={ex}>
            <button type="button" className="chip" onClick={() => onPick(ex)}>
              {ex}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---- The dispatcher: switch on `branch`, nothing more ----------------------
// Presentation only chooses a renderer from the branch; it never derives the branch or a fact.
// Branches without a dedicated renderer yet fall back to prose + citation chips (degradation rule).

function AssistantTurn({ response, onChip }: { response: CoachResponse; onChip: (q: string) => void }) {
  switch (response.branch) {
    case "answer":
      return <AnswerBlock response={response} onChip={onChip} />;
    default:
      return <FallbackAnswer text={response.text} citations={response.citations} />;
  }
}

// ---- State 2: Discovery answer (occupation blocks) -------------------------

function AnswerBlock({
  response,
  onChip,
}: {
  response: Extract<CoachResponse, { branch: "answer" }>;
  onChip: (q: string) => void;
}) {
  return (
    <>
      <div className="bubble">
        <ReactMarkdown>{response.text}</ReactMarkdown>
      </div>
      <ul className="occupations" aria-label="Matching occupations">
        {response.occupations.map((occ) => (
          <li key={occ.socCode}>
            <OccupationCard occ={occ} onChip={onChip} />
          </li>
        ))}
      </ul>
    </>
  );
}

function OccupationCard({ occ, onChip }: { occ: OccupationBlock; onChip: (q: string) => void }) {
  const hasDetail =
    occ.detail &&
    (occ.detail.skills?.length ||
      occ.detail.knowledge?.length ||
      occ.detail.tasks?.length ||
      occ.detail.preparation);
  return (
    <article className="occ-card">
      <h3 className="occ-title">{occ.title}</h3>
      <p className="occ-daytoday">{occ.dayToDay}</p>
      {occ.whyItFits && (
        <p className="occ-why">
          <span className="occ-why-label">Why it fits:</span> {occ.whyItFits}
        </p>
      )}

      {hasDetail && (
        <details className="occ-detail">
          <summary>More about this role</summary>
          {occ.detail?.skills?.length ? (
            <p>
              <strong>Top skills:</strong> {occ.detail.skills.join(", ")}
            </p>
          ) : null}
          {occ.detail?.knowledge?.length ? (
            <p>
              <strong>Knowledge:</strong> {occ.detail.knowledge.join(", ")}
            </p>
          ) : null}
          {occ.detail?.tasks?.length ? (
            <>
              <p>
                <strong>What you'd do:</strong>
              </p>
              <ul>
                {occ.detail.tasks.map((task, i) => (
                  <li key={i}>{task}</li>
                ))}
              </ul>
            </>
          ) : null}
          {occ.detail?.preparation ? (
            <p>
              <strong>Typical preparation:</strong> {occ.detail.preparation}
            </p>
          ) : null}
        </details>
      )}

      <CitationChip citation={{ title: occ.title, socCode: occ.socCode }} />

      {occ.nextSteps?.length ? (
        <div className="next-steps" role="group" aria-label={`Next steps for ${occ.title}`}>
          {occ.nextSteps.map((step) => (
            <button
              key={step.label}
              type="button"
              className="chip next-step"
              onClick={() => onChip(step.prefill)}
            >
              {step.label}
            </button>
          ))}
        </div>
      ) : null}
    </article>
  );
}

// ---- Shared: citation chip + prose fallback --------------------------------

// A labelled evidence chip. Carries real text (not colour alone) — accessibility rule 3.
function CitationChip({ citation }: { citation: Citation }) {
  return (
    <p className="cite-chip">
      <span className="cite-mark" aria-hidden="true">
        ✓
      </span>
      <span>
        Source: {citation.title} · O*NET {citation.socCode}
      </span>
    </p>
  );
}

// Graceful fallback for any branch whose dedicated renderer isn't built yet: prose + chips.
function FallbackAnswer({ text, citations }: { text: string; citations: Citation[] }) {
  return (
    <>
      <div className="bubble">
        <ReactMarkdown>{text}</ReactMarkdown>
      </div>
      {citations.length > 0 && (
        <div className="cite-list">
          {citations.map((c) => (
            <CitationChip key={c.socCode} citation={c} />
          ))}
        </div>
      )}
    </>
  );
}
