import type { AnnotationCategory, LockedToken } from '../types/analysis.ts';

export interface RawLLMCandidate {
  replacement: string;
  nuance: string;
}

export interface RawLLMAnnotation {
  sentenceIndex: number;
  exactText: string;
  occurrence?: number;
  category: AnnotationCategory;
  diagnosis: string;
  candidates: RawLLMCandidate[];
}

export interface RawSentenceSpan {
  index: number;
  text: string;
  start: number;
  end: number;
}

const AI_CLICHE_PATTERNS = [
  /\bdelve(s|d|ing)?\b/i,
  /\btapestry\b/i,
  /\bparamount\b/i,
  /\bunderscore(s|d)?\s+the\s+importance\b/i,
  /\btestament\s+to\b/i,
  /\bintricate\s+interplay\b/i,
];

// Matches locked LaTeX constructs while avoiding escaped \%, \$.
const LATEX_PATTERNS: Array<{ kind: LockedToken['kind']; regex: RegExp }> = [
  // Display math $$...$$
  { kind: 'math', regex: /\$\$[\s\S]*?\$\$/g },
  // Display math \[...\]
  { kind: 'math', regex: /\\\[[\s\S]*?\\\]/g },
  // Citations \cite, \citep, \citet (with optional [...])
  { kind: 'citation', regex: /\\cite[pt]?\*?(?:\[[^\]]*\])?\{[^{}]*\}/g },
  // References \ref, \autoref, \cref, \Cref
  { kind: 'reference', regex: /\\(?:auto|c|C)?ref\*?\{[^{}]*\}/g },
  // Labels \label{...}
  { kind: 'label', regex: /\\label\{[^{}]*\}/g },
  // Code identifiers \texttt{...} (allows one level of nested braces)
  { kind: 'code', regex: /\\texttt\{(?:[^{}]|\{[^{}]*\})*\}/g },
  // URLs \url{...}
  { kind: 'url', regex: /\\url\{[^{}]*\}/g },
  // Inline math $...$ (not preceded by backslash or $, not containing newline)
  { kind: 'math', regex: /(?<!\\|\$)\$(?!\$)([^$\n]|\\\$)+?(?<!\\)\$(?!\$)/g },
  // Comments % ... to end of line (not preceded by backslash)
  { kind: 'comment', regex: /(?<!\\)%[^\n]*/g },
];

/**
 * Extracts non-overlapping locked LaTeX tokens sorted by start offset.
 */
export function extractLockedTokens(text: string): LockedToken[] {
  const candidates: LockedToken[] = [];

  for (const { kind, regex } of LATEX_PATTERNS) {
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (match[0].length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      candidates.push({
        text: match[0],
        start: match.index,
        end: match.index + match[0].length,
        kind,
      });
    }
  }

  // Prefer earlier starts, and longer matches on tie (e.g. $$...$$ over $...$)
  candidates.sort((a, b) => a.start - b.start || b.end - a.end);

  const nonOverlapping: LockedToken[] = [];
  let cursor = 0;
  for (const token of candidates) {
    if (token.start >= cursor) {
      nonOverlapping.push(token);
      cursor = token.end;
    }
  }

  return nonOverlapping;
}

/**
 * Checks whether a given [start, end) range partially cuts into any locked token
 * (i.e., overlaps a token without completely containing it).
 */
export function splitsLockedToken(
  start: number,
  end: number,
  lockedTokens: LockedToken[],
): boolean {
  return lockedTokens.some((tok) => {
    const overlaps = start < tok.end && end > tok.start;
    if (!overlaps) return false;
    const fullyContains = start <= tok.start && end >= tok.end;
    return !fullyContains;
  });
}

function isWordLikeChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return /[A-Za-z0-9_]/.test(ch);
}

/**
 * Counts exact, case-sensitive occurrences of a protected term using
 * token-aware boundaries that handle symbols like "pass@1" or "C++".
 */
