// Regression guard for the tokenizer. Uses only Node's built-in test runner + assert (no
// external deps), so it type-checks under the repo's tsconfig today and runs under any
// TS-aware runner (vitest, or `node --import tsx --test lib/data/keywords.test.ts`). The repo
// has no test runner wired into CI yet — adding one is a separate CI/testing task; until then
// these assertions document the invariants and keep the acronym handling from silently
// regressing (the <3-char filter dropping UX/HR/QA was the original recall bug).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  keywords,
  acronymSearchTerms,
  SHORT_KEYWORDS,
  KEYWORD_ALIASES,
  canonicalSocFor,
  wordMatchRank,
  pickAmbiguityReps,
  socFamily,
  seedSharesQueryToken,
} from "./keywords";

// Synthetic O*NET title rows for the ambiguity tests (real SOC codes + titles).
const TEACHERS = [
  { onet_soc_code: "25-2021.00", title: "Elementary School Teachers, Except Special Education" },
  { onet_soc_code: "25-2031.00", title: "Secondary School Teachers, Except Special and Career/Technical Education" },
  { onet_soc_code: "25-1011.00", title: "Business Teachers, Postsecondary" },
  { onet_soc_code: "25-1022.00", title: "Mathematical Science Teachers, Postsecondary" },
];

test("keeps real job-domain acronyms the <3-char filter used to drop", () => {
  for (const acr of ["ux", "hr", "qa"]) {
    assert.ok(
      keywords(`a role in ${acr}`).includes(acr),
      `"${acr}" must survive tokenization`,
    );
  }
});

test('"I\'m a teacher looking at UX" keeps teacher AND ux', () => {
  assert.deepEqual(keywords("I'm a teacher looking at UX"), ["teacher", "looking", "ux"]);
});

test("still drops filler and non-acronym short tokens", () => {
  const ks = keywords("I want to be in HR");
  assert.ok(ks.includes("hr"));
  for (const drop of ["i", "to", "be", "in", "want"]) {
    assert.ok(!ks.includes(drop), `"${drop}" should be dropped`);
  }
});

test("de-dupes and lowercases", () => {
  assert.deepEqual(keywords("Nurse NURSE nurse"), ["nurse"]);
});

test("acronym search expands to the O*NET phrase, alias first, then bare acronym", () => {
  assert.deepEqual(acronymSearchTerms(["teacher", "ux"]), ["user experience", "ux"]);
  assert.deepEqual(acronymSearchTerms(["designer"]), []);
});

test("every short keyword has an alias phrase", () => {
  for (const acr of SHORT_KEYWORDS) {
    assert.ok(KEYWORD_ALIASES[acr]?.length, `${acr} needs an alias phrase`);
  }
});

test("word-match rank: whole-word (incl. plural) beats a buried substring", () => {
  // The F7/F9 collisions: the term is only a substring of a LONGER word -> loosest rank 2.
  assert.equal(wordMatchRank("Bakery Machine Mechanic", "baker"), 2);
  assert.equal(wordMatchRank("Industrial Production Managers", "product"), 2);
  // Real whole-word hits, including simple plurals -> rank 1.
  assert.equal(wordMatchRank("Bread Baker", "baker"), 1);
  assert.equal(wordMatchRank("Bakers", "baker"), 1);
  assert.equal(wordMatchRank("Registered Nurses", "nurse"), 1);
  // Exact whole-string match -> rank 0; multi-word phrase as whole words -> rank 1.
  assert.equal(wordMatchRank("Product Manager", "product manager"), 0);
  assert.equal(wordMatchRank("Digital Product Manager", "product manager"), 1);
});

