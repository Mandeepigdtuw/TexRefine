import type { Annotation, SentenceAnalysis } from '../types/analysis.ts';
import type { RawSentenceSpan } from './latexGuardrails.ts';

/**
 * Resolves exact global { start, end } character offsets for exactText
 * inside a target sentence (falling back to the full draft if needed).
 */
export function resolveSpanOffset(
  draft: string,
  sentences: RawSentenceSpan[],
  sentenceIndex: number,
  exactText: string,
  occurrence = 1,
): { start: number; end: number; sentenceIndex: number } | null {
  if (!exactText || exactText.trim().length === 0) return null;

  const targetOccurrence = Math.max(1, Math.floor(occurrence || 1));

  const findNth = (haystack: string, needle: string, n: number): number => {
    let found = 0;
    let searchFrom = 0;
    let lastMatch = -1;
    while (searchFrom <= haystack.length - needle.length) {
      const idx = haystack.indexOf(needle, searchFrom);
      if (idx === -1) break;
      found += 1;
      lastMatch = idx;
      if (found === n) return idx;
      searchFrom = idx + 1;
    }
    return lastMatch;
  };

  // First try the specified sentence
  const sentence = sentences.find((s) => s.index === sentenceIndex);
  if (sentence) {
    const localIdx = findNth(sentence.text, exactText, targetOccurrence);
    if (localIdx !== -1) {
      const start = sentence.start + localIdx;
      const end = start + exactText.length;
      if (draft.slice(start, end) === exactText) {
        return { start, end, sentenceIndex: sentence.index };
      }
    }
  }

  // Fallback: locate exact match anywhere in the draft and map to enclosing sentence
  const globalIdx = findNth(draft, exactText, targetOccurrence);
  if (globalIdx !== -1) {
    const end = globalIdx + exactText.length;
    const owner =
      sentences.find((s) => globalIdx >= s.start && end <= s.end) ??
      sentences.find((s) => globalIdx >= s.start && globalIdx < s.end);
    return {
      start: globalIdx,
      end,
      sentenceIndex: owner ? owner.index : sentenceIndex,
    };
  }

  return null;
}

/**
 * Applies a single candidate replacement to workingDraft, removes overlapping
 * pending annotations, and shifts downstream annotation & sentence offsets by delta.
 */
export function applyAnnotationEdit(
  workingDraft: string,
  sentences: SentenceAnalysis[],
  annotations: Annotation[],
  annotationId: string,
  candidateId: string,
): {
  workingDraft: string;
  sentences: SentenceAnalysis[];
  annotations: Annotation[];
  removedOverlaps: number;
} | null {
  const target = annotations.find((a) => a.id === annotationId);
  if (!target) return null;

  const candidate = target.candidates.find((c) => c.id === candidateId);
  if (!candidate) return null;

  // Verify the slice still matches exactText before mutating
  if (workingDraft.slice(target.start, target.end) !== target.exactText) {
    return null;
  }

  const nextDraft =
    workingDraft.slice(0, target.start) +
    candidate.replacement +
    workingDraft.slice(target.end);

  const delta = candidate.replacement.length - (target.end - target.start);

  let removedOverlaps = 0;
  const nextAnnotations: Annotation[] = [];

  for (const ann of annotations) {
    if (ann.id === target.id) continue;

    const overlaps = ann.start < target.end && ann.end > target.start;
    if (overlaps) {
      removedOverlaps += 1;
      continue;
    }

    if (ann.start >= target.end) {
      nextAnnotations.push({
        ...ann,
        start: ann.start + delta,
        end: ann.end + delta,
      });
    } else {
      nextAnnotations.push(ann);
    }
  }

  const nextSentences: SentenceAnalysis[] = sentences.map((sent) => {
    if (sent.start >= target.end) {
      return {
        ...sent,
        start: sent.start + delta,
        end: sent.end + delta,
      };
    }
    if (target.start >= sent.start && target.end <= sent.end) {
      const nextEnd = sent.end + delta;
      return {
        ...sent,
        end: nextEnd,
        text: nextDraft.slice(sent.start, nextEnd),
      };
    }
    return sent;
  });

  nextAnnotations.sort((a, b) => a.start - b.start || a.end - b.end);

  return {
    workingDraft: nextDraft,
    sentences: nextSentences,
    annotations: nextAnnotations,
    removedOverlaps,
  };
}

/**
 * Deduplicates overlapping annotations by preferring earlier starts and tighter spans.
 */
export function resolveOverlappingAnnotations(annotations: Annotation[]): Annotation[] {
  const sorted = [...annotations].sort(
    (a, b) => a.start - b.start || a.end - a.start - (b.end - b.start),
  );
  const kept: Annotation[] = [];
  let cursor = 0;

  for (const ann of sorted) {
    if (ann.start >= cursor) {
      kept.push(ann);
      cursor = ann.end;
    }
  }

  return kept;
}
