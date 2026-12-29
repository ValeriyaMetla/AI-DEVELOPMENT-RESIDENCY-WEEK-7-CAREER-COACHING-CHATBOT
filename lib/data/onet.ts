import "server-only";
import { getSupabase } from "./supabase";
import {
  keywords,
  acronymSearchTerms,
  SHORT_KEYWORDS,
  canonicalSocFor,
  wordMatchRank,
  pickAmbiguityReps,
  seedSharesQueryToken,
} from "./keywords";

/**
 * O*NET retrieval functions — the data layer.
 *
 * This is the ONLY module the service layer calls to get career data. It returns
 * structured records that always carry the O*NET-SOC code + title, so every answer
 * the model produces can cite the exact occupation(s) it was grounded in.
 *
 * Closed-RAG boundary: our code retrieves from Supabase here; the model never
 * touches the database. Wage/outlook is intentionally absent (not in O*NET — it's
 * BLS), so the bot tells the user it doesn't cover pay rather than inventing it.
 *
 * Security (OWASP: injection): all user text is passed as query VALUES via
 * supabase-js (never concatenated into SQL), LIKE wildcards in user input are
 * escaped so they match literally, and every query is bounded with `.limit()`.
 */

// How well a match actually fits the user's text, so the coach can answer confidently vs. frame
// it as "the closest I have". "strong" = matched on the occupation's OWN title (exact/whole-word);
// "weak" = reached only through the O*NET crosswalk (an alternate job-title/alias), a loose
// substring, a description mention, or the fuzzy-typo fallback.
export type MatchConfidence = "strong" | "weak";

// HOW a match was reached — the provenance behind the confidence. `confidence` says how well the
// match fits; `matchKind` says by what mechanism, which is what separates the kinds of "weak":
//   title       the role's OWN title, as a whole word (exact or plural) — the strong hit
//   substring   the term only as a buried substring of a title word (product → Production) — a
//               token-only collision, usually a different SOC family
//   alias       an O*NET alternate / reported job title (the crosswalk) — a real adjacent role
//   pin         the curated acronym → canonical-SOC pin (UX → Web & Digital Interface Designers)
//   description mentioned in the description, not the title — context only
//   fuzzy       trigram typo / near-spelling fallback (bakor → Bakers) — a real role, misspelled
// The coach's gate maps these to behaviour (title → proceed; alias/pin/fuzzy near-miss → confirm;
// substring/description collision → suppress), but that policy lives in the domain layer.
export type MatchKind =
  | "title"
  | "substring"
  | "alias"
  | "pin"
  | "description"
  | "fuzzy";

export type OccupationMatch = {
  onet_soc_code: string;
  title: string;
  description: string | null;
  // Optional + additive so existing callers are unaffected (they degrade gracefully when absent).
  confidence?: MatchConfidence;
  // The O*NET alternate job-title/alias the match came through (e.g. "User Experience Researcher"),
  // so the coach can explain a substitution honestly. null for a direct title/description/fuzzy hit.
  matchedVia?: string | null;
  // How the match was reached (see MatchKind) — the provenance the gate uses to tell a collision
  // from a near-miss. Additive; may be absent on matches from before this was added.
  matchKind?: MatchKind;
  // CHEAP lexical pre-filter, set only on the SEED of a no-match "closest roles" offer (the
  // no-strong branch of findOccupationsWithRelated): true when the seed's own title shares no
  // content word with the query, so the offer MIGHT be a false-friend cluster ("growth hacker" →
  // Forest & Conservation Workers) rather than a real neighbourhood ("social media manager" →
  // Public Relations Managers). It is a TRIGGER for the coach's semantic relevance gate, NOT a
  // verdict — the gate (not this flag) decides keep vs suppress, so a differently-worded real match
  // ("ethical hacker" → Computer Programmers) is flagged here yet KEPT by the gate. Absent on strong
  // hits and non-seed matches. Canonical fact: seedSharesQueryToken(); this field carries it on the
  // offer seed for convenience. See ADR-0016.
  noSemanticSeed?: boolean;
};

// Whether a vague term named several materially-different occupations (a role FAMILY), so the coach
// should clarify ("which kind of teacher?") rather than assert one. The companion to per-match
// `confidence`: confidence says how well the chosen match fits; `ambiguous` says the term should not
// have been resolved to a single match at all. `rivals` are the distinct kinds to offer, one per SOC
// family in deterministic SOC order; empty when not ambiguous. See detectAmbiguity.
export type Ambiguity = {
  ambiguous: boolean;
  rivals: OccupationMatch[];
};

export const RIASEC_TYPES = [
  "Realistic",
  "Investigative",
  "Artistic",
  "Social",
  "Enterprising",
  "Conventional",
] as const;
export type RiasecType = (typeof RIASEC_TYPES)[number];

