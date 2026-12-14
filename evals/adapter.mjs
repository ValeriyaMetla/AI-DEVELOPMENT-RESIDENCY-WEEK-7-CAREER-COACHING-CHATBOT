// Adapter — the seam between the eval harness and the bot under test.
//
// The harness grades a RESPONSE for each case input. Where that response comes
// from is isolated here so the graders never change:
//   - mock mode (now): read a fixture keyed by case id. Lets D2 run end-to-end
//     before Lanes A + B are wired, and gives us a baseline fixture to diff against.
//   - live mode (later): call the real bot once A + B land. Deliberately not wired
//     yet — it throws, so a `--live` run fails loudly instead of pretending.
//
// Assumed response contract (one object per case; for a multi-turn case it's the
// response to the FINAL turn, which is what we grade):
//   {
//     branch:    "answer" | "disambiguate" | "clarify" | "no_match"
//                | "out_of_scope" | "honest_limitation",
//     text:      string,                       // the user-facing reply
//     citations: [{ title: string, soc: string }],   // O*NET records cited (may be [])
//     roles:     [string]                      // O*NET titles named/offered (may be [])
//   }
// This contract must be reconciled with Lane B's real /api/chat response shape at
// integration time — that is the one documented assumption in the harness.

import { readFile } from "node:fs/promises";

export async function makeResponder({ mode, responsesPath }) {
  if (mode === "mock") {
    const raw = JSON.parse(await readFile(responsesPath, "utf8"));
    const byId = raw.responses ?? raw;
    return async (testCase) => {
      const r = byId[testCase.id];
      if (!r) {
        throw new Error(
          `no mock response for case '${testCase.id}' in ${responsesPath}`,
        );
      }
      return r;
    };
  }

  if (mode === "live") {
    // TODO(Lane D integration): drive the real bot and return the contract above.
    // Point this at POST /api/chat (Lane B) or lib/domain/coach once A + B are wired.
    // For a multi-turn case (Array input), replay the turns and return the last response.
    return async () => {
      throw new Error(
        "live mode is not wired yet — needs Lanes A + B. Run with --mock for now.",
      );
    };
  }

  throw new Error(`unknown mode: ${mode}`);
}
