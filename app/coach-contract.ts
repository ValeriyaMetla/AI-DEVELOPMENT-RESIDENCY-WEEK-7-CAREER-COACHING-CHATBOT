/**
 * The response contract, as the PRESENTATION layer sees it.
 *
 * This is Lane C's view of the shape the coach returns — the same contract drafted in
 * `lane-c-ui-contract.md` and reconciled with Lane D's eval harness. It lives here (in `app/`,
 * presentation) and NOT in `lib/`, because the UI only ever *reads* this shape to pick a
 * renderer; it never computes a branch or a fact itself (judge-arch: routing is Lane B's job).
 *
 * The master chat locks the canonical server contract next; when it does, we reconcile field
 * names here in one place. Until then the UI builds against `app/mock/responses.ts`.
 */

/** A grounded citation: the O*NET occupation an answer rests on. */
export type Citation = { title: string; socCode: string };

/**
 * A guided control (button). `label` is shown; `prefill` is the message sent when it's
 * activated. Every option/chip is this shape so it renders as a real keyboard-operable button
 * and composes into the next request `message` — keeping the request contract unchanged.
 */
export type Chip = { label: string; prefill: string };

/**
 * A technology/tool used in a role, with O*NET labor-market flags. `hot` and `inDemand` are
 * facts about the TOOL's market demand — never a judgement about the person (responsible-ai).
 * Pre-sorted (in-demand → hot → alpha) and capped by the data layer.
 */
export type TechnologySkill = { tool: string; hot: boolean; inDemand: boolean };

/** Expandable detail for an occupation block (State 2). All optional — degrade gracefully. */
export type OccupationDetail = {
  skills?: string[];
  knowledge?: string[];
  tasks?: string[];
  /** The role's actual tools/software. Optional; absent or empty → the Tools section is hidden. */
  technologySkills?: TechnologySkill[];
  /** F20: the role's OWN typical education (O*NET 2.D distribution), most-common first.
   *  Descriptive, not a requirement; percent/rank describe the role, not the person (responsible-ai).
   *  Optional; absent or empty → the education section is hidden. Mirrors the domain contract exactly. */
  education?: { level: string; percent: number | null; rank: number | null }[];
  preparation?: string;
};

/** One occupation card in a discovery answer (State 2). */
export type OccupationBlock = {
  title: string;
  socCode: string;
  dayToDay: string;
  whyItFits?: string;
  detail?: OccupationDetail;
  nextSteps?: Chip[];
};

/** A RIASEC-style interest area for the clarify fallback picker (State 4). */
export type InterestOption = { id: string; label: string };

/** A real, cited neighbour role — used by no_match (closest) and related (neighbours). */
export type NamedRole = { title: string; socCode: string; why: string };

export type AttributeKind = "skill" | "ability" | "workActivity";
/** What carries over in a transition (State 8). */
export type Transfer = { label: string; kind: AttributeKind };
/** A level-aware gap in a transition (State 8). */
export type Gap = { label: string; kind: AttributeKind; note?: string };
/** Typical preparation for a target role (State 8). */
export type Preparation = {
  education?: string;
  experience?: string;
  training?: string;
  jobZone?: number;
};

/** Fields on every response, whatever the branch. */
type Base = {
  /** User-facing prose. UNTRUSTED model output — render as data (markdown, never raw HTML). */
  text: string;
  /** Occupations the answer rests on; may be []. The UI shows these as citation chips. */
  citations: Citation[];
  /** O*NET titles the answer names/offers; may be []. (Lane D's coverage/groundedness graders.) */
  roles: string[];
  /** Orthogonal modifier: if "sensitive", the UI prepends a brief empathy note (State 11). */
  tone?: "sensitive" | null;
};

/**
 * The discriminated union the UI switches on. `branch` is the ONLY discriminator; an unknown
 * or unhandled branch falls back to rendering `text` + `citations` as a plain answer
 * (the graceful-degradation rule, so C can ship structure before A/B deliver rich data).
 */
export type CoachResponse =
  | (Base & { branch: "answer"; occupations: OccupationBlock[] })
  | (Base & { branch: "disambiguate"; options: Chip[] })
  | (Base & { branch: "clarify"; interestOptions?: InterestOption[] })
  | (Base & { branch: "no_match"; closestRoles: NamedRole[] })
  | (Base & { branch: "out_of_scope"; suggestions?: Chip[] })
  | (Base & { branch: "honest_limitation"; offer?: Chip[] })
  | (Base & {
      branch: "transition";
      source?: Citation;
      target: Citation;
      /** The target role's role-defining core tasks (the concrete craft, not attributes). Optional; omit → section hidden. */
      targetTasks?: string[];
      transfers: Transfer[];
      gaps: Gap[];
      preparation?: Preparation | string;
      stepFlag?: string;
    })
  | (Base & { branch: "related"; anchor: Citation; relatedRoles: NamedRole[] })
  | (Base & { branch: "guardrail"; offer?: Chip[] });

export type Branch = CoachResponse["branch"];

/** A turn in the on-screen transcript. */
export type Turn =
  | { role: "user"; content: string }
  | { role: "assistant"; response: CoachResponse };