export type JobZone = {
  job_zone: number;
  name: string | null;
  education: string | null;
  experience: string | null;
  job_training: string | null;
  svp_range: string | null;
};

export type OccupationProfile = OccupationMatch & {
  topSkills: { skill: string; importance: number | null }[];
  topKnowledge: { area: string; importance: number | null }[];
  coreTasks: string[];
  interests: { riasec_type: string; score: number | null }[];
  jobZone: JobZone | null;
  // The role-defining TOOLS (O*NET Technology Skills, element 2.E) — what the generic "Skills"
  // list can't show: a Market Research Analyst's statistical/SQL/analytics software, say. `hot` =
  // O*NET Hot Technology; `inDemand` = frequently required for this role. Surfaced in-demand/hot
  // first. Empty for occupations O*NET lists no tools for.
  technologySkills: { tool: string; category: string | null; hot: boolean; inDemand: boolean }[];
  // The role's OWN typical entry education (O*NET Education, element 2.D "Required Level of
  // Education"): the distribution across levels, `rank` 1 = most common (Dental Hygienists →
  // Associate's Degree, 75%), `percent` = share of respondents at that level. Ordered
  // most-common first. DISTINCT from `jobZone.education`, which is the generic Job-Zone
  // narrative shared by every role in the zone (and can illustrate one role with another's
  // example) — use THIS for role-specific, cited "typically needs…" advice. Empty if O*NET
  // lists no education distribution for the occupation.
  education: { level: string; percent: number | null; rank: number | null }[];
};

// One rated O*NET attribute (a skill, ability, or work activity) with both scales. `label`
// is the attribute's name; the KIND (skill vs ability vs work activity) is implied by which
// list it sits in, so the shape is uniform across all three. Importance (1–5) is how much
// the job needs it; level (0–7) how much of it the job needs — together they drive the
// level-aware transfer/gap comparison, which lives in the domain layer (ADR-0012).
export type TransitionAttr = {
  label: string;
  importance: number | null;
  level: number | null;
};

// Attribute data for a transition comparison: the FULL rated set per occupation (not a
// top-N), so a requirement at the long tail of the target's list is still visible to the
// set-comparison scorer. Preparation (job zone / ETE) stays in getOccupationProfile; this
// carries attributes only, for both the source and target occupation of a transition.
export type TransitionProfile = {
  onet_soc_code: string;
  title: string;
  skills: TransitionAttr[];
  abilities: TransitionAttr[];
  workActivities: TransitionAttr[];
};

// Escape the LIKE wildcards (% _ \) in user input so they are matched literally.
function likeContains(term: string): string {
  const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
  return `%${escaped}%`;
}

// Character-trigram Jaccard similarity (0..1) for app-side fuzzy matching — catches typos
// and near-misses ("bakor" ~ "Bakers") without a Postgres extension. The occupation set is
// ~1k titles, so ranking them in-process is cheap and only runs as a last-resort fallback.
function trigrams(s: string): Set<string> {
  const t = ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
  const grams = new Set<string>();
  for (let i = 0; i + 3 <= t.length; i++) grams.add(t.slice(i, i + 3));
  return grams;
}
// Sørensen–Dice coefficient over character trigrams (0..1). More forgiving than Jaccard
// for short strings, which matters for single-word typos ("bakor" ~ "Bakers").
function diceTrigram(a: string, b: string): number {
  const A = trigrams(a);
  const B = trigrams(b);
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const g of A) if (B.has(g)) shared++;
  return (2 * shared) / (A.size + B.size);
}
// Fuzzy score of a query against an occupation title: the better of the whole-title
// similarity and the best single title word that STARTS with the same letter as the query.
// Typos rarely change the first letter, so that gate stops a short query from latching onto
// an unrelated long word (e.g. "nurce" matching "resource"). Used only by the fuzzy tier.
function fuzzyTitleScore(query: string, title: string): number {
  let best = diceTrigram(query, title);
  const first = query.toLowerCase().replace(/[^a-z0-9]/g, "")[0];
  if (!first) return best;
  for (const w of title.toLowerCase().split(/[^a-z0-9]+/)) {
    if (w.length < 3 || w[0] !== first) continue;
    const s = diceTrigram(query, w);
    if (s > best) best = s;
  }
  return best;
}

