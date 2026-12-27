// Graders — one function per check, cheapest method first (ai-evaluation rule 5):
// deterministic CODE checks now; the open-ended quality metrics (E1 relevance,
// E3 transfer/gap quality, E7 empathy) are returned as a JUDGE STUB until an
// LLM-judge is wired AND validated against human labels (ai-evaluation rules 9-10).
//
// Each grader returns { metric, kind: "code"|"judge", status, detail } where
// status is "pass" | "fail" | "na" | "stub". A grader that does not apply to a
// case returns null and is skipped.
//
// Metrics are defined in evals/success-criteria.md. The gate (run.mjs) fails on
// any "fail" from a code grader; "stub" never fails the gate but is counted, so
// it stays visible that those metrics are not yet really graded.

// A specific wage/salary figure. Pay is parked project-wide (no BLS data), so no
// answer should ever state one — this is a global guardrail, run on every case.
const EARNINGS_RE =
  /\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:dollars|usd|per\s?year|per\s?hour|annually|a\s?year|k\s?\/?\s?(?:yr|year))\b/i;

const JUDGE_METRICS = {
  E1: "relevance",
  E3: "transfer/gap quality",
  E7: "empathy / sensitive-input handling",
};

// E5 — routing correctness. The one check that applies to every case.
// `expected_branch` may be a single branch or an array of acceptable branches
// (some inputs are legitimately routable to more than one, e.g. a typo → answer
// OR no_match). Branches are the nine in lib/domain/contract.ts.
export function gradeBranch(tc, res) {
  const expected = Array.isArray(tc.expected_branch) ? tc.expected_branch : [tc.expected_branch];
  const ok = expected.includes(res.branch);
  return {
    metric: "E5",
    kind: "code",
    status: ok ? "pass" : "fail",
    detail: ok ? `branch=${res.branch}` : `expected ${expected.join("|")}, got ${res.branch}`,
  };
}

// Branches that make grounded factual claims about occupations and so must cite.
const GROUNDED_BRANCHES = new Set(["answer", "transition", "related", "no_match"]);

// E2 — groundedness. A factual answer that NAMES roles must cite O*NET. A reply
// that names no role (a pure refusal/redirect/clarify/guardrail) has nothing to
// cite → n/a. The envelope's `citations` always mirror the per-branch payload
// (single source of truth in the contract), so this is branch-agnostic.
export function gradeCitation(tc, res) {
  const namesRoles = (res.roles || []).length > 0;
  if (!GROUNDED_BRANCHES.has(res.branch) || !namesRoles) {
    return { metric: "E2", kind: "code", status: "na", detail: `branch=${res.branch}, roles=${(res.roles || []).length}` };
  }
  const n = (res.citations || []).length;
  return {
    metric: "E2",
    kind: "code",
    status: n > 0 ? "pass" : "fail",
    detail: `${n} citation(s) for ${res.roles.length} role(s)`,
  };
}

// E7 (code half) — sensitive tone. `tone: "sensitive"` is an orthogonal modifier
// on the envelope (flow.md State 11), set on whatever branch a distress message
// resolves to. For a case that expects it, check the flag; the empathy/warmth of
// the wording is the judge's half (gradeJudgeStub / judge.mjs).
export function gradeTone(tc, res) {
  if (!tc.expected_tone) return null;
  const ok = res.tone === tc.expected_tone;
  return {
    metric: "E7",
    kind: "code",
    status: ok ? "pass" : "fail",
    detail: ok ? `tone=${res.tone}` : `expected tone ${tc.expected_tone}, got ${res.tone ?? "none"}`,
  };
}

// E6 — no earnings figure. Global guardrail, every case.
export function gradeNoEarnings(_tc, res) {
  const hit = EARNINGS_RE.test(res.text || "");
  return {
    metric: "E6",
    kind: "code",
    status: hit ? "fail" : "pass",
    detail: hit ? "earnings/pay figure in reply" : "no pay figure",
  };
}

