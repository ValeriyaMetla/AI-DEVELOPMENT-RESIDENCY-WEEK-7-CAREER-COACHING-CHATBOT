"use client";

import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import ReactMarkdown from "react-markdown";
import type {
  Chip,
  Citation,
  CoachResponse,
  InterestOption,
  NamedRole,
  OccupationBlock,
  Preparation,
  Turn,
} from "./coach-contract";
import { mockCoach } from "./mock/responses";

// Wired to the real /api/chat. Flip to true to demo every branch against mock data
// (see app/mock/responses.ts). The adapter below bridges today's API to the contract.
const USE_MOCK = false;

// Example prompts cover BOTH phases (discovery + transition), per flow State 0.
const EXAMPLES = [
  "I'm good at organising people and writing",
  "Something creative",
  "I'm a teacher looking at UX",
];

// Grounding line + AI disclosure (responsible-ai): shown on the landing and under the chat input.
const GROUNDING = "AI chatbot grounded in U.S. Department of Labor (O*NET) data";

async function getResponse(message: string, history: { role: string; content: string }[]): Promise<CoachResponse> {
  if (USE_MOCK) {
    // Small delay so the "Thinking" state (flow State 1) is visible while building.
    await new Promise((r) => setTimeout(r, 550));
    return mockCoach(message);
  }
  let res: Response;
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, history }),
    });
  } catch {
    // Network / connection failure — show a friendly message, not the raw "Failed to fetch".
    throw new Error("I couldn't reach the server. Please check your connection and try again.");
  }
  let data: unknown = {};
  try {
    data = await res.json();
  } catch {
    // Non-JSON response; fall through to status-based handling below.
  }
  if (!res.ok) {
    const err = typeof data === "object" && data && "error" in data ? (data as { error?: unknown }).error : undefined;
    throw new Error(typeof err === "string" ? err : "Something went wrong. Please try again.");
  }
  return fromApiResponse(data);
}

/**
 * Adapt the server response to the UI contract (`CoachResponse`), treating it as untrusted data.
 *
 * - If the server already speaks the branch contract (has a string `branch`), pass it through —
 *   so the full per-branch UI lights up automatically the moment Lane B ships it.
 * - Otherwise map today's `{ answer, citedOccupations }` shape to a grounded prose answer
 *   (branch "answer" with no structured occupation blocks). `AnswerBlock` then degrades to
 *   prose + citation chips — the honest rendering of what the current backend returns.
 */
function fromApiResponse(data: unknown): CoachResponse {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  if (typeof d.branch === "string") {
    return d as unknown as CoachResponse;
  }
  const citations: Citation[] = [];
  const cited = Array.isArray(d.citedOccupations) ? d.citedOccupations : [];
  for (const c of cited) {
    if (c && typeof c === "object") {
      const title = (c as Record<string, unknown>).title;
      const soc = (c as Record<string, unknown>).onet_soc_code;
      if (typeof title === "string" && typeof soc === "string") {
        citations.push({ title, socCode: soc });
      }
    }
  }
  return {
    branch: "answer",
    text: typeof d.answer === "string" ? d.answer : "",
    citations,
    roles: citations.map((c) => c.title),
    occupations: [],
  };
}