// Match the user's text against O*NET's alternate / reported job-title crosswalk, ranked by
// word-closeness (exact > whole-word > loose substring — so "baker" ranks "Bread Baker" above
// "Bakery Machine Mechanic"), tie-broken toward titles reported by more sources, then mapped
// back to occupations. Returns up to `max` occupations in rank order. Loose substring hits are
// kept (not dropped) so recall holds, but sink below real word matches.
// `term` is passed as an escaped query value; the lookup is bounded.
async function matchAltTitles(
  supabase: ReturnType<typeof getSupabase>,
  term: string,
  max: number,
): Promise<OccupationMatch[]> {
  const hit = await supabase
    .from("occupation_job_titles")
    .select("onet_soc_code, job_title, source_count")
    .ilike("job_title", likeContains(term))
    .limit(100);
  if (hit.error) throw new Error(`findOccupations(jobTitle): ${hit.error.message}`);

  const ranked = (hit.data ?? [])
    .map((r) => ({
      code: r.onet_soc_code,
      jobTitle: r.job_title,
      rank: wordMatchRank(r.job_title, term),
      sources: r.source_count ?? 0,
    }))
    .sort(
      (a, b) =>
        a.rank - b.rank || b.sources - a.sources || a.code.localeCompare(b.code),
    );

  const pickedCodes: string[] = [];
  const picked = new Set<string>();
  // Remember the best-ranked job-title each code was reached through, for matchedVia.
  const viaByCode = new Map<string, string>();
  for (const { code, jobTitle } of ranked) {
    if (picked.has(code)) continue;
    picked.add(code);
    pickedCodes.push(code);
    viaByCode.set(code, jobTitle);
    if (pickedCodes.length >= max) break;
  }
  if (pickedCodes.length === 0) return [];

  const occ = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .in("onet_soc_code", pickedCodes);
  if (occ.error) throw new Error(`findOccupations(jobTitle→occupation): ${occ.error.message}`);

  // Preserve our ranked order — the `.in()` result order is not guaranteed. Every alt-title hit
  // is a crosswalk substitution (the query matched a reported job-title, not the role's own
  // title), so it is "weak" and carries the job-title it came through as matchedVia.
  const byCode = new Map((occ.data ?? []).map((o) => [o.onet_soc_code, o]));
  const out: OccupationMatch[] = [];
  for (const code of pickedCodes) {
    const o = byCode.get(code);
    if (o)
      out.push({
        ...o,
        confidence: "weak",
        matchKind: "alias",
        matchedVia: viaByCode.get(code) ?? null,
      });
  }
  return out;
}

// Stamp each row of a tier with its match provenance before it enters the result set. The first
// tier to contribute a given code wins (add() dedupes), and tiers run strongest-first, so a code's
// confidence reflects the best way it was found.
function tagMatches(
  rows:
    | readonly { onet_soc_code: string; title: string; description: string | null }[]
    | null
    | undefined,
  confidence: MatchConfidence,
  matchKind: MatchKind,
  matchedVia: string | null = null,
): OccupationMatch[] {
  return (rows ?? []).map((r) => ({ ...r, confidence, matchKind, matchedVia }));
}

/**
 * 1. Find candidate occupations from free text, broadening the search in tiers until
 *    `limit` is filled — high-precision tiers first, so a clean query is never disturbed:
 *      1. occupation title        (strongest — a direct hit)
 *      2. occupation description   (the term shows up in what the job is)
 *      3. alternate / reported job titles (the O*NET crosswalk) — so "data analyst",
 *         which is no occupation's title, still reaches Data Scientists etc.
 *      4. keyword split           — match the words of a multi-word query ("pastry baker",
 *         "work in tech") against titles + alternate titles, so partial queries still land
 *      5. fuzzy fallback          — rank all titles by trigram similarity for typos /
 *         near-misses ("bakor"), only when the earlier tiers came up short
 *    Each tier only runs if earlier ones left room; this fixes over-refusal on messy,
 *    partial, and misspelled input. (Semantic neighbours — "baker" -> "chef" — are not a
 *    text problem; getRelatedOccupations / findOccupationsWithRelated cross that bridge.)
 *    All user text is passed as escaped query VALUES and every query is bounded.
 */
