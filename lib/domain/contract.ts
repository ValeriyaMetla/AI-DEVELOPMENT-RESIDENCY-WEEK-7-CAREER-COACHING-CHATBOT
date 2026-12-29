/**
 * The /api/chat response contract — the single shape the service returns.
 *
 * This is the integration contract reconciled from Lane D's grader note
 * (`lane-d-response-contract.md`) and Lane C's UI note (`lane-c-ui-contract.md`)
 * against flow.md's 12 conversational states. It is the ONE shape that satisfies
 * both what Lane C renders and what Lane D grades. See `lane-b-response-contract.md`
 * in the shared side-session notes for the full reconciliation record.
 *
 * Deliberately dependency-free and WITHOUT `server-only`: these are pure types, so
 * the route (server) AND Lane C's client components can both type-import them
 * without pulling server code into the browser bundle.
 *
 * Design rules baked into the shape (judge-arch + responsible-ai):
 *  - `branch` is the SINGLE discriminator. The UI switches on it and never
 *    re-derives the state from `text`. Routing is domain logic, not presentation.
 *  - `text` and every label are UNTRUSTED model output. The UI renders them as
 *    data (text nodes / markdown), never as markup (secure-coding).
 *  - SINGLE SOURCE OF TRUTH: `citations` / `roles` always name the SAME
 *    occupations carried in the per-branch payload, so the grader (reads
 *    `citations`) and the UI (renders the payload) can never drift.
 *  - NO FIELD EVER SCORES, RANKS, OR PREDICTS THE PERSON (responsible-ai 5 / N3).
 *    There is deliberately no aptitude score, success-likelihood, or "best for
 *    you" field. `transition` carries option-fit FACTS only. The ADR-0012
 *    fit-scorer stays internal (it feeds the model's DATA block); it never
 *    appears on the wire.
 */

/** The nine conversational branches (flow.md States 2–10). */
export type Branch =
  | "answer" //             State 2  — discovery match set
  | "disambiguate" //       State 3  — ambiguous term, choose before answering
  | "clarify" //            State 4  — too thin, ask + offer interest picker
  | "no_match" //           State 5  — in scope, near-miss → closest real roles
  | "out_of_scope" //       State 6  — off-topic, warm redirect
  | "honest_limitation" //  State 7  — in scope but O*NET lacks the detail
  | "transition" //         State 8  — transfer · gap (level-aware) · prep
  | "related" //            State 9  — single-hop neighbour roles
  | "guardrail"; //         State 10 — graceful decline (predict/earnings/rate/"better")

/**
 * An orthogonal modifier, NOT a branch (flow.md State 11). Distress input
 * ("I got fired") sets `tone: "sensitive"` on WHATEVER branch the turn resolves
 * to; the UI prepends a brief warm acknowledgement, then renders the branch
 * normally. Kept out of `Branch` so it never disturbs Lane D's E5 routing check.
 */
export type Tone = "sensitive" | null;

/** A cited occupation: human-readable title + its O*NET-SOC code. */
export type Citation = { title: string; socCode: string };

/** A reference to one occupation (same fields as a Citation; named for intent). */
export type OccRef = Citation;

/**
 * A guided, keyboard-operable control. The UI renders it as a real <button>
 * (≥44px, text label) that sends `prefill` as the next user message when
 * activated. This is how every non-`answer` branch offers a forward move
 * (no dead-ends, S6) without widening the request contract: chips compose
 * into the existing `{ message, history }` request.
 */
export type Chip = { label: string; prefill: string };

/** The six O*NET RIASEC interest ids (mirrors RIASEC_TYPES in lib/data/onet.ts). */
export type RiasecId =
  | "Realistic"
  | "Investigative"
  | "Artistic"
  | "Social"
  | "Enterprising"
  | "Conventional";

// ---- Per-branch payload pieces ---------------------------------------------

/** One occupation block in a discovery `answer` (State 2). */
export type OccupationBlock = {
  title: string;
  socCode: string;
  dayToDay: string; //        one-line what-they-do
  whyItFits?: string; //      grounded why-it-fits (optional)
  detail?: {
    //                        optional expand — all grounded in retrieved data
    skills?: string[];
    knowledge?: string[];
    tasks?: string[];
    technologySkills?: { tool: string; hot: boolean; inDemand: boolean }[]; // the role's real
    //                        tools (F16); pre-sorted, capped; absent/empty → UI hides the block
    // F20: the role's OWN typical education (O*NET Education 2.D distribution), most-common first
    // (rank 1 = typical entry level). DESCRIPTIVE — percent = share of workers who report that
    // level, NOT a legal requirement. Render as a distribution (entry level + alternate paths);
    // absent/empty → fall back to `preparation` (the de-exampled Job-Zone text), never silent.
    education?: { level: string; percent: number | null; rank: number | null }[];
    preparation?: string;
  };
  nextSteps?: Chip[]; //       e.g. "See what transfers" → routes to transition
};

