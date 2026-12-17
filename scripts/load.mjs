// Loads the curated O*NET data from /data CSVs into the Supabase tables.
//
// Curation (Option A): only the slices the chatbot needs.
//   - skills / knowledge -> Importance (IM) scale only
//   - tasks              -> Core tasks only
//   - interests          -> Occupational Interest (OI) scale (the 6 RIASEC types)
//   - related occ.       -> O*NET "Related Occupations" crosswalk ("more like this")
//   - salary/outlook     -> intentionally NOT loaded (not in O*NET; it's BLS)
//
// Safe to re-run: each table is cleared first, then reloaded (FK-safe order).
// Reads Supabase credentials from .env.local; the service-role key stays server-side.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { createClient } from '@supabase/supabase-js';
import { config } from 'dotenv';
import WebSocket from 'ws';

// Node 20 has no global WebSocket; the Supabase client initializes a realtime
// client that needs one at startup, even though this loader never uses realtime.
// Provide it from the `ws` package so the loader runs on Node 20. (Node 22+ has it built in.)
globalThis.WebSocket ??= WebSocket;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data');

config({ path: path.join(ROOT, '.env.local') });

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  console.error('Copy .env.local.example to .env.local and fill in the values.');
  process.exit(1);
}

// Accept the base project URL even if the dashboard copy added a trailing
// slash or the "/rest/v1" path.
const baseUrl = SUPABASE_URL.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');

const supabase = createClient(baseUrl, SUPABASE_SERVICE_ROLE_KEY.trim(), {
  auth: { persistSession: false },
});

// --- helpers -----------------------------------------------------------------

function readCsv(file, delimiter = ',') {
  const text = readFileSync(path.join(DATA, file), 'utf8');
  return parse(text, { columns: true, skip_empty_lines: true, bom: true, delimiter });
}

const num = (v) => (v === '' || v == null ? null : Number(v));

// Pivot an O*NET element file's Importance (IM) + Level (LV) rows into ONE record per
// (occupation, element): { onet_soc_code, [nameKey]: <Element Name>, importance, level }.
// O*NET stores IM and LV as separate rows for the same element; combining them lets a
// transition gap analysis compare both without a second lookup. Scales other than IM/LV
// are ignored. Missing scale stays null.
function pivotImLv(rows, nameKey) {
  const byKey = new Map();
  for (const r of rows) {
    const scale = r['Scale ID'];
    if (scale !== 'IM' && scale !== 'LV') continue;
    const code = r['O*NET-SOC Code'];
    const name = r['Element Name'];
    const key = `${code}\u0000${name}`; // NUL separator can't appear in codes/names
    let rec = byKey.get(key);
    if (!rec) {
      rec = { onet_soc_code: code, [nameKey]: name, importance: null, level: null };
      byKey.set(key, rec);
    }
    if (scale === 'IM') rec.importance = num(r['Data Value']);
    else rec.level = num(r['Data Value']);
  }
  return [...byKey.values()];
}

async function clearTable(table, keyCol) {
  // service-role bypasses RLS; "not null on the PK" matches every row.
  const { error } = await supabase.from(table).delete().not(keyCol, 'is', null);
  if (error) throw new Error(`clear ${table}: ${error.message}`);
}

async function insertBatched(table, rows, size = 1000) {
  for (let i = 0; i < rows.length; i += size) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + size));
    if (error) throw new Error(`insert ${table}: ${error.message}`);
  }
  console.log(`  ${table}: ${rows.length} rows`);
}

// --- build the curated rows --------------------------------------------------

const occupations = readCsv('occupation_data.csv').map((r) => ({
  onet_soc_code: r['O*NET-SOC Code'],
  title: r['Title'],
  description: r['Description'] || null,
}));

// Only keep child rows whose occupation exists in `occupations` (FK safety).
const codes = new Set(occupations.map((o) => o.onet_soc_code));
const forKnownOccupation = (rows) => rows.filter((row) => codes.has(row.onet_soc_code));