export function countTermOccurrences(text: string, term: string): number {
  const cleaned = term.trim();
  if (!cleaned) return 0;

  let count = 0;
  let searchFrom = 0;
  const startsWord = isWordLikeChar(cleaned[0]);
  const endsWord = isWordLikeChar(cleaned[cleaned.length - 1]);

  while (searchFrom <= text.length - cleaned.length) {
    const idx = text.indexOf(cleaned, searchFrom);
    if (idx === -1) break;

    const before = idx > 0 ? text[idx - 1] : undefined;
    const after =
      idx + cleaned.length < text.length ? text[idx + cleaned.length] : undefined;

    const leftOk = !startsWord || !isWordLikeChar(before);
    const rightOk = !endsWord || !isWordLikeChar(after);

    if (leftOk && rightOk) {
      count += 1;
      searchFrom = idx + cleaned.length;
    } else {
      searchFrom = idx + 1;
    }
  }

  return count;
}

/**
 * Counts exact substring occurrences (used for LaTeX locked tokens).
 */
export function countExactOccurrences(text: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let searchFrom = 0;
  while (searchFrom <= text.length - needle.length) {
    const idx = text.indexOf(needle, searchFrom);
    if (idx === -1) break;
    count += 1;
    searchFrom = idx + needle.length;
  }
  return count;
}

/**
 * Returns the unique protected terms that appear verbatim inside a span,
 * along with their occurrence counts.
 */
export function findProtectedTermsInSpan(
  spanText: string,
  protectedTerms: string[],
): Array<{ term: string; count: number }> {
  const seen = new Set<string>();
  const found: Array<{ term: string; count: number }> = [];
  for (const rawTerm of protectedTerms) {
    const term = rawTerm.trim();
    if (!term || seen.has(term)) continue;
    seen.add(term);
    const count = countTermOccurrences(spanText, term);
    if (count > 0) {
      found.push({ term, count });
    }
  }
  return found;
}

/**
 * Returns the locked LaTeX tokens contained within a span (by substring extraction).
 */
export function findLockedTokensInSpan(spanText: string): LockedToken[] {
  return extractLockedTokens(spanText);
}

const ABBREVIATIONS = [
  'et al.',
  'e.g.',
  'i.e.',
  'Fig.',
  'Figs.',
  'Tab.',
  'Sec.',
  'Secs.',
  'Eq.',
  'Eqs.',
  'Ref.',
  'Refs.',
  'vs.',
  'cf.',
  'al.',
  'Dr.',
  'Prof.',
  'Mr.',
  'Ms.',
  'No.',
  'Vol.',
  'pp.',
  'approx.',
];

function isAbbreviationAt(text: string, periodIndex: number): boolean {
  const prefix = text.slice(Math.max(0, periodIndex - 12), periodIndex + 1);
  return ABBREVIATIONS.some((abbr) => prefix.endsWith(abbr));
}

/**
 * Splits a LaTeX draft into sentences while preserving exact [start, end)
 * character offsets and ignoring sentence-like punctuation inside locked
 * tokens (math, citations, code, URLs, comments) or standard abbreviations.
 */