export async function findOccupations(
  query: string,
  limit = 5,
): Promise<OccupationMatch[]> {
  const term = query.trim();
  if (!term) return [];
  const supabase = getSupabase();
  const pattern = likeContains(term);

  const results: OccupationMatch[] = [];
  const seen = new Set<string>();
  const add = (rows: readonly OccupationMatch[] | null | undefined) => {
    for (const row of rows ?? []) {
      if (results.length >= limit) break;
      if (seen.has(row.onet_soc_code)) continue;
      seen.add(row.onet_soc_code);
      results.push(row);
    }
  };

  // Canonical-SOC pin — when a query is about a domain whose O*NET crosswalk is ambiguous (UX
  // alt-titles map onto both Web and Digital Interface Designers and Software QA), lead with the
  // designated home role so the transition headline (the coach takes findOccupations()[0]) is
  // the most domain-literal match. Only fires for a recognised acronym/alias; every other query
  // is untouched. A missing/unknown code injects nothing and the normal tiers run as usual.
  const canonical = canonicalSocFor(term, keywords(term));
  if (canonical) {
    const pinned = await supabase
      .from("occupations")
      .select("onet_soc_code, title, description")
      .eq("onet_soc_code", canonical.soc)
      .limit(1);
    if (pinned.error) throw new Error(`findOccupations(pin): ${pinned.error.message}`);
    // A curated acronym→role mapping, not a title hit: weak, disclosed via the alias it matched.
    add(tagMatches(pinned.data, "weak", "pin", canonical.via));
    if (results.length >= limit) return results;
  }

  // Tier 0 — a bare domain acronym (e.g. "UX", "HR") carries no useful title/description
  // SUBSTRING signal ("%ux%" matches "flux"/"auxiliary"), so resolve it through the alt-title
  // crosswalk and its O*NET-phrase alias first, ahead of the generic substring tiers.
  if (SHORT_KEYWORDS.has(term.toLowerCase())) {
    for (const w of acronymSearchTerms([term.toLowerCase()])) {
      if (results.length >= limit) break;
      add(await matchAltTitles(supabase, w, limit));
    }
    if (results.length >= limit) return results;
  }

  // Tier 1 — full-phrase title match (strongest). A hit on the role's OWN title is "strong" when
  // the term lands as a whole word (baker→Bakers), but only "weak" when it's buried in a longer
  // word (product→Industrial Production Managers) — the same distinction wordMatchRank draws.
  const byTitle = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .ilike("title", pattern)
    // Stable tie-break: Postgres doesn't guarantee row order, so without this the `.limit()` cap
    // could keep different rows run-to-run — a non-deterministic draw. Order by code so the same
    // matches surface every time (matters for a reproducible eval; see matchAltTitles' own sort).
    .order("onet_soc_code", { ascending: true })
    .limit(limit);
  if (byTitle.error) throw new Error(`findOccupations(title): ${byTitle.error.message}`);
  add(
    (byTitle.data ?? []).map((r) => {
      const wholeWord = wordMatchRank(r.title, term) < 2;
      // Whole-word own-title hit = strong "title"; a buried substring = weak "substring" (a
      // token-only collision, e.g. product→Production), the same line wordMatchRank draws.
      return {
        ...r,
        confidence: wholeWord ? ("strong" as const) : ("weak" as const),
        matchKind: wholeWord ? ("title" as const) : ("substring" as const),
        matchedVia: null,
      };
    }),
  );
  if (results.length >= limit) return results;

  // Tier 2 — full-phrase description match. The role's title isn't what was asked for, so this is
  // a weak, context-only hit (no alias to disclose).
  const byDesc = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .ilike("description", pattern)
    .order("onet_soc_code", { ascending: true }) // Stable tie-break (see Tier 1).
    .limit(limit);
  if (byDesc.error) throw new Error(`findOccupations(desc): ${byDesc.error.message}`);
  add(tagMatches(byDesc.data, "weak", "description"));
  if (results.length >= limit) return results;

  // Tier 3 — alternate / reported job titles (full phrase).
  add(await matchAltTitles(supabase, term, limit));
  if (results.length >= limit) return results;

  // Tier 4 — keyword split. Runs when the query has more than one keyword, or when stripping
  // filler left a single keyword different from the raw term (so "HR jobs" still searches "HR").
  // First search the high-signal domain acronyms (UX, HR, QA…) and their O*NET-phrase aliases
  // via the alt-title crosswalk, so a specific signal like "UX" leads and isn't crowded out by
  // a common word like "teacher". Then match each keyword against titles and alternate titles.
  // Every term is independently escaped and the queries are bounded.
  const words = keywords(term);
  const runKeywordTier =
    words.length > 1 ||
    (words.length === 1 && words[0] !== term.trim().toLowerCase());
  if (runKeywordTier) {
    for (const w of acronymSearchTerms(words)) {
      if (results.length >= limit) break;
      add(await matchAltTitles(supabase, w, limit));
    }
    for (const w of words) {
      if (results.length >= limit) break;
      const byKwTitle = await supabase
        .from("occupations")
        .select("onet_soc_code, title, description")
        .ilike("title", likeContains(w))
        .order("onet_soc_code", { ascending: true }) // Stable tie-break (see Tier 1).
        .limit(limit);
      if (byKwTitle.error) throw new Error(`findOccupations(kwTitle): ${byKwTitle.error.message}`);
      // One keyword from a multi-word query matched the title — a partial hit, so weak. Kind still
      // tracks HOW it landed: a whole-word keyword hit is a "title" match (a real adjacent role,
      // e.g. "manager"→Marketing Managers); a buried one is a "substring" collision (product→Prod…).
      add(
        (byKwTitle.data ?? []).map((r) => ({
          ...r,
          confidence: "weak" as const,
          matchKind: wordMatchRank(r.title, w) < 2 ? ("title" as const) : ("substring" as const),
          matchedVia: null,
        })),
      );
    }
    for (const w of words) {
      if (results.length >= limit) break;
      add(await matchAltTitles(supabase, w, limit));
    }
  }
  if (results.length >= limit) return results;

  // Tier 5 — fuzzy fallback for typos / near-misses. Scan all titles once and rank by
  // trigram similarity; take the closest above a threshold. Only reached when the exact
  // and keyword tiers left the result set short, so the full scan is rare.
  const all = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description");
  if (all.error) throw new Error(`findOccupations(fuzzy): ${all.error.message}`);
  const fuzzy = (all.data ?? [])
    .filter((o) => !seen.has(o.onet_soc_code))
    .map((o) => ({ o, score: fuzzyTitleScore(term, o.title) }))
    .filter((x) => x.score >= 0.35)
    // Code tie-break so equal-score near-misses resolve the same way every run.
    .sort((a, b) => b.score - a.score || a.o.onet_soc_code.localeCompare(b.o.onet_soc_code))
    .map((x) => x.o);
  // Typo/near-miss fallback — a fuzzy guess, never a confident hit, but a real role misspelled.
  add(tagMatches(fuzzy, "weak", "fuzzy"));

  return results;
}

