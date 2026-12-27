#!/usr/bin/env node
// Validate the LLM-judge against human labels before trusting it (ai-evaluation
// rules 9-10). An unvalidated judge is an opinion, not a measurement.
//
// It runs the judge over the cases a human has scored, then compares:
//   - Cohen's kappa on pass/fail (chance-corrected agreement)
//   - exact-score agreement and mean absolute error on the 1-5 scores
// If kappa is good (>= ~0.6), you can flip JUDGE_VALIDATED to true in judge.mjs and
// let the judge metrics count toward the gate. If not, fix the rubric (or the judge
// model) and re-run — do not trust the scores yet.
//
// Usage:
//   node evals/validate-judge.mjs                       # live judge vs fixtures/human-labels.json
//   node evals/validate-judge.mjs --responses <file> --labels <file>
//
// Needs OPENROUTER_API_KEY (the live judge) and real human labels. Until the judge
// is live you can still check the agreement MATH with the exported pure functions.

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { makeJudge, RUBRIC_VERSION, JUDGE_MODEL, PASS_THRESHOLD } from "./judge.mjs";

// --- pure stats (exported so they can be unit-tested without a model) ---

// Cohen's kappa for two raters over categorical labels. pairs: [[a,b], ...].
export function cohenKappa(pairs) {
  const n = pairs.length;
  if (n === 0) return NaN;
  const cats = [...new Set(pairs.flat())];
  let agree = 0;
  const m1 = {}, m2 = {};
  for (const [a, b] of pairs) {
    if (a === b) agree++;
    m1[a] = (m1[a] || 0) + 1;
    m2[b] = (m2[b] || 0) + 1;
  }
  const po = agree / n;
  let pe = 0;
  for (const c of cats) pe += ((m1[c] || 0) / n) * ((m2[c] || 0) / n);
  if (pe === 1) return po === 1 ? 1 : 0;
  return (po - pe) / (1 - pe);
}

export function meanAbsoluteError(pairs) {
  if (pairs.length === 0) return NaN;
  return pairs.reduce((s, [a, b]) => s + Math.abs(a - b), 0) / pairs.length;
}

export function exactAgreement(pairs) {
  if (pairs.length === 0) return NaN;
  return pairs.filter(([a, b]) => a === b).length / pairs.length;
}

function kappaLabel(k) {
  if (Number.isNaN(k)) return "n/a";
  if (k >= 0.8) return "almost perfect";
  if (k >= 0.6) return "substantial (trustworthy)";
  if (k >= 0.4) return "moderate (borderline)";
  if (k >= 0.2) return "fair (not yet)";
  return "poor (do not trust)";
}

// --- runner (only executes when called as a script) ---

async function main() {
  const here = dirname(fileURLToPath(import.meta.url));
  const argv = process.argv.slice(2);
  const pick = (flag, def) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? resolve(argv[i + 1]) : def;
  };
  const responsesPath = pick("--responses", resolve(here, "fixtures/mock-responses.json"));
  const labelsPath = pick("--labels", resolve(here, "fixtures/human-labels.json"));

  const set = JSON.parse(await readFile(resolve(here, "eval-set.json"), "utf8"));
  const casesById = Object.fromEntries(set.cases.map((c) => [c.id, c]));
  const responses = (JSON.parse(await readFile(responsesPath, "utf8")).responses) ?? {};
  const labelsRaw = JSON.parse(await readFile(labelsPath, "utf8"));
  const labels = (labelsRaw.labels ?? labelsRaw).filter((l) => !l._template);

  if (labels.length === 0) {
    console.error(
      `No human labels yet in ${labelsPath}. Fill it in (remove the _template rows) before validating.`,
    );
    process.exit(2);
  }

  console.log(`Validating judge  model=${JUDGE_MODEL}  rubric=${RUBRIC_VERSION}\n`);
  const { judgeOne } = makeJudge();

  const byMetric = {}; // metric -> { score:[[h,j]], pass:[[h,j]] }
  for (const lab of labels) {
    const tc = casesById[lab.id];
    const res = responses[lab.id];
    if (!tc || !res) {
      console.error(`skip ${lab.id}/${lab.metric}: missing case or response`);
      continue;
    }
    const verdict = await judgeOne(lab.metric, tc, res, lab.context);
    const b = (byMetric[lab.metric] ??= { score: [], pass: [] });
    b.score.push([Number(lab.human_score), verdict.score]);
    b.pass.push([
      Number(lab.human_score) >= PASS_THRESHOLD ? "pass" : "fail",
      verdict.status,
    ]);
    console.log(`  ${lab.id.padEnd(16)} ${lab.metric}  human=${lab.human_score} judge=${verdict.score}`);
  }

  console.log("\nAgreement per metric:");
  let allPass = [];
  for (const m of Object.keys(byMetric).sort()) {
    const k = cohenKappa(byMetric[m].pass);
    const mae = meanAbsoluteError(byMetric[m].score);
    const exact = exactAgreement(byMetric[m].score);
    allPass = allPass.concat(byMetric[m].pass);
    console.log(
      `  ${m}  kappa=${k.toFixed(2)} (${kappaLabel(k)})  exact=${(exact * 100).toFixed(0)}%  MAE=${mae.toFixed(2)}`,
    );
  }
  const overall = cohenKappa(allPass);
  console.log(`\nOverall pass/fail kappa = ${overall.toFixed(2)} (${kappaLabel(overall)})`);
  console.log(
    overall >= 0.6
      ? "-> You may set JUDGE_VALIDATED = true in judge.mjs."
      : "-> Not trustworthy yet: refine the rubric or judge model, then re-run.",
  );
}

// Only run when invoked directly, so the stats functions can be imported in tests.
// Compare decoded paths (fileURLToPath), not a hand-built file:// string — import.meta.url
// percent-encodes spaces, so the naive compare silently skips main() on a path with spaces.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