test("pins UX queries to the canonical design SOC, via acronym or alias phrase", () => {
  // Returns { soc, via } so the caller can disclose the substitution; via is the alias phrase.
  assert.deepEqual(canonicalSocFor("UX", keywords("UX")), {
    soc: "15-1255.00",
    via: "user experience",
  });
  assert.equal(
    canonicalSocFor("I'm a teacher looking at UX", keywords("I'm a teacher looking at UX"))?.soc,
    "15-1255.00",
  );
  // An alias-phrase hit reports the phrase it matched as `via`.
  assert.deepEqual(canonicalSocFor("user experience", keywords("user experience")), {
    soc: "15-1255.00",
    via: "user experience",
  });
  assert.equal(canonicalSocFor("data analyst", keywords("data analyst")), null);
  assert.equal(canonicalSocFor("baker", keywords("baker")), null);
});

test("socFamily is the 6-char NN-NNN prefix (separates teacher kinds)", () => {
  assert.equal(socFamily("25-2021.00"), "25-202"); // Elementary
  assert.equal(socFamily("25-2031.00"), "25-203"); // Secondary
  assert.equal(socFamily("25-1011.00"), "25-101"); // Business, Postsecondary
});

test("flags a vague role term (teacher) as ambiguous with one rival per SOC family", () => {
  const { ambiguous, rivals } = pickAmbiguityReps("teacher", TEACHERS);
  assert.equal(ambiguous, true);
  // 4 matches span 3 families (25-202, 25-203, 25-101, 25-102) → one representative each, SOC order.
  assert.deepEqual(
    rivals.map((r) => r.onet_soc_code),
    ["25-1011.00", "25-1022.00", "25-2021.00", "25-2031.00"],
  );
});

test("a specific role (one title) is NOT ambiguous and must still answer", () => {
  const rn = [{ onet_soc_code: "29-1141.00", title: "Registered Nurses" }];
  assert.deepEqual(pickAmbiguityReps("registered nurse", rn), { ambiguous: false, rivals: [] });
});

test("substring-in-a-word never counts as a rival (product ≠ Production)", () => {
  // "product" is buried in "Production" (wordMatchRank 2), so none of these are whole-word hits.
  const prod = [
    { onet_soc_code: "11-3051.00", title: "Industrial Production Managers" },
    { onet_soc_code: "51-1011.00", title: "First-Line Supervisors of Production and Operating Workers" },
    { onet_soc_code: "51-9199.00", title: "Production Workers, All Other" },
  ];
  assert.deepEqual(pickAmbiguityReps("product", prod), { ambiguous: false, rivals: [] });
});

test("whole-word matches confined to ONE family are not ambiguous (threshold guards over-asking)", () => {
  // Three matches, but all in family 29-114 → below the ≥2-families bar, so it answers directly.
  const oneFamily = [
    { onet_soc_code: "29-1141.00", title: "Registered Nurses" },
    { onet_soc_code: "29-1141.01", title: "Acute Care Nurses" },
    { onet_soc_code: "29-1141.03", title: "Critical Care Nurses" },
  ];
  assert.equal(pickAmbiguityReps("nurses", oneFamily).ambiguous, false);
});

test("seedSharesQueryToken clears a lexically-anchored seed, flags an ungrounded one (ADR-0016)", () => {
  // Anchored: the seed title shares a real word with the query → NOT flagged → no semantic check.
  assert.equal(seedSharesQueryToken("social media manager", "Public Relations Managers"), true); // manager↔managers
  assert.equal(seedSharesQueryToken("pastry chef", "Chefs and Head Cooks"), true); // chef↔chefs
  assert.equal(seedSharesQueryToken("registered nurse", "Registered Nurses"), true); // plural fold

  // Ungrounded: the seed shares NO word → flagged → the offer warrants the coach's semantic gate.
  assert.equal(seedSharesQueryToken("growth hacker", "Forest and Conservation Workers"), false);
  // A real match O*NET titles with different words is ALSO flagged here — by design: this filter
  // only routes it to the gate, which KEEPS it. The flag is a trigger, never a verdict.
  assert.equal(seedSharesQueryToken("ethical hacker", "Computer Programmers"), false);

  // No usable query tokens (all stopwords) → err toward "anchored" so a stopword query is never
  // auto-routed to suppression.
  assert.equal(seedSharesQueryToken("a job", "Forest and Conservation Workers"), true);
});