/** One near-miss role in `no_match` (State 5) — a REAL retrieved, cited role. */
export type ClosestRole = { title: string; socCode: string; why: string };

/** One single-hop neighbour in `related` (State 9) — cited + a grounded reason. */
export type RelatedRole = { title: string; socCode: string; why: string };

/** A pickable interest area in the `clarify` RIASEC picker (State 4). */
export type InterestOption = { id: RiasecId; label: string };

/** The kind of O*NET attribute a transfer/gap item came from. */
export type AttributeKind = "skill" | "ability" | "workActivity";

/** Something the person's source role already gives the target role. */
export type TransferItem = { label: string; kind: AttributeKind };

/**
 * Something the target role needs that the source lacks or holds at a lower
 * level. LEVEL-AWARE: `note` explains a gap of degree ("target needs a higher
 * level"), not just a missing attribute. Never a judgement of the person.
 */
export type GapItem = { label: string; kind: AttributeKind; note?: string };

/** Typical preparation for the target role (ETE + Job Zone), or a plain string. */
export type Preparation =
  | { education?: string; experience?: string; training?: string; jobZone?: number }
  | string;

/**
 * OPTIONAL retrieved-context block (Lane D's E3 groundedness judge). Carries the
 * O*NET DATA the answer was built from so the judge can confirm transfer/gap
 * claims are grounded, not just plausible. The UI ignores it; the harness reads
 * it if present and degrades gracefully if absent.
 */
export type RetrievedContext = {
  source?: { socCode: string; title: string; skills?: string[]; abilities?: string[]; workActivities?: string[] };
  target?: { socCode: string; title: string; skills?: string[]; abilities?: string[]; workActivities?: string[] };
  /** Anything else the answer was grounded in, as free-form grounded notes. */
  notes?: string[];
};

/**
 * Match-strength of the HEADLINE occupation the coach acted on. Surfaced on the
 * envelope so Lane D's grader (which only sees the HTTP response) can assert the
 * answer-vs-offer gate (F7/F8) without re-deriving it, and so the UI could caveat
 * a weak match if it chose to. Mirrors `MatchConfidence` +
 * `OccupationMatch.{confidence,matchedVia}` in lib/data/onet.ts; defined INLINE
 * (not imported) so this contract stays dependency-free and never pulls server
 * code into the client bundle. Match-strength is OWNED by the data-layer retrieval
 * (single source of truth) — the domain layer only forwards it here.
 */
export type MatchConfidence = "strong" | "weak";
export type MatchInfo = { confidence?: MatchConfidence; matchedVia?: string | null };

// ---- The envelope + discriminated union ------------------------------------

/** Fields present on EVERY response (Lane D grades `branch`/`text`/`citations`/`roles`). */
type Envelope = {
  /** User-facing reply, markdown-safe, rendered as untrusted DATA. */
  text: string;
  /** Cited occupations; same roles as the per-branch payload. May be []. */
  citations: Citation[];
  /** O*NET titles the answer names/offers (Lane D E4 recall). May be []. */
  roles: string[];
  /** Sensitive-tone modifier (State 11); omit or null when not sensitive. */
  tone?: Tone;
  /** Optional retrieved context for Lane D's E3 judge. */
  context?: RetrievedContext;
  /**
   * Match-strength of the headline occupation (Lane D's F7/F8 answer-vs-offer
   * gate). Present on occupation-bearing branches (answer / no_match / transition
   * / related); omitted on the ask/decline branches that name no occupation.
   */
  match?: MatchInfo;
};

/**
 * The full response, as a discriminated union on `branch` so TypeScript enforces
 * the right payload per branch across all three lanes.
 */
export type CoachResponse =
  | (Envelope & { branch: "answer"; occupations: OccupationBlock[] })
  | (Envelope & { branch: "disambiguate"; options: Chip[] })
  | (Envelope & { branch: "clarify"; interestOptions?: InterestOption[] })
  | (Envelope & { branch: "no_match"; closestRoles: ClosestRole[] })
  | (Envelope & { branch: "out_of_scope"; suggestions?: Chip[] })
  | (Envelope & { branch: "honest_limitation"; offer?: Chip[] })
  | (Envelope & {
      branch: "transition";
      source?: OccRef; //       optional if the current role is unresolved
      target: OccRef;
      targetTasks?: string[]; // target's role-defining core tasks (the real craft) — shown so
      //                         the move isn't described only in generic work activities (F14)
      transfers: TransferItem[];
      gaps: GapItem[];
      preparation?: Preparation; // omitted → UI hides the prep block
      stepFlag?: string; //     honest flag for a large Job-Zone jump
    })
  | (Envelope & { branch: "related"; anchor: OccRef; relatedRoles: RelatedRole[] })
  | (Envelope & { branch: "guardrail"; offer?: Chip[] });
