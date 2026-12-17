import type { TransitionAttr, TransitionProfile } from "@/lib/data/onet";
import type { AttributeKind, GapItem, TransferItem } from "./contract";

/**
 * Transition fit-scorer (ADR-0012) — a deterministic, explainable set of PURE
 * functions over O*NET records the data layer retrieved. NOT an LLM: the model
 * narrates this output, it never computes it.
 *
 * What it does:
 *  - transfer: attributes the TARGET role needs that the SOURCE role already
 *    holds at a comparable level ("what carries over").
 *  - gap: attributes the target needs that the source LACKS, or holds at a lower
 *    LEVEL (a gap of degree, not just a missing attribute) — level-aware.
 *
 * Guardrails baked in:
 *  - Scores how a ROLE lines up with another ROLE — option-fit, NEVER the person
 *    (responsible-ai 5 / N3). No aptitude, no success-likelihood, no "you have an
 *    X% match". The output is a list of grounded O*NET facts.
 *  - Deterministic + unit-testable: same inputs → same output.
 *
 * O*NET scales: importance 1–5, level 0–7. The thresholds are explicit constants
 * that Lane D's eval set can tune (ai-evaluation) — not invented per call.
 *
 * Data note: the `skills` dimension is O*NET's ESSENTIAL-skills subset (~10), not
 * the full 35-skill taxonomy; abilities (~52) and work activities (~41) are
 * complete. Source and target share the same curated set, so the comparison is
 * valid — calibrate "skill gap" as "among essential skills".
 */

const IMPORTANCE_FLOOR = 3.0; // only weigh attributes that genuinely matter to the target
const LEVEL_GAP_MIN = 1.0; //    a target level this much above the source = a gap of degree
const MAX_ITEMS = 6; //          cap each list so the UI stays readable

type Scored<T> = { item: T; importance: number };

const norm = (label: string) => label.trim().toLowerCase();

function scoreDimension(
  kind: AttributeKind,
  source: TransitionAttr[],
  target: TransitionAttr[],
): { transfers: Scored<TransferItem>[]; gaps: Scored<GapItem>[] } {
  const src = new Map(source.map((a) => [norm(a.label), a]));
  const transfers: Scored<TransferItem>[] = [];
  const gaps: Scored<GapItem>[] = [];

  for (const t of target) {
    const importance = t.importance ?? 0;
    if (importance < IMPORTANCE_FLOOR) continue; // only what the target really needs

    const s = src.get(norm(t.label));
    if (!s) {
      gaps.push({ item: { label: t.label, kind, note: "not part of your current role" }, importance });
      continue;
    }
    if (t.level != null && s.level != null && t.level - s.level >= LEVEL_GAP_MIN) {
      gaps.push({
        item: { label: t.label, kind, note: "your current role uses it at a lower level" },
        importance,
      });
    } else {
      transfers.push({ item: { label: t.label, kind }, importance });
    }
  }
  return { transfers, gaps };
}

/** Compute the transfer set and the level-aware gap set for a source → target move. */
export function scoreTransition(
  source: TransitionProfile,
  target: TransitionProfile,
): { transfers: TransferItem[]; gaps: GapItem[] } {
  const dims: [AttributeKind, TransitionAttr[], TransitionAttr[]][] = [
    ["skill", source.skills, target.skills],
    ["ability", source.abilities, target.abilities],
    ["workActivity", source.workActivities, target.workActivities],
  ];

  const transfers: Scored<TransferItem>[] = [];
  const gaps: Scored<GapItem>[] = [];
  for (const [kind, s, t] of dims) {
    const r = scoreDimension(kind, s, t);
    transfers.push(...r.transfers);
    gaps.push(...r.gaps);
  }

  // Rank by how much the attribute matters to the target, then cap for a readable list.
  const top = <T>(xs: Scored<T>[]) =>
    xs.sort((a, b) => b.importance - a.importance).slice(0, MAX_ITEMS).map((x) => x.item);

  return { transfers: top(transfers), gaps: top(gaps) };
}

/**
 * Honest flag for a large Job-Zone jump (preparation level). Returns undefined for
 * a lateral move or when either zone is unknown — the UI only shows a notable step.
 */
export function jobZoneStepFlag(
  sourceZone: number | null | undefined,
  targetZone: number | null | undefined,
): string | undefined {
  if (sourceZone == null || targetZone == null) return undefined;
  const step = targetZone - sourceZone;
  if (step >= 2) return `A notable step up in typical preparation — Job Zone ${sourceZone} to ${targetZone}.`;
  if (step <= -2) return `A step toward less formal preparation — Job Zone ${sourceZone} to ${targetZone}.`;
  return undefined;
}
