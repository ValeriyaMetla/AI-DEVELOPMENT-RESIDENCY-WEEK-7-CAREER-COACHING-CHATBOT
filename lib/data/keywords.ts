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

// A coarse singular form for token comparison — strips a single trailing "s" (not "ss"), so
// "managers"→"manager", "nurses"→"nurse", "chefs"→"chef" compare equal to the singular a user
// typed. Not linguistically complete (leaves "business" alone), just enough that plural/singular
// doesn't hide a genuinely shared word. Used only by seedSharesQueryToken.
function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss") ? word.slice(0, -1) : word;
}

// Does the seed occupation's OWN title share a meaningful content word with the query? A no-match
// "closest roles" offer whose seed shares a real word with the query ("social media MANAGER" →
// Public Relations MANAGERS) has a genuine lexical anchor; one that shares none ("growth hacker" →
// Forest and Conservation Workers, reached only through a fluke "Growth Hacker" reported title) may
// be a FALSE-FRIEND cluster — lexically adjacent, semantically unrelated.
//
// This is a CHEAP lexical pre-filter, NOT a verdict. It cannot tell a false friend from a real role
// O*NET simply titles with different words ("ethical hacker" → Computer Programmers shares no word
// yet is a real match) — no lexical signal can (see ADR-0016). Its only job is to say which offers
// are lexically ungrounded and therefore WARRANT a semantic relevance check (the coach's LLM gate);
// a lexically-anchored offer skips that check. It errs toward "shares" (returns true) when the query
// has no usable tokens, so an empty/stopword query never triggers suppression downstream.
export function seedSharesQueryToken(query: string, seedTitle: string): boolean {
  const q = new Set(keywords(query).map(singular));
  if (q.size === 0) return true;
  return keywords(seedTitle).some((w) => q.has(singular(w)));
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

// --- Ambiguity of a role term ---------------------------------------------------------------
// A vague role word ("teacher", "engineer") names a whole FAMILY of distinct occupations, so
// resolving it to a single one (the ranker's [0]) and asserting that as the user's role is a
// guess. Ambiguity is a property of the QUERY, not of one match: it holds when the term whole-word
// matches many occupation TITLES spanning different SOC families. A specific term ("registered
// nurse", "electrician") matches one title, so it is NOT ambiguous and still answers directly.
// This is the data-layer signal for the coach's one gate: strong → proceed; weak → confirm;
// ambiguous → clarify (offer the rivals). Kept pure here (no DB) so it is unit-testable; the data
// layer supplies the title rows.

// A term is ambiguous only when it whole-word-matches at least this many occupation titles...
export const AMBIGUITY_MIN_MATCHES = 3;
// ...spanning at least this many distinct SOC families. Set conservatively (3 across 2) so a
// specific role never trips it — the real risk is clarifying a question the bot used to answer.
export const AMBIGUITY_MIN_FAMILIES = 2;
// A defensive upper bound on rivals returned — NOT the display count. We return one representative
// per SOC family (the full palette of distinct KINDS) and let the coach curate which few to show,
// because the right "which kind?" set is a presentation call that belongs in the domain layer. The
// bound only guards payload size; it sits above any real term's family count (engineer ≈ 24), so it
// never clips the set the coach curates from.
export const AMBIGUITY_MAX_RIVALS = 30;
// The SOC family key: the 6-char NN-NNN prefix (major + minor + first broad digit), which
// separates e.g. Elementary (25-202x), Secondary (25-203x) and Business-Postsecondary (25-101x)
// teachers while keeping flavours of one family together.
const SOC_FAMILY_LEN = 6;

export function socFamily(onetSocCode: string): string {
  return onetSocCode.slice(0, SOC_FAMILY_LEN);
}

// Decide ambiguity and pick one representative occupation per SOC family (first in SOC order), so
// the rivals are distinct KINDS, not ten near-duplicates. Generic over the row shape so the data
// layer can pass full OccupationMatch rows (keeping description) and tests can pass {code,title}.
// Sorts defensively by SOC code, so the result is deterministic regardless of input order.
export function pickAmbiguityReps<T extends { onet_soc_code: string; title: string }>(
  term: string,
  titleRows: readonly T[],
): { ambiguous: boolean; rivals: T[] } {
  const sorted = [...titleRows].sort((a, b) => a.onet_soc_code.localeCompare(b.onet_soc_code));
  // Whole-word title hits only — "product" must not drag in "Production"; wordMatchRank 2 = buried.
  const wholeWord = sorted.filter((r) => wordMatchRank(r.title, term) < 2);
  const families = new Set(wholeWord.map((r) => socFamily(r.onet_soc_code)));
  if (wholeWord.length < AMBIGUITY_MIN_MATCHES || families.size < AMBIGUITY_MIN_FAMILIES) {
    return { ambiguous: false, rivals: [] };
  }
  const byFamily = new Map<string, T>();
  for (const r of wholeWord) {
    const fam = socFamily(r.onet_soc_code);
    if (!byFamily.has(fam)) byFamily.set(fam, r);
  }
  return { ambiguous: true, rivals: [...byFamily.values()].slice(0, AMBIGUITY_MAX_RIVALS) };
}
