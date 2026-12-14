#!/usr/bin/env node
// D2 — eval runner + regression gate.
//
// Loads evals/eval-set.json, gets a response for each case (mock fixture now, the
// real bot once --live is wired), grades every case against the E1-E8 metrics, and
// prints a per-case line plus a per-metric summary. Exits non-zero if any CODE
// check fails, so it can block a regression the way a failing test blocks a merge
// (ai-evaluation rule 12). Judge-stub metrics are reported but never fail the gate.
//
// Usage:
//   node evals/run.mjs                      # mock mode, default fixture
//   node evals/run.mjs --responses <file>   # mock mode, a different response set
//   node evals/run.mjs --live               # real bot (not wired yet — throws)
//
// Scores are reported PER METRIC, never as one blended number (ai-evaluation rule 8).

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { makeResponder } from "./adapter.mjs";
import { gradeCase } from "./graders.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const mode = argv.includes("--live") ? "live" : "mock";
const respFlag = argv.indexOf("--responses");
const responsesPath =
  respFlag >= 0 ? resolve(argv[respFlag + 1]) : resolve(here, "fixtures/mock-responses.json");

const set = JSON.parse(await readFile(resolve(here, "eval-set.json"), "utf8"));
const respond = await makeResponder({ mode, responsesPath });

const perMetric = {}; // metric -> { pass, fail, na, stub }
const failures = [];
const tally = (m, status) => {
  (perMetric[m] ??= { pass: 0, fail: 0, na: 0, stub: 0 })[status]++;
};

console.log(`Eval run — mode=${mode}${mode === "mock" ? ` (${responsesPath.split("/").slice(-2).join("/")})` : ""}\n`);

for (const tc of set.cases) {
  let res;
  try {
    res = await respond(tc);
  } catch (e) {
    console.log(`ERR  ${tc.id.padEnd(16)} ${e.message}`);
    failures.push(`${tc.id}: ${e.message}`);
    continue;
  }

  const results = gradeCase(tc, res);
  for (const r of results) {
    tally(r.metric, r.status);
    if (r.status === "fail") failures.push(`${tc.id} [${r.metric}] ${r.detail}`);
  }

  const codeChecks = results.filter((r) => r.kind === "code");
  const failed = codeChecks.some((r) => r.status === "fail");
  const flag = failed ? "FAIL" : "ok  ";
  const summary = codeChecks.map((r) => `${r.metric}:${r.status}`).join(" ");
  const stubs = results.filter((r) => r.kind === "judge").length;
  console.log(`${flag} ${tc.id.padEnd(16)} ${summary}${stubs ? `  (+${stubs} judge stub)` : ""}`);
}

console.log("\nPer-metric (code checks + judge stubs):");
for (const m of Object.keys(perMetric).sort()) {
  const c = perMetric[m];
  console.log(
    `  ${m}   pass ${c.pass}   fail ${c.fail}   n/a ${c.na}   stub ${c.stub}`,
  );
}

const red = failures.length > 0;
console.log(
  `\n${red ? `GATE RED — ${failures.length} code-check failure(s)` : "GATE GREEN — all code checks pass"}` +
    `${mode === "mock" ? "  (mock data; E1/E3/E7 judge metrics still stubbed)" : ""}`,
);
for (const f of failures) console.log(`  - ${f}`);

process.exit(red ? 1 : 0);
