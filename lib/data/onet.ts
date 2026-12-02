import "server-only";
import { getSupabase } from "./supabase";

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

export type OccupationMatch = {
  onet_soc_code: string;
  title: string;
  description: string | null;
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
};

// Escape the LIKE wildcards (% _ \) in user input so they are matched literally.
function likeContains(term: string): string {
  const escaped = term.replace(/[\\%_]/g, (c) => `\\${c}`);
  return `%${escaped}%`;
}

// Rank an alternate-title hit by how closely it matches the user's text, so an exact
// title ("Data Analyst") outranks a partial one ("Supply Chain Data Analyst"):
// 0 = exact, 1 = starts with the term, 2 = merely contains it.
function exactnessRank(title: string, term: string): number {
  const t = title.trim().toLowerCase();
  const q = term.trim().toLowerCase();
  if (t === q) return 0;
  if (t.startsWith(q)) return 1;
  return 2;
}

/**
 * 1. Find candidate occupations from free text (Option A: case-insensitive
 *    substring match), in order of signal strength until `limit` is filled:
 *      1. occupation title        (strongest — a direct hit)
 *      2. occupation description   (the term shows up in what the job is)
 *      3. alternate / reported job titles (the O*NET crosswalk) — so a real-world
 *         title like "data analyst", which is no occupation's title, still reaches
 *         Data Scientists / Business Intelligence Analysts / Statisticians.
 *    Each tier only runs if earlier ones left room, so it never disturbs a query
 *    that already matched well.
 */
export async function findOccupations(
  query: string,
  limit = 5,
): Promise<OccupationMatch[]> {
  const term = query.trim();
  if (!term) return [];
  const pattern = likeContains(term);
  const supabase = getSupabase();

  const byTitle = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .ilike("title", pattern)
    .limit(limit);
  if (byTitle.error) throw new Error(`findOccupations(title): ${byTitle.error.message}`);

  const results: OccupationMatch[] = byTitle.data ?? [];
  if (results.length >= limit) return results;

  const byDesc = await supabase
    .from("occupations")
    .select("onet_soc_code, title, description")
    .ilike("description", pattern)
    .limit(limit - results.length);
  if (byDesc.error) throw new Error(`findOccupations(desc): ${byDesc.error.message}`);

  const seen = new Set(results.map((r) => r.onet_soc_code));
  for (const row of byDesc.data ?? []) {
    if (!seen.has(row.onet_soc_code)) results.push(row);
  }
  if (results.length >= limit) return results;

  // Tier 3 — alternate / reported job titles. Match the user's text against O*NET's
  // job-title crosswalk, prefer exact title hits, then map the winning codes back to
  // occupations. Bounded by `.limit()`; the pattern is the same escaped value.
  const byAltTitle = await supabase
    .from("occupation_job_titles")
    .select("onet_soc_code, job_title, source_count")
    .ilike("job_title", pattern)
    .limit(100);
  if (byAltTitle.error) {
    throw new Error(`findOccupations(jobTitle): ${byAltTitle.error.message}`);
  }

  // Rank hits by closeness (exact > starts-with > contains); break ties toward the title
  // reported by more O*NET sources (more canonical), then by code for a stable order.
  const ranked = (byAltTitle.data ?? [])
    .map((r) => ({
      code: r.onet_soc_code,
      rank: exactnessRank(r.job_title, term),
      sources: r.source_count ?? 0,
    }))
    .sort(
      (a, b) =>
        a.rank - b.rank || b.sources - a.sources || a.code.localeCompare(b.code),
    );

  const need = limit - results.length;
  const pickedCodes: string[] = [];
  for (const { code } of ranked) {
    if (seen.has(code)) continue;
    seen.add(code);
    pickedCodes.push(code);
    if (pickedCodes.length >= need) break;
  }

  if (pickedCodes.length > 0) {
    const occ = await supabase
      .from("occupations")
      .select("onet_soc_code, title, description")
      .in("onet_soc_code", pickedCodes);
    if (occ.error) {
      throw new Error(`findOccupations(jobTitle→occupation): ${occ.error.message}`);
    }
    // Preserve our ranked order — the `.in()` result order is not guaranteed.
    const byCode = new Map((occ.data ?? []).map((o) => [o.onet_soc_code, o]));
    for (const code of pickedCodes) {
      const o = byCode.get(code);
      if (o) results.push(o);
    }
  }

  return results;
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

  const [skills, knowledge, tasks, interests, jz] = await Promise.all([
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
  ]);

  for (const r of [skills, knowledge, tasks, interests, jz]) {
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
  };
}

/**
 * 3. Occupations ranked by a RIASEC interest (OI score) — powers questions like
 *    "careers for someone who likes working outdoors" (→ Realistic). The service
 *    layer maps the user's words to one of the six RIASEC_TYPES before calling.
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
    .limit(limit);
  if (error) throw new Error(`matchByInterest: ${error.message}`);

  const rows = (data ?? []) as Array<{
    score: number | null;
    occupations: OccupationMatch | OccupationMatch[] | null;
  }>;
  const out: OccupationMatch[] = [];
  for (const r of rows) {
    const occ = Array.isArray(r.occupations) ? r.occupations[0] : r.occupations;
    if (occ) out.push(occ);
  }
  return out;
}