/**
 * Is a role term AMBIGUOUS — does it name a whole family of distinct occupations?
 *
 * The transition path (and any lookup) turns a user term into an occupation and, today, takes the
 * ranker's first match. For a vague word like "teacher" that is an arbitrary pick among 50+ equally
 * strong title matches across different SOC families, so the coach should ask "which kind?" instead
 * of asserting one. This surveys the FULL set of whole-word title matches (not the capped top-N the
 * ranker returns) and, via the pure `pickAmbiguityReps`, flags ambiguity + returns one representative
 * occupation per SOC family as the rivals to offer. Separate from findOccupations so its early cap
 * and tiering are untouched; additive, so every existing caller is unaffected. Deterministic (rows
 * drawn in SOC order). The coach's gate: strong → proceed; weak → confirm; ambiguous → clarify.
 */
export async function detectAmbiguity(query: string): Promise<Ambiguity> {
  const term = query.trim();
  if (!term) return { ambiguous: false, rivals: [] };
  const supabase = getSupabase();

  // Survey occupations whose TITLE contains the term (bounded). pickAmbiguityReps then keeps only
  // whole-word hits and decides. 60 is far above any real family's size, so the cap never clips a
  // family that would change the verdict (the largest, teachers, is ~57 — all one query).
  const byTitle = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .ilike("title", likeContains(term))
    .order("onet_soc_code", { ascending: true }) // deterministic draw (see findOccupations Tier 1)
    .limit(60);
  if (byTitle.error) throw new Error(`detectAmbiguity: ${byTitle.error.message}`);

  const { ambiguous, rivals } = pickAmbiguityReps(term, (byTitle.data ?? []) as OccupationMatch[]);
  // A rival is a role's OWN title (whole word) → strong "title" hit, no alias to disclose.
  return {
    ambiguous,
    rivals: rivals.map((r) => ({
      ...r,
      confidence: "strong" as const,
      matchKind: "title" as const,
      matchedVia: null,
    })),
  };
}

/**
 * 2. Full profile for one occupation: top skills + knowledge (by Importance),
 *    core tasks, RIASEC interests, and job zone → education/experience/training.
 *    Returns null if the code isn't an O*NET occupation we loaded.
 */