const jobZoneReference = readCsv('job_zone_reference.csv').map((r) => ({
  job_zone: num(r['Job Zone']),
  name: r['Name'],
  education: r['Education'],
  experience: r['Experience'],
  job_training: r['Job Training'],
  examples: r['Examples'],
  svp_range: r['SVP Range'],
}));

const tasks = forKnownOccupation(
  readCsv('task_statements.csv')
    .filter((r) => r['Task Type'] === 'Core')
    .map((r) => ({ onet_soc_code: r['O*NET-SOC Code'], task: r['Task'] }))
);

// Skills — Importance + Level (pivoted). Level (LV) is new; Importance (IM) was already
// loaded. See pivotImLv: one row per (occupation, skill) carrying both.
const skills = forKnownOccupation(
  pivotImLv(readCsv('essential_skills.csv'), 'skill')
);

// Abilities — enduring capacities, Importance + Level. Tab-delimited O*NET source.
const abilities = forKnownOccupation(
  pivotImLv(readCsv('abilities.txt', '\t'), 'ability')
);

// Work Activities — what a person does on the job, Importance + Level. Tab-delimited.
const workActivities = forKnownOccupation(
  pivotImLv(readCsv('work_activities.txt', '\t'), 'work_activity')
);

// Detailed Work Activities (DWA) — the specific actions on the job. O*NET gives a
// task->DWA crosswalk (tasks_to_dwa) and a DWA id->title reference (dwa_reference); we
// join them and dedupe to one row per (occupation, DWA), since the same DWA can attach
// via several of an occupation's tasks. Tab-delimited sources.
const dwaTitleById = new Map(
  readCsv('dwa_reference.txt', '\t').map((r) => [r['DWA Element ID'], r['DWA Element Name']])
);
const dwaSeen = new Set();
const detailedWorkActivities = forKnownOccupation(
  readCsv('tasks_to_dwa.txt', '\t')
    .map((r) => ({
      onet_soc_code: r['O*NET-SOC Code'],
      dwa_id: r['DWA Element ID'],
      dwa: dwaTitleById.get(r['DWA Element ID']) ?? null,
    }))
    .filter((r) => {
      if (!r.dwa) return false; // drop any DWA id that has no title in the reference
      const key = `${r.onet_soc_code}\u0000${r.dwa_id}`; // dedupe (occupation, DWA)
      if (dwaSeen.has(key)) return false;
      dwaSeen.add(key);
      return true;
    })
);

const knowledge = forKnownOccupation(
  readCsv('knowledge.csv')
    .filter((r) => r['Scale ID'] === 'IM')
    .map((r) => ({
      onet_soc_code: r['O*NET-SOC Code'],
      knowledge_area: r['Element Name'],
      importance: num(r['Data Value']),
    }))
);

const interests = forKnownOccupation(
  readCsv('career_interest_types.csv')
    .filter((r) => r['Scale ID'] === 'OI')
    .map((r) => ({
      onet_soc_code: r['O*NET-SOC Code'],
      riasec_type: r['Element Name'],
      score: num(r['Data Value']),
    }))
);

// Interest High-Points — each occupation's top RIASEC interest types in rank order.
// O*NET's IH scale gives up to three rows per occupation (First/Second/Third); the Data
// Value is a 1..6 code for the RIASEC type (0 = no high-point). We map the code to the
// RIASEC name — the same vocabulary as occupation_interests, so the data layer reads
// names, not magic numbers — and drop the 0 (no-high-point) rows. Same OI->IH file.
const RIASEC_BY_CODE = {
  1: 'Realistic',
  2: 'Investigative',
  3: 'Artistic',
  4: 'Social',
  5: 'Enterprising',
  6: 'Conventional',
};
const IH_RANK = {
  'First Interest High-Point': 1,
  'Second Interest High-Point': 2,
  'Third Interest High-Point': 3,
};
const interestHighPoints = forKnownOccupation(
  readCsv('career_interest_types.csv')
    .filter((r) => r['Scale ID'] === 'IH')
    .map((r) => ({
      onet_soc_code: r['O*NET-SOC Code'],
      rank: IH_RANK[r['Element Name']] ?? null,
      riasec_type: RIASEC_BY_CODE[Number(r['Data Value'])] ?? null,
    }))
    // Drop the 0-code "no high-point" rows (riasec_type null) and any unknown rank.
    .filter((r) => r.rank != null && r.riasec_type != null)
);