export function splitLatexSentences(draft: string): RawSentenceSpan[] {
  const locked = extractLockedTokens(draft);
  const spans: RawSentenceSpan[] = [];

  const isInsideLocked = (idx: number): boolean =>
    locked.some((t) => idx >= t.start && idx < t.end);

  const pushSpan = (rawStart: number, rawEnd: number) => {
    let start = rawStart;
    let end = rawEnd;
    while (start < end && /\s/.test(draft[start])) start += 1;
    while (end > start && /\s/.test(draft[end - 1])) end -= 1;
    if (end > start) {
      spans.push({
        index: spans.length,
        text: draft.slice(start, end),
        start,
        end,
      });
    }
  };

  let sentenceStart = 0;

  for (let i = 0; i < draft.length; i += 1) {
    const ch = draft[i];

    // Blank line forces a paragraph/sentence boundary outside locked tokens
    if (ch === '\n' && !isInsideLocked(i)) {
      let j = i + 1;
      while (j < draft.length && (draft[j] === ' ' || draft[j] === '\t')) j += 1;
      if (j < draft.length && draft[j] === '\n') {
        pushSpan(sentenceStart, i);
        sentenceStart = j + 1;
        i = j;
        continue;
      }
    }

    if ((ch === '.' || ch === '!' || ch === '?') && !isInsideLocked(i)) {
      // Skip decimals like 34.2
      if (ch === '.' && i > 0 && /\d/.test(draft[i - 1]) && /\d/.test(draft[i + 1] ?? '')) {
        continue;
      }
      // Skip ellipses
      if (ch === '.' && (draft[i + 1] === '.' || draft[i - 1] === '.')) {
        continue;
      }
      // Skip abbreviations
      if (ch === '.' && isAbbreviationAt(draft, i)) {
        continue;
      }

      // Include trailing closing quotes/parens right after punctuation
      let endIdx = i + 1;
      while (endIdx < draft.length && /["')\]}]/.test(draft[endIdx]) && !isInsideLocked(endIdx)) {
        endIdx += 1;
      }

      // Check if followed by whitespace + uppercase letter / LaTeX command / end of text
      let lookahead = endIdx;
      while (lookahead < draft.length && /[ \t]/.test(draft[lookahead])) {
        lookahead += 1;
      }

      const isEndOfText = lookahead >= draft.length;
      const isNewline = draft[lookahead] === '\n';
      const nextChar = draft[lookahead];
      const startsNewSentence =
        isEndOfText ||
        isNewline ||
        /[A-Z"'(]/.test(nextChar ?? '') ||
        nextChar === '\\' ||
        nextChar === '%' ||
        nextChar === '$';

      if (startsNewSentence && endIdx > sentenceStart) {
        pushSpan(sentenceStart, endIdx);
        sentenceStart = endIdx;
        i = endIdx - 1;
      }
    }
  }

  pushSpan(sentenceStart, draft.length);

  // Guarantee at least one sentence span when draft is non-empty
  if (spans.length === 0 && draft.trim().length > 0) {
    const start = draft.search(/\S/);
    const end = draft.trimEnd().length;
    spans.push({
      index: 0,
      text: draft.slice(start, end),
      start,
      end,
    });
  }

  return spans;
}

/**
 * Verifies a single candidate replacement against immutable LaTeX tokens,
 * protected technical terms, no-op equality, and banned AI clichés.
 */
export function verifyCandidate(
  exactText: string,
  replacement: string,
  protectedTerms: string[],
): { valid: boolean; reason?: string } {
  if (typeof replacement !== 'string' || replacement.trim().length === 0) {
    return { valid: false, reason: 'Empty replacement' };
  }

  if (replacement === exactText) {
    return { valid: false, reason: 'Identical to original text' };
  }

  // Verify every locked LaTeX token present in exactText remains verbatim
  const spanLockedTokens = extractLockedTokens(exactText);
  const requiredLatexCounts = new Map<string, number>();
  for (const tok of spanLockedTokens) {
    requiredLatexCounts.set(tok.text, (requiredLatexCounts.get(tok.text) ?? 0) + 1);
  }
  for (const [tokenText, minCount] of requiredLatexCounts.entries()) {
    if (countExactOccurrences(replacement, tokenText) < minCount) {
      return { valid: false, reason: `Missing locked LaTeX token: ${tokenText}` };
    }
  }

  // Verify every protected term present in exactText remains verbatim (case-sensitive)
  const requiredTerms = findProtectedTermsInSpan(exactText, protectedTerms);
  for (const { term, count } of requiredTerms) {
    if (countTermOccurrences(replacement, term) < count) {
      return { valid: false, reason: `Altered protected term: ${term}` };
    }
  }

  // Guardrail against newly introduced generic AI clichés
  for (const pattern of AI_CLICHE_PATTERNS) {
    if (pattern.test(replacement) && !pattern.test(exactText)) {
      return { valid: false, reason: 'Contains disallowed cliché phrasing' };
    }
  }

  return { valid: true };
}

/**
 * Sanitizes and parses a comma- or newline-separated protected terms string.
 */
export function parseProtectedTerms(raw: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const part of raw.split(/[,\n]+/)) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      terms.push(trimmed);
    }
  }
  return terms;
}

/**
 * Segments a slice of text into plain runs and locked LaTeX tokens for visual rendering.
 */
export function segmentLockedLatex(
  text: string,
): Array<{ text: string; locked: boolean; kind?: LockedToken['kind'] }> {
  if (!text) return [];
  const tokens = extractLockedTokens(text);
  if (tokens.length === 0) return [{ text, locked: false }];

  const segments: Array<{ text: string; locked: boolean; kind?: LockedToken['kind'] }> = [];
  let cursor = 0;

  for (const tok of tokens) {
    if (tok.start > cursor) {
      segments.push({ text: text.slice(cursor, tok.start), locked: false });
    }
    segments.push({ text: tok.text, locked: true, kind: tok.kind });
    cursor = tok.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), locked: false });
  }

  return segments;
}