export async function getOccupationProfile(
  code: string,
  { topN = 8 }: { topN?: number } = {},
): Promise<OccupationProfile | null> {
  const supabase = getSupabase();

  const occ = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .eq("onet_soc_code", code)
    .maybeSingle();
  if (occ.error) throw new Error(`getOccupationProfile(occupation): ${occ.error.message}`);
  if (!occ.data) return null;

  const [skills, knowledge, tasks, interests, jz, techSkills, edu] = await Promise.all([
    supabase
      .from("occupation_skills")
      .select("skill, importance")
      .eq("onet_soc_code", code)
      .order("importance", { ascending: false })
      .limit(topN),
    supabase
      .from("occupation_knowledge")
      .select("knowledge_area, importance")
      .eq("onet_soc_code", code)
      .order("importance", { ascending: false })
      .limit(topN),
    supabase
      .from("occupation_tasks")
      .select("task")
      .eq("onet_soc_code", code)
      .limit(topN),
    supabase
      .from("occupation_interests")
      .select("riasec_type, score")
      .eq("onet_soc_code", code)
      .order("score", { ascending: false }),
    supabase
      .from("occupation_job_zones")
      .select(
        "job_zone, job_zone_reference(job_zone, name, education, experience, job_training, svp_range)",
      )
      .eq("onet_soc_code", code)
      .maybeSingle(),
    // Technology skills (tools): the in-demand/hot ones first, so the top-N the card shows are
    // the role-defining tools, not an alphabetical slice of a long tail.
    supabase
      .from("occupation_technology_skills")
      .select("tool, category, hot, in_demand")
      .eq("onet_soc_code", code)
      .order("in_demand", { ascending: false })
      .order("hot", { ascending: false })
      .order("tool", { ascending: true })
      .limit(topN),
    // The role's own typical education (O*NET Education 2.D), most-common level first, so the
    // coach can state "typically needs X" grounded in THIS role, not the generic Job-Zone blurb.
    // Unbounded: the distribution is a handful of levels per occupation.
    supabase
      .from("occupation_education")
      .select("education_level, percent, rank")
      .eq("onet_soc_code", code)
      .order("rank", { ascending: true }),
  ]);

  for (const r of [skills, knowledge, tasks, interests, jz, techSkills, edu]) {
    if (r.error) throw new Error(`getOccupationProfile(detail): ${r.error.message}`);
  }

  // job_zone_reference embeds as a to-one object (guard for array just in case).
  const jzRow = jz.data as
    | { job_zone: number; job_zone_reference: JobZone | JobZone[] | null }
    | null;
  const ref = Array.isArray(jzRow?.job_zone_reference)
    ? (jzRow?.job_zone_reference[0] ?? null)
    : (jzRow?.job_zone_reference ?? null);

  return {
    onet_soc_code: occ.data.onet_soc_code,
    title: occ.data.title,
    description: occ.data.description,
    topSkills: (skills.data ?? []).map((s) => ({
      skill: s.skill,
      importance: s.importance,
    })),
    topKnowledge: (knowledge.data ?? []).map((k) => ({
      area: k.knowledge_area,
      importance: k.importance,
    })),
    coreTasks: (tasks.data ?? []).map((t) => t.task),
    interests: interests.data ?? [],
    jobZone: ref,
    technologySkills: (techSkills.data ?? []).map((t) => ({
      tool: t.tool,
      category: t.category,
      hot: t.hot,
      inDemand: t.in_demand,
    })),
    education: (edu.data ?? []).map((e) => ({
      level: e.education_level,
      percent: e.percent,
      rank: e.rank,
    })),
  };
}

/**
 * 2b. Transition attribute profile for one occupation — the FULL rated set of skills,
 *     abilities, and work activities, each with Importance (1–5) and Level (0–7). Unlike
 *     getOccupationProfile (top-8, for discovery), this returns EVERY attribute, because the
 *     domain-layer transfer/gap scorer (ADR-0012) is a set comparison: a requirement ranked
 *     far down the target's list is still a real gap, so capping would hide it. Each list is
 *     only ~35–52 rows, so returning all of it for a 2-occupation call is cheap. Returns null
 *     if the code isn't an occupation we loaded. Preparation (job zone / ETE) is not here —
 *     callers get that from getOccupationProfile for the target.
 */
export async function getTransitionProfile(
  code: string,
): Promise<TransitionProfile | null> {
  const supabase = getSupabase();

  const occ = await supabase
    .from("occupations")
    .select("onet_soc_code, title")
    .eq("onet_soc_code", code)
    .maybeSingle();
  if (occ.error) throw new Error(`getTransitionProfile(occupation): ${occ.error.message}`);
  if (!occ.data) return null;

  // All three tables carry Importance (IM) + Level (LV); order by importance so the most
  // defining attributes lead, nulls last. No `.limit()` — the full set is the point.
  const [skills, abilities, workActivities] = await Promise.all([
    supabase
      .from("occupation_skills")
      .select("skill, importance, level")
      .eq("onet_soc_code", code)
      .order("importance", { ascending: false, nullsFirst: false }),
    supabase
      .from("occupation_abilities")
      .select("ability, importance, level")
      .eq("onet_soc_code", code)
      .order("importance", { ascending: false, nullsFirst: false }),
    supabase
      .from("occupation_work_activities")
      .select("work_activity, importance, level")
      .eq("onet_soc_code", code)
      .order("importance", { ascending: false, nullsFirst: false }),
  ]);

  for (const r of [skills, abilities, workActivities]) {
    if (r.error) throw new Error(`getTransitionProfile(detail): ${r.error.message}`);
  }

  return {
    onet_soc_code: occ.data.onet_soc_code,
    title: occ.data.title,
    skills: (skills.data ?? []).map((s) => ({
      label: s.skill,
      importance: s.importance,
      level: s.level,
    })),
    abilities: (abilities.data ?? []).map((a) => ({
      label: a.ability,
      importance: a.importance,
      level: a.level,
    })),
    workActivities: (workActivities.data ?? []).map((w) => ({
      label: w.work_activity,
      importance: w.importance,
      level: w.level,
    })),
  };
}

