import { Fragment, useMemo, useState } from 'react';
import {
  ArrowLeftToLine,
  Check,
  Copy,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { segmentLockedLatex } from '../lib/latexGuardrails.ts';
import {
  CATEGORY_META,
  type Annotation,
  type AnnotationCategory,
  type SentenceAnalysis,
} from '../types/analysis.ts';
import { SuggestionInspector } from './SuggestionInspector.tsx';

export type FilterValue = 'all' | AnnotationCategory;

const FILTER_OPTIONS: Array<{ id: FilterValue; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'transition', label: CATEGORY_META.transition.filterLabel },
  { id: 'vagueness_precision', label: CATEGORY_META.vagueness_precision.filterLabel },
  { id: 'hedging_claims', label: CATEGORY_META.hedging_claims.filterLabel },
  { id: 'vocabulary', label: CATEGORY_META.vocabulary.filterLabel },
];

interface ReviewCanvasProps {
  hasAnalyzed: boolean;
  isAnalyzing: boolean;
  workingDraft: string;
  sentences: SentenceAnalysis[];
  annotations: Annotation[];
  protectedTerms: string[];
  activeFilter: FilterValue;
  onFilterChange: (filter: FilterValue) => void;
  selectedAnnotationId: string | null;
  onSelectAnnotation: (id: string) => void;
  hoveredCandidateId: string | null;
  pinnedCandidateId: string | null;
  onHoverCandidate: (id: string | null) => void;
  onPinCandidate: (id: string) => void;
  onApply: () => void;
  onDismiss: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onRevert: () => void;
  canRevert: boolean;
  onSendToEditor: () => void;
  onLoadAndAnalyzeHint: () => void;
  statusNotice: string | null;
}

function renderLatexAwareText(text: string, keyPrefix: string) {
  const segments = segmentLockedLatex(text);
  return segments.map((seg, i) =>
    seg.locked ? (
      <span
        key={`${keyPrefix}-lock-${i}`}
        title={`Locked LaTeX (${seg.kind})`}
        className="text-ink-secondary bg-surface-subtle/90 rounded px-0.5 whitespace-pre-wrap"
      >
        {seg.text}
      </span>
    ) : (
      <Fragment key={`${keyPrefix}-txt-${i}`}>{seg.text}</Fragment>
    ),
  );
}

