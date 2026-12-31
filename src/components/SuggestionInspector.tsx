import {
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  X,
} from 'lucide-react';
import {
  findLockedTokensInSpan,
  findProtectedTermsInSpan,
} from '../lib/latexGuardrails.ts';
import {
  CATEGORY_META,
  type Annotation,
  type SentenceAnalysis,
} from '../types/analysis.ts';

interface SuggestionInspectorProps {
  annotation: Annotation;
  sentence: SentenceAnalysis | undefined;
  protectedTerms: string[];
  hoveredCandidateId: string | null;
  pinnedCandidateId: string | null;
  onHoverCandidate: (candidateId: string | null) => void;
  onPinCandidate: (candidateId: string) => void;
  onApply: () => void;
  onDismiss: () => void;
  currentIndex: number;
  totalVisible: number;
  onPrev: () => void;
  onNext: () => void;
}

export function SuggestionInspector({
  annotation,
  sentence,
  protectedTerms,
  hoveredCandidateId,
  pinnedCandidateId,
  onHoverCandidate,
  onPinCandidate,
  onApply,
  onDismiss,
  currentIndex,
  totalVisible,
  onPrev,
  onNext,
}: SuggestionInspectorProps) {
  const meta = CATEGORY_META[annotation.category];
  const lockedInSpan = findLockedTokensInSpan(annotation.exactText);
  const protectedInSpan = findProtectedTermsInSpan(
    annotation.exactText,
    protectedTerms,
  );
  const activeCandidateId = pinnedCandidateId ?? hoveredCandidateId;
  const canApply = Boolean(pinnedCandidateId);

  return (
    <article
      aria-label="Selected suggestion details"
      className="border-t border-border-hairline bg-canvas/60 px-5 py-5 space-y-4"
    >
      {/* Inspector Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs min-w-0">
          <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
          <span className="text-border-strong" aria-hidden="true">
            ·
          </span>
          <span className="text-ink-muted tabular-nums">
            Sentence {annotation.sentenceIndex + 1}
          </span>
          {sentence?.role && (
            <>
              <span className="text-border-strong" aria-hidden="true">
                ·
              </span>
              <span className="text-ink-secondary font-medium">
                {sentence.role}
              </span>
            </>
          )}
        </div>

        {/* Prev / Next Navigation */}
        {totalVisible > 1 && (
          <div className="flex items-center gap-1 text-xs text-ink-muted tabular-nums shrink-0">
            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous suggestion"
              className="p-1 rounded hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="px-1">
              {currentIndex + 1} / {totalVisible}
            </span>
            <button
              type="button"
              onClick={onNext}
              aria-label="Next suggestion"
              className="p-1 rounded hover:bg-surface-subtle hover:text-ink transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Original span + Diagnosis */}
      <div className="space-y-2">
        <p className="text-sm text-ink leading-relaxed">{annotation.diagnosis}</p>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
          <span>
            Flagged:{' '}
            <code className="font-mono text-[#9F1239] bg-[#FFF1F2] px-1.5 py-0.5 rounded">
              {annotation.exactText}
            </code>
          </span>
          {(lockedInSpan.length > 0 || protectedInSpan.length > 0) && (
            <span className="inline-flex items-center gap-1 text-ink-secondary">
              <Lock className="w-3 h-3 text-ink-muted" aria-hidden="true" />
              Preserves verbatim:{' '}
              <span className="font-mono text-[11px]">
                {[
                  ...lockedInSpan.map((t) => t.text),
                  ...protectedInSpan.map((t) => t.term),
                ].join(', ')}
              </span>
            </span>
          )}
        </div>
      </div>

      {/* Candidates List */}
      <div className="space-y-2">
        <p className="text-[11px] text-ink-muted">
          Hover a candidate to preview inline; click to pin it before applying.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {annotation.candidates.map((cand) => {
            const isPinned = pinnedCandidateId === cand.id;
            const isPreviewed = activeCandidateId === cand.id;
            return (
              <button
                key={cand.id}
                type="button"
                onMouseEnter={() => onHoverCandidate(cand.id)}
                onMouseLeave={() => onHoverCandidate(null)}
                onFocus={() => onHoverCandidate(cand.id)}
                onBlur={() => onHoverCandidate(null)}
                onClick={() => onPinCandidate(cand.id)}
                aria-pressed={isPinned}
                className={`text-left p-3.5 rounded-lg border transition-all cursor-pointer flex flex-col gap-1.5 ${
                  isPinned
                    ? 'bg-accent-soft border-accent ring-1 ring-accent/25'
                    : isPreviewed
                      ? 'bg-surface border-border-strong'
                      : 'bg-surface border-border-hairline hover:border-border-strong'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[12.5px] leading-snug text-ink font-medium break-words">
                    {cand.replacement}
                  </span>
                  {isPinned && (
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-accent shrink-0">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      Pinned
                    </span>
                  )}
                </div>
                <span className="text-xs text-ink-muted leading-snug">
                  {cand.nuance}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onDismiss}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
          Dismiss
        </button>

        <button
          type="button"
          onClick={onApply}
          disabled={!canApply}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover disabled:bg-border-strong disabled:text-ink-muted disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Check className="w-3.5 h-3.5" aria-hidden="true" />
          {canApply ? 'Apply Candidate' : 'Select a Candidate to Apply'}
        </button>
      </div>
    </article>
  );
}