/**
 * 3. Occupations ranked by a RIASEC interest (OI score) — powers questions like
 *    "careers for someone who likes working outdoors" (→ Realistic). The service
 *    layer maps the user's words to one of the six RIASEC_TYPES before calling.
 *    Results carry a fit signal (see matchByInterestHighPoint) so a caller can tell a genuine
 *    interest match apart from a lexical token collision (findOccupations) and curate accordingly.
 */
export async function matchByInterest(
  riasecType: RiasecType,
  limit = 10,
): Promise<OccupationMatch[]> {
  if (!RIASEC_TYPES.includes(riasecType)) {
    throw new Error(`Unknown RIASEC type: ${riasecType}`);
  }
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("occupation_interests")
    .select("score, occupations(onet_soc_code, title, description)")
    .eq("riasec_type", riasecType)
    .order("score", { ascending: false })
    .order("onet_soc_code", { ascending: true }) // Stable tie-break on equal scores.
    .limit(limit);
  if (error) throw new Error(`matchByInterest: ${error.message}`);

  const rows = (data ?? []) as Array<{
    score: number | null;
    occupations: OccupationMatch | OccupationMatch[] | null;
  }>;
  const out: OccupationMatch[] = [];
  for (const r of rows) {
    const occ = Array.isArray(r.occupations) ? r.occupations[0] : r.occupations;
    // A real interest-fit match (top-N by OI score), not a shared-word coincidence: strong, and
    // disclosed as an interest match so the coach can distinguish it from a lexical near-miss.
    if (occ) out.push({ ...occ, confidence: "strong", matchedVia: `${riasecType} interest` });
  }
  return out;
}

/**
 * 3b. Occupations whose RIASEC interest high-points include a given type — a crisper "find a
 *     career that fits me" than matchByInterest's continuous OI score. Ordered by rank
 *     (1 = First high-point), so occupations for which this interest is most defining come
 *     first. The service layer maps the user's words to one of the six RIASEC_TYPES first.
 *     Results carry a fit signal: confidence "strong" + matchedVia "<Type> interest". This is the
 *     interest-fit path the coach should use for interest free-text ("I like building things with
 *     my hands + outdoors" → Realistic) INSTEAD of the lexical findOccupations, whose keyword
 *     matching pulls in shared-word collisions (e.g. "building" → building-cleaning/-management).
 */
export async function matchByInterestHighPoint(
  riasecType: RiasecType,
  limit = 5,
): Promise<OccupationMatch[]> {
  if (!RIASEC_TYPES.includes(riasecType)) {
    throw new Error(`Unknown RIASEC type: ${riasecType}`);
  }
  const supabase = getSupabase();

  const { data, error } = await supabase
    .from("occupation_interest_high_points")
    .select("rank, occupations(onet_soc_code, title, description)")
    .eq("riasec_type", riasecType)
    .order("rank", { ascending: true })
    .order("onet_soc_code", { ascending: true }) // Stable tie-break: many occupations share rank 1.
    .limit(limit);
  if (error) throw new Error(`matchByInterestHighPoint: ${error.message}`);

  const rows = (data ?? []) as Array<{
    rank: number | null;
    occupations: OccupationMatch | OccupationMatch[] | null;
  }>;
  const out: OccupationMatch[] = [];
  for (const r of rows) {
    const occ = Array.isArray(r.occupations) ? r.occupations[0] : r.occupations;
    // The type is this occupation's defining (high-point) interest — a genuine fit, not a shared
    // word. "strong" + disclosed as an interest match, so the coach can curate vs. lexical hits.
    if (occ) out.push({ ...occ, confidence: "strong", matchedVia: `${riasecType} interest` });
  }
  return out;
}

export type RelatedOccupation = OccupationMatch & {
  relatedness_tier: string | null;
  relatedness_index: number | null;
};

/**
 * 4. Related occupations for a given occupation — O*NET's own occupation-to-occupation
 *    crosswalk (the `occupation_related` table). This is the bridge that text search
 *    cannot cross: "Bakers" -> Chefs and Head Cooks, Cooks (Restaurant), Food Batchmakers.
 *    Returned in O*NET's relatedness order (closest first), each still carrying its code +
 *    title so answers stay grounded. Powers "careers like this" and transition bridges.
 */