const jobZones = forKnownOccupation(
  readCsv('job_zones.csv').map((r) => ({
    onet_soc_code: r['O*NET-SOC Code'],
    job_zone: num(r['Job Zone']),
  }))
);

// Alternate / reported job titles — the O*NET "Job Titles" file. Kept in its original
// tab-delimited form (unmodified source) so titles containing commas survive. This is what
// lets a search for "data analyst" reach Data Scientists / Business Intelligence Analysts /
// Statisticians, even though no occupation is titled that. We also keep a count of how many
// O*NET "Source(s)" reported each title, used downstream to break ranking ties (a title
// reported by more sources is a more canonical match for that occupation).
const countSources = (s) =>
  (s ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x && x.toLowerCase() !== 'n/a').length;

const jobTitles = forKnownOccupation(
  readCsv('job_titles.txt', '\t').map((r) => ({
    onet_soc_code: r['O*NET-SOC Code'],
    job_title: r['Job Title'],
    source_count: countSources(r['Source(s)']),
  }))
);

// Related occupations — O*NET's authored occupation-to-occupation similarity, so
// "what else is like this?" (Story 3 P1) is grounded in O*NET's own edges rather than
// substring overlap. BOTH codes must exist in `occupations` (two-way FK), so we filter on
// both, not just the owning one. relatedness_index is O*NET's 1..N ordering (used to rank);
// relatedness_tier is O*NET's category (e.g. "Primary-Short").
const relatedOccupations = readCsv('related_occupations.txt', '\t')
  .map((r) => ({
    onet_soc_code: r['O*NET-SOC Code'],
    related_onet_soc_code: r['Related O*NET-SOC Code'],
    relatedness_tier: r['Relatedness Tier'] || null,
    relatedness_index: num(r['Index']),
  }))
  .filter((row) => codes.has(row.onet_soc_code) && codes.has(row.related_onet_soc_code));

// --- run ---------------------------------------------------------------------

async function main() {
  console.log('Clearing existing rows (FK-safe order)...');
  for (const t of [
    'occupation_related',
    'occupation_job_titles',
    'occupation_job_zones',
    'occupation_interest_high_points',
    'occupation_interests',
    'occupation_detailed_work_activities',
    'occupation_work_activities',
    'occupation_abilities',
    'occupation_knowledge',
    'occupation_skills',
    'occupation_tasks',
  ]) {
    await clearTable(t, 'onet_soc_code');
  }
  await clearTable('occupations', 'onet_soc_code');
  await clearTable('job_zone_reference', 'job_zone');

  console.log('Loading...');
  await insertBatched('occupations', occupations);
  await insertBatched('job_zone_reference', jobZoneReference);
  await insertBatched('occupation_tasks', tasks);
  await insertBatched('occupation_skills', skills);
  await insertBatched('occupation_abilities', abilities);
  await insertBatched('occupation_work_activities', workActivities);
  await insertBatched('occupation_detailed_work_activities', detailedWorkActivities);
  await insertBatched('occupation_knowledge', knowledge);
  await insertBatched('occupation_interests', interests);
  await insertBatched('occupation_interest_high_points', interestHighPoints);
  await insertBatched('occupation_job_zones', jobZones);
  await insertBatched('occupation_job_titles', jobTitles);
  await insertBatched('occupation_related', relatedOccupations);

  console.log('Done.');
}

main().catch((err) => {
  console.error('\nLoad failed:', err.message);
  process.exit(1);
});