export function ReviewCanvas({
  hasAnalyzed,
  isAnalyzing,
  workingDraft,
  sentences,
  annotations,
  protectedTerms,
  activeFilter,
  onFilterChange,
  selectedAnnotationId,
  onSelectAnnotation,
  hoveredCandidateId,
  pinnedCandidateId,
  onHoverCandidate,
  onPinCandidate,
  onApply,
  onDismiss,
  onUndo,
  canUndo,
  onRevert,
  canRevert,
  onSendToEditor,
  onLoadAndAnalyzeHint,
  statusNotice,
}: ReviewCanvasProps) {
  const [copied, setCopied] = useState(false);

  const countsByCategory = useMemo(() => {
    const counts: Record<FilterValue, number> = {
      all: annotations.length,
      transition: 0,
      vagueness_precision: 0,
      hedging_claims: 0,
      vocabulary: 0,
    };
    for (const ann of annotations) {
      counts[ann.category] += 1;
    }
    return counts;
  }, [annotations]);

  const visibleAnnotations = useMemo(() => {
    if (activeFilter === 'all') return annotations;
    return annotations.filter((a) => a.category === activeFilter);
  }, [annotations, activeFilter]);

  const selectedAnnotation = useMemo(
    () => visibleAnnotations.find((a) => a.id === selectedAnnotationId) ?? null,
    [visibleAnnotations, selectedAnnotationId],
  );

  const selectedIndex = selectedAnnotation
    ? visibleAnnotations.findIndex((a) => a.id === selectedAnnotation.id)
    : -1;

  const selectedSentence = selectedAnnotation
    ? sentences.find((s) => s.index === selectedAnnotation.sentenceIndex)
    : undefined;

  const previewCandidate = useMemo(() => {
    if (!selectedAnnotation) return null;
    const candidateId = hoveredCandidateId ?? pinnedCandidateId;
    if (!candidateId) return null;
    return (
      selectedAnnotation.candidates.find((c) => c.id === candidateId) ?? null
    );
  }, [selectedAnnotation, hoveredCandidateId, pinnedCandidateId]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(workingDraft);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback copy via temporary textarea
      const ta = document.createElement('textarea');
      ta.value = workingDraft;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handlePrev = () => {
    if (visibleAnnotations.length === 0) return;
    const prevIdx =
      selectedIndex <= 0 ? visibleAnnotations.length - 1 : selectedIndex - 1;
    onSelectAnnotation(visibleAnnotations[prevIdx].id);
  };

  const handleNext = () => {
    if (visibleAnnotations.length === 0) return;
    const nextIdx =
      selectedIndex >= visibleAnnotations.length - 1 ? 0 : selectedIndex + 1;
    onSelectAnnotation(visibleAnnotations[nextIdx].id);
  };

  const renderAnnotatedDocument = () => {
    if (!workingDraft) return null;

    const sortedSentences = [...sentences].sort((a, b) => a.start - b.start);
    const elements: React.ReactNode[] = [];
    let docCursor = 0;

    for (const sent of sortedSentences) {
      if (sent.start > docCursor) {
        elements.push(
          <Fragment key={`gap-${docCursor}`}>
            {workingDraft.slice(docCursor, sent.start)}
          </Fragment>,
        );
      }

      // Subtle inline Sentence Role label at sentence start
      elements.push(
        <span
          key={`role-${sent.index}`}
          title={sent.roleNote || `Sentence ${sent.index + 1}: ${sent.role}`}
          className="inline-block mr-1.5 align-baseline font-sans text-[11px] font-medium tracking-tight text-ink-muted select-none"
        >
          [{sent.role}]
        </span>,
      );

      // Render spans within this sentence
      const sentAnnotations = visibleAnnotations
        .filter((a) => a.start >= sent.start && a.end <= sent.end)
        .sort((a, b) => a.start - b.start);

      let cursor = sent.start;
      for (const ann of sentAnnotations) {
        if (ann.start < cursor) continue;

        if (ann.start > cursor) {
          elements.push(
            <Fragment key={`plain-${cursor}`}>
              {renderLatexAwareText(
                workingDraft.slice(cursor, ann.start),
                `plain-${cursor}`,
              )}
            </Fragment>,
          );
        }

        const meta = CATEGORY_META[ann.category];
        const isSelected = selectedAnnotation?.id === ann.id;
        const showInlineDiff = isSelected && previewCandidate !== null;

        if (showInlineDiff && previewCandidate) {
          elements.push(
            <button
              key={`ann-${ann.id}`}
              type="button"
              onClick={() => onSelectAnnotation(ann.id)}
              aria-label={`Previewing ${meta.label} suggestion`}
              className="inline text-left font-mono rounded px-0.5 cursor-pointer bg-surface-subtle/60 align-baseline"
            >
              <del className="bg-[#FFE4E6] text-[#9F1239] line-through decoration-[#BE123C] rounded-sm px-0.5 mr-1">
                {ann.exactText}
              </del>
              <ins className="bg-[#DCFCE7] text-[#166534] no-underline rounded-sm px-0.5 font-medium">
                {previewCandidate.replacement}
              </ins>
            </button>,
          );
        } else {
          elements.push(
            <button
              key={`ann-${ann.id}`}
              type="button"
              onClick={() => onSelectAnnotation(ann.id)}
              aria-pressed={isSelected}
              title={`${meta.label} — click to inspect`}
              className={`inline text-left font-mono annotation-underline annotation-${ann.category} rounded-sm px-0.5 transition-colors cursor-pointer align-baseline ${
                isSelected
                  ? `${meta.activeBgClass} text-ink`
                  : `${meta.hoverBgClass} text-ink`
              }`}
            >
              {ann.exactText}
            </button>,
          );
        }

        cursor = ann.end;
      }

      if (cursor < sent.end) {
        elements.push(
          <Fragment key={`tail-${sent.index}-${cursor}`}>
            {renderLatexAwareText(
              workingDraft.slice(cursor, sent.end),
              `tail-${sent.index}-${cursor}`,
            )}
          </Fragment>,
        );
      }

      docCursor = sent.end;
    }

    if (docCursor < workingDraft.length) {
      elements.push(
        <Fragment key={`end-${docCursor}`}>
          {renderLatexAwareText(
            workingDraft.slice(docCursor),
            `end-${docCursor}`,
          )}
        </Fragment>,
      );
    }

    return elements;
  };

  return (
    <section
      aria-label="Review and apply refinement suggestions"
      className="flex flex-col bg-surface border border-border-hairline rounded-xl overflow-hidden"
    >
      {/* Top Toolbar */}
      <div className="border-b border-border-hairline px-5 py-3.5 space-y-3 bg-surface">
        {/* Title & Action Controls Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-display text-sm font-semibold text-ink tracking-tight whitespace-nowrap">
              Review &amp; Apply
            </h2>
            {hasAnalyzed && !isAnalyzing && (
              <>
                <span className="text-border-strong" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
                  {annotations.length}{' '}
                  {annotations.length === 1 ? 'suggestion' : 'suggestions'} remaining
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo || isAnalyzing}
              title="Undo Last Apply"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary bg-canvas hover:bg-surface-subtle hover:text-ink disabled:opacity-45 disabled:pointer-events-none border border-border-hairline rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              Undo Last Apply
            </button>
            <button
              type="button"
              onClick={onRevert}
              disabled={!canRevert || isAnalyzing}
              title="Revert to Original"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary bg-canvas hover:bg-surface-subtle hover:text-ink disabled:opacity-45 disabled:pointer-events-none border border-border-hairline rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              Revert to Original
            </button>
            <button
              type="button"
              onClick={onSendToEditor}
              disabled={!hasAnalyzed || isAnalyzing}
              title="Send current draft back to Editor"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-ink-secondary bg-canvas hover:bg-surface-subtle hover:text-ink disabled:opacity-45 disabled:pointer-events-none border border-border-hairline rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeftToLine className="w-3.5 h-3.5" aria-hidden="true" />
              Send to Editor
            </button>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!hasAnalyzed || isAnalyzing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-ink bg-surface hover:bg-surface-subtle disabled:opacity-45 disabled:pointer-events-none border border-border-strong rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#166534]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy Clean LaTeX
                </>
              )}
            </button>
          </div>
        </div>

        {/* 1-to-1 Category Filter Segmented Control */}
        <div
          role="tablist"
          aria-label="Filter suggestions by category"
          className="flex flex-wrap items-center gap-1 p-1 bg-canvas rounded-lg border border-border-hairline"
        >
          {FILTER_OPTIONS.map((opt) => {
            const isActive = activeFilter === opt.id;
            const count = countsByCategory[opt.id];
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onFilterChange(opt.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-surface text-ink border border-border-hairline'
                    : 'text-ink-muted hover:text-ink border border-transparent'
                }`}
              >
                {opt.id !== 'all' && (
                  <span
                    aria-hidden="true"
                    className={`w-3 inline-block annotation-underline annotation-${opt.id}`}
                    style={{ height: '2px', lineHeight: 0 }}
                  >
                    &nbsp;
                  </span>
                )}
                <span>{opt.label}</span>
                {hasAnalyzed && (
                  <span
                    className={`tabular-nums text-[11px] ${
                      isActive ? 'text-ink-secondary' : 'text-ink-muted/80'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Annotated Manuscript Area */}
      <div className="flex-1 flex flex-col overflow-y-auto workspace-scroll">
        {isAnalyzing ? (
          <div className="p-6 space-y-4 animate-pulse" aria-busy="true">
            <div className="h-3.5 w-36 bg-surface-subtle rounded" />
            <div className="space-y-3 pt-1">
              <div className="h-4 w-full bg-surface-subtle rounded" />
              <div className="h-4 w-[94%] bg-surface-subtle rounded" />
              <div className="h-4 w-[88%] bg-surface-subtle rounded" />
              <div className="h-4 w-[96%] bg-surface-subtle rounded" />
              <div className="h-4 w-[72%] bg-surface-subtle rounded" />
            </div>
            <p className="pt-2 text-xs text-ink-muted">
              Mapping sentence roles, checking LaTeX guardrails, and preparing span-level refinements…
            </p>
          </div>
        ) : !hasAnalyzed ? (
          <div className="flex-1 flex flex-col items-center justify-center px-8 py-16 text-center max-w-lg mx-auto space-y-4">
            <h3 className="font-display text-base font-semibold text-ink tracking-tight">
              Ready for line-by-line review
            </h3>
            <p className="text-sm text-ink-muted leading-relaxed">
              Paste a draft LaTeX paragraph on the left and click{' '}
              <span className="font-medium text-ink">Analyze Draft</span>. Sentence
              roles, locked citations, and span-level refinement candidates will
              appear here with inline diff previews.
            </p>
            <button
              type="button"
              onClick={onLoadAndAnalyzeHint}
              className="px-4 py-2 text-xs font-medium text-accent bg-accent-soft hover:bg-[#E0E7FF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Load sample LaTeX snippet
            </button>
          </div>
        ) : (
          <>
            {/* Status notice bar (quiet, contextual) */}
            {statusNotice && (
              <div
                role="status"
                className="px-5 py-2 text-xs text-ink-secondary bg-canvas border-b border-border-hairline"
              >
                {statusNotice}
              </div>
            )}

            {/* Annotated Paragraph View */}
            <div className="p-6 flex-1">
              <div className="font-mono text-[14px] leading-[2.05] text-ink whitespace-pre-wrap break-words max-w-[76ch]">
                {renderAnnotatedDocument()}
              </div>

              {/* Quiet Underline Legend */}
              <div className="mt-7 pt-4 border-t border-border-hairline flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-muted">
                <span>Underline key:</span>
                {(['transition', 'vagueness_precision', 'hedging_claims', 'vocabulary'] as AnnotationCategory[]).map(
                  (cat) => (
                    <span
                      key={cat}
                      className={`annotation-underline annotation-${cat} text-ink-secondary`}
                    >
                      {CATEGORY_META[cat].label} ({CATEGORY_META[cat].underlineLabel})
                    </span>
                  ),
                )}
                <span className="bg-surface-subtle text-ink-secondary px-1 rounded">
                  \cite · $math$ locked
                </span>
              </div>
            </div>

            {/* Focused Suggestion Card */}
            {selectedAnnotation ? (
              <SuggestionInspector
                annotation={selectedAnnotation}
                sentence={selectedSentence}
                protectedTerms={protectedTerms}
                hoveredCandidateId={hoveredCandidateId}
                pinnedCandidateId={pinnedCandidateId}
                onHoverCandidate={onHoverCandidate}
                onPinCandidate={onPinCandidate}
                onApply={onApply}
                onDismiss={onDismiss}
                currentIndex={selectedIndex}
                totalVisible={visibleAnnotations.length}
                onPrev={handlePrev}
                onNext={handleNext}
              />
            ) : (
              <div className="border-t border-border-hairline bg-canvas/50 px-5 py-4 text-xs text-ink-muted">
                {visibleAnnotations.length > 0
                  ? 'Click any underlined phrase above to inspect the diagnosis and preview candidate replacements.'
                  : activeFilter === 'all'
                    ? 'All flagged suggestions have been reviewed. Send to Editor to refine further or copy your clean LaTeX.'
                    : `No pending suggestions in ${CATEGORY_META[activeFilter].filterLabel}.`}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