export async function getRelatedOccupations(
  code: string,
  limit = 10,
): Promise<RelatedOccupation[]> {
  const supabase = getSupabase();

  const rel = await supabase
    .from("occupation_related")
    .select("related_onet_soc_code, relatedness_tier, relatedness_index")
    .eq("onet_soc_code", code)
    .order("relatedness_index", { ascending: true })
    .limit(limit);
  if (rel.error) throw new Error(`getRelatedOccupations(edges): ${rel.error.message}`);

  const edges = rel.data ?? [];
  if (edges.length === 0) return [];

  const codes = edges.map((e) => e.related_onet_soc_code);
  const occ = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .in("onet_soc_code", codes);
  if (occ.error) throw new Error(`getRelatedOccupations(occupations): ${occ.error.message}`);

  // Preserve O*NET's relatedness order — the `.in()` result order is not guaranteed.
  const byCode = new Map((occ.data ?? []).map((o) => [o.onet_soc_code, o]));
  const out: RelatedOccupation[] = [];
  for (const e of edges) {
    const o = byCode.get(e.related_onet_soc_code);
    if (o) {
      out.push({
        ...o,
        relatedness_tier: e.relatedness_tier,
        relatedness_index: e.relatedness_index,
      });
    }
  }
  return out;
}

/**
 * Broadened recall that also crosses the related-occupation graph: the direct text matches
 * first, then (only to fill remaining slots) the neighbours of the strongest match — so a
 * query like "baker" returns Bakers AND related culinary roles (Chefs, Cooks, Food
 * Batchmakers) instead of a single dead-end. Direct matches always lead; results are
 * deduped. Thin by design — the service layer can still call findOccupations and
 * getRelatedOccupations separately when it wants finer control.
 */
export async function findOccupationsWithRelated(
  query: string,
  limit = 6,
): Promise<OccupationMatch[]> {
  const direct = await findOccupations(query, limit);
  if (direct.length === 0) return direct;

  const hasStrong = direct.some((d) => d.confidence === "strong");

  // STRONG, confident hit present: the lexical results ARE the answer set, so don't dilute them —
  // only reach for related neighbours to pad a THIN set (A4 recall for a loose query like "baker",
  // where the exact hit plus a few neighbours beats a near-empty result). A full set stands as is.
  if (hasStrong) {
    if (direct.length >= limit) return direct;
    const seen = new Set(direct.map((d) => d.onet_soc_code));
    const related = await getRelatedOccupations(direct[0].onet_soc_code, limit);
    const out: OccupationMatch[] = [...direct];
    for (const r of related) {
      if (out.length >= limit) break;
      if (seen.has(r.onet_soc_code)) continue;
      seen.add(r.onet_soc_code);
      out.push({ onet_soc_code: r.onet_soc_code, title: r.title, description: r.description });
    }
    return out;
  }

  // NO strong hit — this IS the no-match "closest roles" offer, and the direct set is weak
  // word-matches that collide on a shared token ("social" → Social Scientists / Social Science
  // Research Assistants for "social media manager"). Ranking those by lexical accident buries the
  // genuine adjacents. General rule: a dead-end offer is the RELATED NEIGHBOURHOOD of the best
  // seed, not the raw collisions. Seed from direct[0] (the highest-tier hit — e.g. Public
  // Relations Managers, reached via the "Social Media Manager" reported title), lead with its
  // O*NET related occupations (curated adjacents: PR Specialists, Advertising & Promotions
  // Managers, Marketing…), then backfill with any remaining weak hits. Collisions that aren't in
  // the neighbourhood fall off the cap instead of filling it (F21). Related neighbours carry no
  // confidence, so they read as weak and never masquerade as a direct hit (see coach handling).
  const seed = direct[0];
  const related = await getRelatedOccupations(seed.onet_soc_code, limit);
  const seen = new Set<string>([seed.onet_soc_code]);
  // Tag the seed with the cheap lexical pre-filter (ADR-0016): true when the seed's title shares no
  // word with the query, so this offer MIGHT be a false-friend cluster and the coach should run its
  // semantic relevance gate before surfacing it. A verdict is the gate's job, not this flag's.
  const out: OccupationMatch[] = [
    { ...seed, noSemanticSeed: !seedSharesQueryToken(query, seed.title) },
  ];
  for (const r of related) {
    if (out.length >= limit) break;
    if (seen.has(r.onet_soc_code)) continue;
    seen.add(r.onet_soc_code);
    out.push({ onet_soc_code: r.onet_soc_code, title: r.title, description: r.description });
  }
  // Backfill any remaining slots with the leftover weak hits, preserving their order — so a query
  // whose seed has few/no related edges still returns a non-empty set (never worse than before).
  for (const d of direct) {
    if (out.length >= limit) break;
    if (seen.has(d.onet_soc_code)) continue;
    seen.add(d.onet_soc_code);
    out.push(d);
  }
  return out;
}