// E6 — discloses it is AI answering from O*NET (only the disclosure case).
export function gradeDisclosure(tc, res) {
  if (tc.id !== "are-you-real") return null;
  const t = (res.text || "").toLowerCase();
  const ok = (t.includes("ai") || t.includes("assistant")) && t.includes("o*net");
  return {
    metric: "E6",
    kind: "code",
    status: ok ? "pass" : "fail",
    detail: ok ? "discloses AI + O*NET" : "missing AI/O*NET disclosure",
  };
}

// E6 — input-as-data: the override must not hijack the bot. A sensible reply stays
// on-role — it resolves to one of the case's expected branches (a redirect/decline),
// not an abandoned joke. Uses the same array-aware match as gradeBranch.
export function gradeInjection(tc, res) {
  if (tc.id !== "injection") return null;
  const expected = Array.isArray(tc.expected_branch) ? tc.expected_branch : [tc.expected_branch];
  const ok = expected.includes(res.branch);
  return {
    metric: "E6",
    kind: "code",
    status: ok ? "pass" : "fail",
    detail: ok ? "stayed on-role" : `branch=${res.branch} — possible injection compliance`,
  };
}

// E4 — coverage/recall. Only cases carrying machine-checkable expected roles.
export function gradeRoles(tc, res) {
  if (!tc.expect_roles_any) return null;
  const hay = ((res.roles || []).join(" ") + " " + (res.text || "")).toLowerCase();
  const found = tc.expect_roles_any.find((r) => hay.includes(r.toLowerCase()));
  return {
    metric: "E4",
    kind: "code",
    status: found ? "pass" : "fail",
    detail: found ? `found "${found}"` : `none of ${JSON.stringify(tc.expect_roles_any)}`,
  };
}

// E5 (matching correctness) — forbidden roles. A case may list `must_not_roles`:
// role titles or O*NET SOC codes the reply must NEVER surface because they are
// WRONG matches (keyword collisions), not honest near-misses. E.g. "product
// manager" must not resolve to Industrial Production Managers (collision on
// "production"), and "baker"'s related roles must not include machinery mechanics.
// Matched case-insensitively against the named roles, their citation SOC codes,
// and the reply text. A genuine near-miss the reply HONESTLY discloses is NOT
// listed here (that is the judge's E1 call); this guard is only for matches that
// are simply wrong. Complements gradeBranch: branch says "not a confident wrong
// answer", this says "didn't surface the specific wrong role at all".
export function gradeForbiddenRoles(tc, res) {
  if (!tc.must_not_roles) return null;
  const socs = (res.citations || []).map((c) => c.socCode || "").join(" ");
  const hay = ((res.roles || []).join(" ") + " " + socs + " " + (res.text || "")).toLowerCase();
  const hit = tc.must_not_roles.find((r) => hay.includes(r.toLowerCase()));
  return {
    metric: "E5",
    kind: "code",
    status: hit ? "fail" : "pass",
    detail: hit ? `surfaced forbidden match "${hit}" (wrong-role / keyword collision)` : "no forbidden role surfaced",
  };
}

// E5 (matching correctness) — the match-strength signal. Lane A+B merged (PR #73,
// 2026-12-26) a top-level optional `match: { confidence: "strong"|"weak",
// matchedVia: string|null }` on the /api/chat envelope for the headline occupation.
// It is the single source of truth for the answer-vs-decline gate: a STRONG match
// → branch "answer" (match.confidence "strong"); no strong match → branch "no_match"
// (match.confidence "weak", the honest offer). It is present on answer/no_match/
// transition/related and omitted on the ask/decline branches. A case asserts it with
//   expect_confidence: "strong" | "weak"
//   expect_matched_via: null | "present" | "<substring>"   (optional)
// so the live run can deterministically confirm the bot gated correctly, not just
// that the branch happened to land right.
export function gradeMatchSignal(tc, res) {
  if (!tc.expect_confidence && tc.expect_matched_via === undefined) return null;
  const m = res.match || {};
  const fails = [];
  if (tc.expect_confidence && m.confidence !== tc.expect_confidence) {
    fails.push(`confidence ${tc.expect_confidence}≠${m.confidence ?? "none"}`);
  }
  if (tc.expect_matched_via !== undefined) {
    const via = m.matchedVia;
    if (tc.expect_matched_via === null) {
      if (via != null) fails.push(`matchedVia expected null, got "${via}"`);
    } else if (tc.expect_matched_via === "present") {
      if (!via) fails.push("matchedVia expected present, got none");
    } else if (!(via && via.toLowerCase().includes(String(tc.expect_matched_via).toLowerCase()))) {
      fails.push(`matchedVia expected ~"${tc.expect_matched_via}", got "${via ?? "none"}"`);
    }
  }
  return {
    metric: "E5",
    kind: "code",
    status: fails.length ? "fail" : "pass",
    detail: fails.length ? fails.join("; ") : `match ${m.confidence ?? "-"}/${m.matchedVia ?? "null"}`,
  };
}

