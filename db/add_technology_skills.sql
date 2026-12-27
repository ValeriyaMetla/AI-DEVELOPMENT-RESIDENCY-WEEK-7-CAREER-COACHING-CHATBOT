-- F16: Technology Skills (the TOOLS a role uses) — standalone delta migration.
-- O*NET content-model element 2.E (Technology Skills); sourced from the O*NET 31.0
-- "Software Skills.txt" file. Lets the role card show role-defining tools (SQL, Tableau,
-- statistical/analytics software) instead of only the generic, near-identical "Skills" list.
--
-- HOW TO RUN: paste into the Supabase SQL Editor and choose "Run without RLS"
-- (this script enables RLS itself; "Run and enable RLS" mangles self-RLS scripts).
-- db/schema.sql already contains this table for a fresh setup; this file is the delta so you
-- don't re-run the whole schema on the existing database. Then populate with scripts/load.mjs.

create table occupation_technology_skills (
  id            bigint generated always as identity primary key,
  onet_soc_code text not null references occupations(onet_soc_code) on delete cascade,
  tool          text not null,                  -- the specific software/tool (O*NET "Workplace Example")
  category      text,                           -- the tool category (O*NET "Element Name")
  hot           boolean not null default false, -- O*NET Hot Technology
  in_demand     boolean not null default false  -- O*NET In Demand
);
create index on occupation_technology_skills (onet_soc_code);

alter table occupation_technology_skills enable row level security;

-- Re-grant (idempotent): new tables need the service-role grant, since auto-grant is off.
grant all privileges on all tables in schema public to service_role;
