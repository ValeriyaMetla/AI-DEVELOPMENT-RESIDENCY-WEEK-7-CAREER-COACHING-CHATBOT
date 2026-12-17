-- O*NET Career Coaching Chatbot — curated schema (Option A)
-- Source data: O*NET 31.0 (CC BY 4.0). Salary/outlook intentionally excluded (BLS, not O*NET).
--
-- HOW TO RUN: paste into the Supabase SQL Editor and choose "Run without RLS"
-- (this script enables RLS itself; "Run and enable RLS" mangles self-RLS scripts).

-- 1. Occupations (the anchor)
create table occupations (
  onet_soc_code text primary key,
  title         text not null,
  description   text
);

-- 2. Tasks (Core tasks only)
create table occupation_tasks (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  task          text not null
);
create index on occupation_tasks (onet_soc_code);

-- 3. Skills (Importance + Level scales)
--    importance (IM, 1-5) = how central the skill is; level (LV, 0-7) = how much is
--    needed. Level is what makes a transition gap analysis precise (A5): a target role
--    needing a higher *level* of a skill the person already has is a gap of degree, not
--    a missing skill.
create table occupation_skills (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  skill         text not null,
  importance    numeric(4,2),
  level         numeric(4,2)
);
create index on occupation_skills (onet_soc_code);

-- 4. Knowledge (Importance scale only)
create table occupation_knowledge (
  id             bigint generated always as identity primary key,
  onet_soc_code  text not null references occupations(onet_soc_code) on delete cascade,
  knowledge_area text not null,
  importance     numeric(4,2)
);
create index on occupation_knowledge (onet_soc_code);

-- 5. Interests (RIASEC, OI scale)
create table occupation_interests (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  riasec_type   text not null,
  score         numeric(4,2)
);
create index on occupation_interests (onet_soc_code);
create index on occupation_interests (riasec_type);

-- 6. Job zone reference (lookup: what each zone means)
create table job_zone_reference (
  job_zone     smallint primary key,
  name         text,
  education    text,
  experience   text,
  job_training text,
  examples     text,
  svp_range    text
);

-- 7. Occupation -> job zone
create table occupation_job_zones (
  onet_soc_code text primary key references occupations(onet_soc_code) on delete cascade,
  job_zone      smallint references job_zone_reference(job_zone)
);

-- 8. Alternate / reported job titles (recall crosswalk)
--    O*NET "Job Titles": the real-world titles people use, mapped to an occupation — so a
--    search for "data analyst" reaches Data Scientists / Business Intelligence Analysts /
--    Statisticians even though no occupation is literally titled "Data Analyst".
--    Read-only, server-side, like the rest.
create table occupation_job_titles (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  job_title     text not null,
  source_count  smallint  -- how many O*NET sources reported this title; used as a
                          -- ranking tiebreak so more commonly-reported matches lead
);
create index on occupation_job_titles (onet_soc_code);

-- 9. Related occupations (O*NET "Related Occupations" crosswalk)
--    O*NET-authored occupation-to-occupation similarity, so "what else is like this?"
--    (Story 3 P1) is grounded in O*NET's own edges, not substring overlap. The related
--    code also references occupations, so `occupations` stays the single source of truth
--    and only real O*NET occupations can appear. relatedness_index is O*NET's 1..N
--    ordering (used for deterministic ranking); relatedness_tier is O*NET's category
--    (e.g. "Primary-Short").
create table occupation_related (
  id                    bigint generated always as identity primary key,
  onet_soc_code         text not null references occupations(onet_soc_code) on delete cascade,
  related_onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  relatedness_tier      text,
  relatedness_index     smallint
);
create index on occupation_related (onet_soc_code);

-- 10. Interest High-Points (RIASEC, IH scale)
--    O*NET marks each occupation's top interest types in rank order. The IH scale gives
--    up to three rows per occupation (First/Second/Third Interest High-Point); O*NET
--    encodes the type as a 1..6 code (0 = no high-point, not loaded). The loader maps
--    that code to the RIASEC name, so this table reads names ("Social"), the same
--    vocabulary as occupation_interests — no magic numbers in the data layer. Powers
--    "find a career that fits me" (a person's top interest type -> occupations).
create table occupation_interest_high_points (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  rank          smallint not null,   -- 1 = First, 2 = Second, 3 = Third high-point
  riasec_type   text not null        -- Realistic..Conventional (mapped from the 1..6 code)
);
create index on occupation_interest_high_points (onet_soc_code);
create index on occupation_interest_high_points (riasec_type);

-- 11. Abilities (Importance + Level scales)
--    Enduring personal capacities (e.g. Oral Comprehension, Manual Dexterity) a job
--    draws on. Transferable across jobs, so they're a strong transition signal: shared
--    abilities = overlap; a higher required level on the target = a gap of degree (A5).
create table occupation_abilities (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  ability       text not null,
  importance    numeric(4,2),
  level         numeric(4,2)
);
create index on occupation_abilities (onet_soc_code);

-- 12. Work Activities (Importance + Level scales)
--    What a person actually *does* on the job (general activities). The strongest signal
--    that experience carries over between occupations (powers A5 transferable overlap).
create table occupation_work_activities (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  work_activity text not null,
  importance    numeric(4,2),
  level         numeric(4,2)
);
create index on occupation_work_activities (onet_soc_code);

-- 13. Detailed Work Activities (DWA)
--    The specific actions a person performs on the job (e.g. "Monitor patient conditions
--    during treatments"), from O*NET's Tasks->DWAs crosswalk resolved to the DWA title.
--    Deduped to one row per (occupation, DWA) — a DWA can attach via several tasks. The
--    strongest signal that experience carries over between occupations (powers A5). The
--    dwa_id is O*NET's DWA Element ID, kept so A5 can match DWAs across occupations by id.
create table occupation_detailed_work_activities (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  dwa_id        text not null,
  dwa           text not null
);
create index on occupation_detailed_work_activities (onet_soc_code);

-- Row-Level Security: these are read-only reference tables, read ONLY by our server.
-- RLS on + no policies = the public/anon key cannot read or write; the server uses the
-- service-role key (server-side only, like the OpenRouter key) to load and query.
alter table occupations          enable row level security;
alter table occupation_tasks     enable row level security;
alter table occupation_skills    enable row level security;
alter table occupation_knowledge enable row level security;
alter table occupation_interests enable row level security;
alter table occupation_interest_high_points enable row level security;
alter table occupation_abilities enable row level security;
alter table occupation_work_activities enable row level security;
alter table occupation_detailed_work_activities enable row level security;
alter table occupation_job_zones enable row level security;
alter table occupation_job_titles enable row level security;
alter table occupation_related   enable row level security;
alter table job_zone_reference   enable row level security;

-- Grant the server role (used by the secret / service-role key) privileges on these
-- tables. Needed because the project was created with "auto-grant API access to new
-- tables" turned off. Public/anon stays blocked (RLS + no grants) — server-only by design.
grant all privileges on all tables in schema public to service_role;