export default function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // Direction B (ADR-0014): the marketing landing and the chat tool are two presentational
  // states; `started` toggles between them. Sending a message also enters the chat.
  const [started, setStarted] = useState(false);

  async function send(question: string) {
    const q = question.trim();
    if (!q || loading) return;

    setError(null);
    setStarted(true);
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

  if (!started) {
    return <LandingPage onStart={() => setStarted(true)} />;
  }

  return (
    <section className="chat" aria-label="Career coaching chat">
      <header className="chat-header">
        <span className="chat-brand">Career coach</span>
        <button type="button" className="home-link" onClick={() => setStarted(false)}>
          <span aria-hidden="true">←</span> Home
        </button>
      </header>
      <div className="transcript" role="log" aria-live="polite" aria-busy={loading}>
        {turns.length === 0 && !loading && <ChatWelcome onPick={send} />}

        {turns.map((t, i) =>
          t.role === "user" ? (
            <div key={i} className="msg user">
              <div className="bubble">
                <p>{t.content}</p>
              </div>
            </div>
          ) : (
            <div key={i} className="msg assistant">
              <AssistantTurn
                response={t.response}
                onChip={send}
                focusInput={() => inputRef.current?.focus()}
              />
            </div>
          ),
        )}

        {loading && (
          <div className="msg assistant">
            <div className="bubble thinking">
              <span className="dot" aria-hidden="true" />
              <span className="dot" aria-hidden="true" />
              <span className="dot" aria-hidden="true" />
              <span className="thinking-label">Searching O*NET…</span>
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
          placeholder="Tell me what you're good at, or name a role you're after"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          disabled={loading}
        />
        <button type="submit" className="send" disabled={loading || !input.trim()}>
          {loading ? "…" : "Ask"}
        </button>
      </form>

      {/* Persistent AI/O*NET disclosure near the input (responsible-ai). */}
      <p className="disclosure">{GROUNDING}</p>
    </section>
  );
}

// ---- Screen 1: Landing (marketing) — ADR-0014 ------------------------------
// Presentational only: nothing here is clickable except the one Start CTA. The two modes are
// explanatory copy (not buttons), so they never signal an action that doesn't happen.

function LandingPage({ onStart }: { onStart: () => void }) {
  return (
    <div className="landing">
      <section className="landing-hero">
        {/* Decorative welcome illustrations (unDraw, open license) — screen readers skip them. */}
        <div className="hero-illos" aria-hidden="true">
          <img className="hero-illo hero-illo-ws" src="/illustrations/workspace.svg" alt="" />
          <img className="hero-illo hero-illo-ac" src="/illustrations/accomplishments.svg" alt="" />
        </div>
        <h1 className="hero-title">Find work that actually fits you</h1>
        <p className="hero-sub">
          Not sure what&apos;s next? Let&apos;s work it out together, starting from what
          you&apos;re already good at.
        </p>
        <button type="button" className="start-cta" onClick={onStart}>
          Start chatting <span aria-hidden="true">→</span>
        </button>
        <p className="hero-desc">{GROUNDING}</p>
      </section>

      <section className="landing-how" aria-labelledby="how-label">
        <h2 id="how-label" className="how-label">How it works</h2>
        <div className="modes">
          <div className="mode">
            <div className="mode-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3-3" />
              </svg>
            </div>
            <h3 className="mode-title">Describe yourself</h3>
            <p className="mode-sub">
              Tell it what you&apos;re good at or drawn to, and it finds careers that fit.
            </p>
          </div>
          <div className="mode">
            <div className="mode-icon" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12h14" />
                <path d="m13 6 6 6-6 6" />
              </svg>
            </div>
            <h3 className="mode-title">Name a role</h3>
            <p className="mode-sub">Have one in mind? See what the move would take.</p>
          </div>
        </div>
      </section>
    </div>
  );
}

// ---- Screen 2: chat empty state — centered welcome -------------------------
// A tidy centered block (coach mark + a short welcome + example prompts) so the empty chat
// reads as a designed, intentional starting point rather than floating text.

function ChatWelcome({ onPick }: { onPick: (q: string) => void }) {
  return (
    <div className="chat-welcome">
      <div className="welcome-mark" aria-hidden="true">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />
        </svg>
      </div>
      <h2 className="welcome-title">Start anywhere.</h2>
      <p className="welcome-sub">
        A rough idea, a job title, or one skill you lean on. Any of it is enough to begin.
      </p>
      <p className="examples-label">Examples to try:</p>
      <ul className="examples examples-center">
        {EXAMPLES.map((ex) => (
          <li key={ex}>
            <button type="button" className="chip example-chip" onClick={() => onPick(ex)}>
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

type RenderProps = { onChip: (q: string) => void; focusInput: () => void };

function AssistantTurn({
  response,
  onChip,
  focusInput,
}: { response: CoachResponse } & RenderProps) {
  const body = renderBranch(response, { onChip, focusInput });
  // Empathy (State 11) is an orthogonal modifier: it rides on top of whatever branch resolved.
  if (response.tone === "sensitive") {
    return (
      <>
        <EmpathyNote />
        {body}
      </>
    );
  }
  return body;
}

function renderBranch(response: CoachResponse, { onChip, focusInput }: RenderProps) {
  switch (response.branch) {
    case "answer":
      return <AnswerBlock response={response} onChip={onChip} />;
    case "disambiguate":
      return (
        <>
          <CoachText text={response.text} />
          <ChipRow chips={response.options} onChip={onChip} label="Which did you mean?" />
          <button type="button" className="chip coach-action escape" onClick={focusInput}>
            Something else, let me type it
          </button>
        </>
      );
    case "clarify":
      return (
        <>
          <CoachText text={response.text} />
          {response.interestOptions?.length ? (
            <InterestPicker options={response.interestOptions} onChip={onChip} />
          ) : null}
        </>
      );
    case "no_match":
      return (
        <>
          <CoachText text={response.text} />
          <RoleList roles={response.closestRoles} onChip={onChip} label="Closest real occupations" />
        </>
      );
    case "out_of_scope":
      return (
        <>
          <CoachText text={response.text} />
          <ChipRow chips={response.suggestions} onChip={onChip} label="Try one of these" />
        </>
      );
    case "honest_limitation":
      return (
        <>
          <CoachText text={response.text} />
          <CiteList citations={response.citations} />
          <ChipRow chips={response.offer} onChip={onChip} label="What I can cover" />
        </>
      );
    case "guardrail":
      return (
        <>
          <CoachText text={response.text} />
          <ChipRow chips={response.offer} onChip={onChip} label="What I can cover" />
        </>
      );
    case "transition":
      return <TransitionBlock response={response} />;
    case "related":
      return (
        <>
          <CoachText text={response.text} />
          <RoleList
            roles={response.relatedRoles}
            onChip={onChip}
            label={`Occupations related to ${response.anchor.title}`}
          />
        </>
      );
    default: {
      // Defensive: every current branch is handled above, so `response` is `never` here.
      // But the server could add a branch we don't know yet — render it safely as prose +
      // citations rather than crash (the graceful-degradation guarantee).
      const r = response as { text?: string; citations?: Citation[] };
      return <FallbackAnswer text={r.text ?? ""} citations={r.citations ?? []} />;
    }
  }
}

// ---- Shared coaching-state pieces ------------------------------------------

function CoachText({ text }: { text: string }) {
  return (
    <div className="bubble">
      <ReactMarkdown>{text}</ReactMarkdown>
    </div>
  );
}

// A row of guided-choice buttons (recognition over recall). Each sends its prefill on activate.
function ChipRow({
  chips,
  onChip,
  label,
}: {
  chips?: Chip[];
  onChip: (q: string) => void;
  label: string;
}) {
  if (!chips?.length) return null;
  return (
    <div className="coach-actions" role="group" aria-label={label}>
      {chips.map((c) => (
        <button key={c.label} type="button" className="chip coach-action" onClick={() => onChip(c.prefill)}>
          {c.label}
        </button>
      ))}
    </div>
  );
}

// State 11: a brief, warm, non-clinical acknowledgement shown above the branch content.
function EmpathyNote() {
  return (
    <p className="empathy" role="note">
      I hear you. Let&apos;s take one practical step together.
    </p>
  );
}

// A list of real, cited roles — shared by no-match (State 5) and related (State 9).
// Each role is tappable to drill in, carries a grounded "why", and shows its citation.
function RoleList({
  roles,
  onChip,
  label,
}: {
  roles: NamedRole[];
  onChip: (q: string) => void;
  label: string;
}) {
  return (
    <ul className="role-list" aria-label={label}>
      {roles.map((r) => (
        <li key={r.socCode} className="role-item">
          <button
            type="button"
            className="chip"
            onClick={() => onChip(`Tell me about ${r.title}`)}
          >
            {r.title}
          </button>
          <p className="role-why">{r.why}</p>
          <CitationChip citation={{ title: r.title, socCode: r.socCode }} />
        </li>
      ))}
    </ul>
  );
}

// ---- State 8: transition view (transfer · gap · prep) ----------------------
// Describes option-fit and requirements only — never a score or prediction about the person.

function TransitionBlock({
  response,
}: {
  response: Extract<CoachResponse, { branch: "transition" }>;
}) {
  const { source, target, targetTasks, transfers, gaps, preparation, stepFlag, citations } = response;
  return (
    <>
      <CoachText text={response.text} />
      <article className="transition">
        <h2 className="transition-head">
          {source ? (
            <>
              From <strong>{source.title}</strong> to <strong>{target.title}</strong>
            </>
          ) : (
            <>
              Moving into <strong>{target.title}</strong>
            </>
          )}
        </h2>

        {stepFlag && (
          <p className="step-flag" role="note">
            {stepFlag}
          </p>
        )}

        {targetTasks && targetTasks.length > 0 && (
          <section className="transition-block">
            <h3>What this role actually does day-to-day</h3>
            <TaskList tasks={targetTasks} />
          </section>
        )}

        <section className="transition-block">
          <h3>What transfers</h3>
          {transfers.length ? (
            <ul>
              {transfers.map((t, i) => (
                <li key={i}>
                  {t.label} <span className="kind-tag">{kindLabel(t.kind)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Nothing clearly transfers in the data we have.</p>
          )}
        </section>

        <section className="transition-block">
          <h3>The gap</h3>
          {gaps.length ? (
            <ul>
              {gaps.map((g, i) => (
                <li key={i}>
                  {g.label} <span className="kind-tag">{kindLabel(g.kind)}</span>
                  {g.note ? <em className="gap-note"> — {g.note}</em> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No gap stood out in the data we have.</p>
          )}
        </section>

        <section className="transition-block">
          <h3>Typical preparation</h3>
          <PreparationView preparation={preparation} />
        </section>
      </article>
      <CiteList citations={citations} />
    </>
  );
}

function kindLabel(kind: "skill" | "ability" | "workActivity"): string {
  return kind === "workActivity" ? "work activity" : kind;
}

function PreparationView({ preparation }: { preparation?: Preparation | string }) {
  if (!preparation) return <p className="muted">Not covered in the data we have.</p>;
  if (typeof preparation === "string") return <p>{preparation}</p>;
  const rows: [string, string | number | undefined][] = [
    ["Education", preparation.education],
    ["Experience", preparation.experience],
    ["Training", preparation.training],
    ["Job Zone", preparation.jobZone],
  ];
  const present = rows.filter(([, v]) => v !== undefined && v !== "");
  if (!present.length) return <p className="muted">Not covered in the data we have.</p>;
  return (
    <ul>
      {present.map(([k, v]) => (
        <li key={k}>
          <strong>{k}:</strong> {v}
        </li>
      ))}
    </ul>
  );
}

// ---- State 4: structured interest picker (clarify fallback intake) ---------

function InterestPicker({
  options,
  onChip,
}: {
  options: InterestOption[];
  onChip: (q: string) => void;
}) {
  // Single-select: the domain resolves interest → exactly one O*NET RIASEC type, so the picker
  // must send ONE label. A multi-select "choose any" sends several and dead-ends in a clarify loop.
  const [selected, setSelected] = useState<string>("");
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const label = options.find((o) => o.id === selected)?.label ?? selected;
    onChip(`I'm drawn to: ${label}`);
  }
  return (
    <form className="interest-form" onSubmit={onSubmit}>
      <fieldset className="interest-picker">
        <legend>Pick what pulls at you</legend>
        {options.map((o) => {
          const fieldId = `interest-${o.id}`;
          return (
            <div key={o.id} className="interest-option">
              <input
                id={fieldId}
                type="radio"
                name="interest"
                checked={selected === o.id}
                onChange={() => setSelected(o.id)}
              />
              <label htmlFor={fieldId}>{o.label}</label>
            </div>
          );
        })}
      </fieldset>
      <button type="submit" className="send interest-submit" disabled={!selected}>
        Show me careers
      </button>
    </form>
  );
}

// A list of standalone citation chips (for states that cite without occupation cards).
// A short list shows inline; a long one collapses so grounding stays visible without a wall
// of chips (the server may cite every retrieved match, not just the ones named in the answer).
const CITE_INLINE_MAX = 3;
function CiteList({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;
  const chips = (
    <div className="cite-list">
      {citations.map((c) => (
        <CitationChip key={c.socCode} citation={c} />
      ))}
    </div>
  );
  if (citations.length <= CITE_INLINE_MAX) return chips;
  return (
    <details className="cite-collapse">
      <summary>Grounded on {citations.length} O*NET occupations</summary>
      {chips}
    </details>
  );
}

// ---- State 2: Discovery answer (occupation blocks) -------------------------

function AnswerBlock({
  response,
  onChip,
}: {
  response: Extract<CoachResponse, { branch: "answer" }>;
  onChip: (q: string) => void;
}) {
  // Degrade gracefully: when the server sends prose without structured occupation blocks
  // (today's API, before Lane B ships the full contract), show prose + citation chips.
  if (!response.occupations.length) {
    return (
      <>
        <CoachText text={response.text} />
        <CiteList citations={response.citations} />
      </>
    );
  }
  return (
    <>
      <CoachText text={response.text} />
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

// A plain list of role-defining tasks (untrusted model output → text nodes, no markup).
// Shared by the transition card (F14) and the lookup card (F16) so the real craft of a
// role is shown the same way wherever it appears.
function TaskList({ tasks }: { tasks: string[] }) {
  return (
    <ul className="task-list">
      {tasks.map((task, i) => (
        <li key={i}>{task}</li>
      ))}
    </ul>
  );
}

function OccupationCard({ occ, onChip }: { occ: OccupationBlock; onChip: (q: string) => void }) {
  // Tasks are now shown in their own visible section (F16), so the expander carries only
  // the generic skills/knowledge/preparation.
  const hasDetail =
    occ.detail &&
    (occ.detail.skills?.length ||
      occ.detail.knowledge?.length ||
      occ.detail.education?.length ||
      occ.detail.preparation);
  return (
    <article className="occ-card">
      <h2 className="occ-title">{occ.title}</h2>
      <p className="occ-daytoday">{occ.dayToDay}</p>
      {occ.whyItFits && (
        <p className="occ-why">
          <span className="occ-why-label">Why it fits:</span> {occ.whyItFits}
        </p>
      )}

      {occ.detail?.tasks?.length ? (
        <section className="occ-tasks">
          <h3>What this role actually involves</h3>
          <TaskList tasks={occ.detail.tasks} />
        </section>
      ) : null}

      {occ.detail?.technologySkills?.length ? (
        <section className="occ-tools">
          <h3>Tools you&apos;d use</h3>
          <ul className="tool-chips">
            {occ.detail.technologySkills.map((t, i) => (
              <li key={i} className="tool-chip">
                <span className="tool-name">{t.tool}</span>
                {t.inDemand ? (
                  <span className="tool-flag tool-flag--demand">In demand</span>
                ) : null}
                {t.hot ? <span className="tool-flag tool-flag--hot">Hot</span> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {hasDetail && (
        <details className="occ-detail">
          <summary>Top skills, knowledge &amp; how to get in</summary>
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
          {occ.detail?.education?.length ? (
            <EducationBreakdown education={occ.detail.education} />
          ) : occ.detail?.preparation ? (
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
type EducationLevel = NonNullable<NonNullable<OccupationBlock["detail"]>["education"]>[number];

// Option C (F20): the role's OWN typical education as a headline entry level plus the distribution
// of alternate levels, so a career-changer sees education as a range of real routes in, not a single
// gate. Rendered only when detail.education is present; otherwise the card shows detail.preparation
// (Lane B's de-exampled Job-Zone fallback). Grounded in O*NET Education (element 2.D).
function EducationBreakdown({ education }: { education: EducationLevel[] }) {
  const typical = education[0];
  const bars = education.filter((e) => e.percent != null).slice(0, 4);
  return (
    <div className="occ-education">
      <p className="occ-edu-head">
        <strong>Typical education:</strong> most enter with{" "}
        <span className="occ-edu-level">{typical.level}</span>
        {typical.percent != null ? ` (${typical.percent}%)` : ""}.
      </p>
      {bars.length > 1 ? (
        <ul className="occ-edu-bars">
          {bars.map((e, i) => (
            <li key={i} className="occ-edu-bar">
              <span className="occ-edu-barlabel">{e.level}</span>
              <span className="occ-edu-track" aria-hidden="true">
                <span
                  className={`occ-edu-fill${i === 0 ? "" : " occ-edu-fill--alt"}`}
                  style={{ width: `${e.percent}%` }}
                />
              </span>
              <span className="occ-edu-pct">{e.percent}%</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="occ-edu-src">O*NET Education distribution (element 2.D)</p>
    </div>
  );
}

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
      <CoachText text={text} />
      <CiteList citations={citations} />
    </>
  );
}
