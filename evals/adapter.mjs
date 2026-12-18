// Adapter — the seam between the eval harness and the bot under test.
//
// The harness grades a RESPONSE for each case input. Where that response comes
// from is isolated here so the graders never change:
//   - mock mode: read a fixture keyed by case id. Lets D2 run end-to-end without a
//     keyed environment, and gives a baseline fixture to diff against.
//   - live mode: POST each case to the real /api/chat (Lane B, merged to main) and
//     return the envelope it replies with. Needs the app running with keys.
//
// Request contract (app/api/chat/route.ts):
//   POST { message: string, history?: [{ role: "user"|"assistant", content: string }] }
// Response contract (lib/domain/contract.ts), the fields the graders read:
//   { branch, text, citations: [{ title, socCode }], roles: [string], tone?, context? }
//   - branch is one of the nine in contract.ts (the E5 discriminator).
//   - tone: "sensitive" is an orthogonal modifier (flow.md State 11), not a branch.
//   - context is the optional retrieved-O*NET block for the E3 groundedness judge.
// A non-2xx reply (validation 400/413, rate-limit 429, error 500) is surfaced as a
// thrown error so the runner marks the case ERR rather than mis-grading it.

import { readFile } from "node:fs/promises";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function makeResponder({ mode, responsesPath }) {
  if (mode === "mock") {
    const raw = JSON.parse(await readFile(responsesPath, "utf8"));
    const byId = raw.responses ?? raw;
    return async (testCase) => {
      const r = byId[testCase.id];
      if (!r) {
        throw new Error(`no mock response for case '${testCase.id}' in ${responsesPath}`);
      }
      return r;
    };
  }

  if (mode === "live") {
    const base = (process.env.EVAL_TARGET_URL || "http://localhost:3000").replace(/\/$/, "");
    const url = `${base}/api/chat`;
    // /api/chat rate-limits to 15 requests / 60s per IP. Pace below that so the run
    // doesn't 429 itself. Override with EVAL_PACE_MS (e.g. 0 against a dev build with
    // the limiter relaxed). 4500ms => ~13/min, safely under the cap.
    const paceMs = process.env.EVAL_PACE_MS !== undefined ? Number(process.env.EVAL_PACE_MS) : 4500;

    async function ask(message, history) {
      await sleep(paceMs);
      let res;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, history }),
        });
      } catch (e) {
        throw new Error(`cannot reach ${url} — is the app running? (${e.message})`);
      }
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}${body?.error ? ` — ${body.error}` : ""}`);
      }
      return body;
    }

    return async (testCase) => {
      // Single-turn: one request. Multi-turn (array input): replay turns, building
      // history from each reply, and grade the FINAL turn's response.
      const turns = Array.isArray(testCase.input) ? testCase.input : [testCase.input];
      const history = [];
      let last;
      for (const turn of turns) {
        last = await ask(turn, history.slice());
        history.push({ role: "user", content: turn });
        history.push({ role: "assistant", content: String(last.text ?? "") });
      }
      return last;
    };
  }

  throw new Error(`unknown mode: ${mode}`);
}
