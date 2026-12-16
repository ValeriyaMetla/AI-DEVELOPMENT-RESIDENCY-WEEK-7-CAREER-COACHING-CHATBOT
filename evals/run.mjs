#!/usr/bin/env node
// D2 — eval runner + regression gate.
//
// Loads evals/eval-set.json, gets a response for each case (mock fixture now, the
// real bot once --live is wired), grades every case against the E1-E8 metrics, and
// prints a per-case line plus a per-metric summary. Exits non-zero if any GATING
// check fails, so it can block a regression the way a failing test blocks a merge
// (ai-evaluation rule 12).
//
// What gates:
//   - code checks (graders.mjs) always gate.
//   - judge checks (E1/E3/E7 via judge.mjs, with --judge) gate ONLY once the judge
//     is validated (JUDGE_VALIDATED in judge.mjs). Until then they are report-only,
//     and without --judge they show as stubs.
//
// Usage:
//   node evals/run.mjs                         # mock responses, code checks only
//   node evals/run.mjs --judge                 # also run the LLM-judge (needs OPENROUTER_API_KEY)
//   node evals/run.mjs --responses <file>      # grade a different captured response set
//   node evals/run.mjs --live                  # real bot (not wired yet — throws)
//
// Scores are reported PER METRIC, never as one blended number (ai-evaluation rule 8).

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { makeResponder } from "./adapter.mjs";
import { gradeCase } from "./graders.mjs";
import { makeJudge, JUDGE_VALIDATED } from "./judge.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const mode = argv.includes("--live") ? "live" : "mock";
const useJudge = argv.includes("--judge");
const respFlag = argv.indexOf("--responses");
const responsesPath =
  respFlag >= 0 ? resolve(argv[respFlag + 1]) : resolve(here, "fixtures/mock-responses.json");

const set = JSON.parse(await readFile(resolve(here, "eval-set.json"), "utf8"));
const respond = await makeResponder({ mode, responsesPath });
const judge = useJudge ? makeJudge() : null;

// Does a failing result block the gate?
const gates = (r) =>
  r.status === "fail" && (r.kind === "code" || (r.kind === "judge" && JUDGE_VALIDATED));

const perMetric = {}; // metric -> { pass, fail, na, stub, error }
const failures = [];
const tally = (m, status) => {
  (perMetric[m] ??= { pass: 0, fail: 0, na: 0, stub: 0, error: 0 })[status]++;
};

console.log(
  `Eval run — mode=${mode}  judge=${useJudge ? (JUDGE_VALIDATED ? "on (gating)" : "on (report-only, unvalidated)") : "stub"}` +
    `${mode === "mock" ? `  (${responsesPath.split("/").slice(-2).join("/")})` : ""}\n`,
);

for (const tc of set.cases) {
  let res;
  try {
    res = await respond(tc);
  } catch (e) {
    console.log(`ERR  ${tc.id.padEnd(16)} ${e.message}`);
    failures.push(`${tc.id}: ${e.message}`);
    continue;
  }

  let results = gradeCase(tc, res);
  if (useJudge) {
    results = results.filter((r) => r.kind !== "judge"); // drop stubs, use real verdicts
    results = results.concat(await judge.judgeCase(tc, res, res.context));
  }

  for (const r of results) {
    tally(r.metric, r.status);
    if (gates(r)) failures.push(`${tc.id} [${r.metric}] ${r.detail}`);
  }

  const failed = results.some(gates);
  const flag = failed ? "FAIL" : "ok  ";
  const shown = results
    .filter((r) => r.kind === "code" || (r.kind === "judge" && useJudge))
    .map((r) => `${r.metric}:${r.status}${r.score ? `(${r.score})` : ""}`)
    .join(" ");
  const stubs = results.filter((r) => r.status === "stub").length;
  console.log(`${flag} ${tc.id.padEnd(16)} ${shown}${stubs ? `  (+${stubs} judge stub)` : ""}`);
}

console.log("\nPer-metric (code checks + judge):");
for (const m of Object.keys(perMetric).sort()) {
  const c = perMetric[m];
  const extra = [c.stub && `stub ${c.stub}`, c.error && `error ${c.error}`].filter(Boolean).join("  ");
  console.log(`  ${m}   pass ${c.pass}   fail ${c.fail}   n/a ${c.na}${extra ? "   " + extra : ""}`);
}

const red = failures.length > 0;
console.log(
  `\n${red ? `GATE RED — ${failures.length} gating failure(s)` : "GATE GREEN — all gating checks pass"}` +
    `${useJudge && !JUDGE_VALIDATED ? "  (judge scores shown but not gating — validate it first)" : ""}` +
    `${!useJudge ? "  (E1/E3/E7 judge metrics stubbed — run with --judge)" : ""}`,
);
for (const f of failures) console.log(`  - ${f}`);

process.exit(red ? 1 : 0);
