// Query tokenization for occupation search — pure, no I/O, so it can be unit-tested in
// isolation (lib/data/onet.ts imports it). Treats all input strictly as data.

// Common filler words dropped from keyword splitting, so "I want to work in tech" searches on
// "tech", not on "want"/"work". Kept short on purpose — real occupation terms stay.
export const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "for", "with", "on", "at", "as",
  "is", "are", "be", "my", "i", "want", "work", "working", "job", "jobs", "career",
  "careers", "like", "into", "something", "someone", "who", "that",
]);

// Real job-domain acronyms that must survive the <3-char length filter. Without these,
// "UX"/"HR"/"QA" are dropped as noise, so a query like "teacher looking at UX" can never reach
// UX/design roles — the recall gap Lane C's end-to-end test found. These are all unambiguous
// domain terms (not common English filler); "it" is deliberately excluded as too pronoun-like.
export const SHORT_KEYWORDS = new Set([
  "ux", "ui", "hr", "qa", "qc", "pr", "ml", "ai", "ar", "vr",
]);

// Expand an acronym to the phrase O*NET actually uses in its titles, so a search reaches the
// right occupations through the alternate-title crosswalk. A bare "%ux%" substring also matches
// "auxiliary"/"flux", but "user experience" matches only real UX roles — the phrase is the
// high-precision signal. Searched in addition to the bare acronym. Every SHORT_KEYWORDS entry
// must have an alias here (the test asserts it).
export const KEYWORD_ALIASES: Record<string, string[]> = {
  ux: ["user experience"],
  ui: ["user interface"],
  hr: ["human resources"],
  qa: ["quality assurance"],
  qc: ["quality control"],
  pr: ["public relations"],
  ml: ["machine learning"],
  ai: ["artificial intelligence"],
  ar: ["augmented reality"],
  vr: ["virtual reality"],
};

// Split free text into distinct search keywords (lowercased, filler removed), so a multi-word
// query can match on its parts. Tokens shorter than 3 chars are dropped as noise UNLESS they
// are known domain acronyms (SHORT_KEYWORDS).
export function keywords(query: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const w of query.toLowerCase().split(/[^a-z0-9]+/)) {
    if (!w || STOPWORDS.has(w) || seen.has(w)) continue;
    if (w.length < 3 && !SHORT_KEYWORDS.has(w)) continue;
    seen.add(w);
    out.push(w);
  }
  return out;
}

// The high-signal acronym search terms for a tokenized query, in precision order — each
// acronym's alias phrase first (the clean match), then the bare acronym. Empty when the query
// carries no known acronym. The keyword tier searches these BEFORE the generic keywords, so a
// specific signal like "UX" isn't crowded out by a common word like "teacher".
export function acronymSearchTerms(words: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const w of words) {
    if (!SHORT_KEYWORDS.has(w)) continue;
    for (const term of [...(KEYWORD_ALIASES[w] ?? []), w]) {
      if (seen.has(term)) continue;
      seen.add(term);
      out.push(term);
    }
  }
  return out;
}

// The canonical O*NET occupation to LEAD with for an acronym whose crosswalk is ambiguous.
// O*NET maps "UX Designer"/"User Experience Designer" alt-titles onto BOTH 15-1255.00 (Web and
// Digital Interface Designers — the design home) and 15-1253.00 (Software Quality Assurance
// Analysts and Testers); the latter can win the alt-title string tie-break, so a bare "UX"
// query would otherwise headline Software QA. Pin the design role as the lead instead. Keyed by
// acronym; kept deliberately tiny — add an entry only when a specific query is shown to mis-lead.
export const ACRONYM_CANONICAL_SOC: Record<string, string> = {
  ux: "15-1255.00",
};

// How strongly a candidate string matches the search term AS A WORD, not just as a run of
// characters — this is what separates a real hit ("baker" in "Bread Baker"/"Bakers") from a
// term merely buried inside a LONGER word ("baker" in "Bakery", "product" in "Production"),
// the collision behind the wrong-role matches (F7/F9). Simple plurals (term + "s"/"es") still
// count as whole-word hits, so "baker" keeps matching "Bakers" and "nurse" keeps "Nurses".
//   0 = the candidate equals the term exactly
//   1 = the term appears as a whole word (optionally pluralised), anywhere in the candidate
//   2 = the term appears only inside a longer word (loose substring — kept, but ranked last)
export function wordMatchRank(candidate: string, term: string): 0 | 1 | 2 {
  const c = candidate.trim().toLowerCase();
  const q = term.trim().toLowerCase();
  if (!q) return 2;
  if (c === q) return 0;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // \b…\b bounds the term to word edges; (e?s)? still admits a trailing plural.
  return new RegExp(`\\b${escaped}(e?s)?\\b`).test(c) ? 1 : 2;
}

// The canonical SOC to lead with for a query, or null. Fires when the query carries the acronym
// as a keyword (e.g. "UX", "teacher looking at UX") OR spells out its alias phrase (e.g. "user
// experience"); pure, so it is unit-testable and the data layer stays the single place that
// orders results. Returns the first match when several apply. `via` is the human-readable term
// the match came through (the alias phrase where there is one, else the acronym), so a caller can
// disclose the substitution — this is a curated crosswalk, never a direct title hit.
export function canonicalSocFor(
  term: string,
  words: string[],
): { soc: string; via: string } | null {
  const lower = term.toLowerCase();
  for (const [acronym, soc] of Object.entries(ACRONYM_CANONICAL_SOC)) {
    const aliasPhrase = KEYWORD_ALIASES[acronym]?.[0] ?? acronym;
    if (words.includes(acronym)) return { soc, via: aliasPhrase };
    for (const alias of KEYWORD_ALIASES[acronym] ?? []) {
      if (lower.includes(alias)) return { soc, via: alias };
    }
  }
  return null;
}