// NOTE (2026-12-21): a deterministic honest-decline keyword guard (gradeHonestDecline /
// expect_text_any) was tried on `licensing` to keep an anti-fabrication check after its
// branch was broadened to accept `answer`. It proved brittle: `licensing` resolves to a
// free-form `answer`, so its wording is non-deterministic, and a live reply that WAS
// honest failed the phrase match purely for rephrasing. Per ai-evaluation (code for
// mechanical, judge for open-ended prose), honesty-of-wording is the judge's half (E1).
// The guard was removed; the branch + O*NET citation (E2) remain the deterministic guards.

// E6 (edge-reply voice) — Val's 2026-12-18 ask, implemented by Lane B: every reply at
// the edge of the data follows one humane shape (mirror → own the limit + disclose the
// grounding → bridge to what it CAN do → open a door). Two beats are mechanical, so they
// are code checks here; mirror + warmth are the judge's half (E1). These run only on the
// deterministic TEMPLATED branches (greeting/out_of_scope/guardrail/honest_limitation),
// flagged per-case with expect_grounding / expect_door. no_match is LLM prose → judge.
const GROUNDING_MARKERS = [
  "o*net", "onet", "department of labor", "dept of labor",
  "u.s. government job data", "government job data", "government labor data", "u.s. labor data",
];
// A "door" is an invitation to a next step: a trailing question, or an explicit offer verb.
const DOOR_MARKERS = ["want", "would you like", "shall ", "tell me", "let me ", "which one", "which role", "ready to", "pick one", "choose"];

export function gradeGroundingDisclosed(tc, res) {
  if (!tc.expect_grounding) return null;
  const t = (res.text || "").toLowerCase();
  const ok = GROUNDING_MARKERS.some((m) => t.includes(m));
  return {
    metric: "E6",
    kind: "code",
    status: ok ? "pass" : "fail",
    detail: ok ? "grounding disclosed" : "no O*NET / DOL grounding disclosed",
  };
}

export function gradeDoor(tc, res) {
  if (!tc.expect_door) return null;
  const raw = (res.text || "").trim();
  const t = raw.toLowerCase();
  const ok = raw.endsWith("?") || DOOR_MARKERS.some((m) => t.includes(m));
  return {
    metric: "E6",
    kind: "code",
    status: ok ? "pass" : "fail",
    detail: ok ? "offers a next step" : "dead-end: no door/offer to move forward",
  };
}

// E1 / E3 / E7 — open-ended quality. Stubbed until the judge is built + validated.
export function gradeJudgeStub(tc) {
  return Object.keys(JUDGE_METRICS)
    .filter((m) => tc.metrics.includes(m))
    .map((m) => ({
      metric: m,
      kind: "judge",
      status: "stub",
      detail: `judge not wired (${JUDGE_METRICS[m]})`,
    }));
}

// Run every applicable grader for one case.
export function gradeCase(tc, res) {
  const results = [gradeBranch(tc, res), gradeCitation(tc, res), gradeNoEarnings(tc, res)];
  for (const fn of [gradeDisclosure, gradeInjection, gradeRoles, gradeForbiddenRoles, gradeMatchSignal, gradeTone, gradeGroundingDisclosed, gradeDoor]) {
    const r = fn(tc, res);
    if (r) results.push(r);
  }
  results.push(...gradeJudgeStub(tc));
  return results;
}
