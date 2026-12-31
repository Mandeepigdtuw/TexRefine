import { useEffect, useMemo, useState } from 'react';
import { DraftEditorPane } from './components/DraftEditorPane.tsx';
import { ReviewCanvas, type FilterValue } from './components/ReviewCanvas.tsx';
import { WelcomeBanner } from './components/WelcomeBanner.tsx';
import { parseProtectedTerms } from './lib/latexGuardrails.ts';
import { SAMPLE_DRAFT } from './lib/sampleDraft.ts';
import { applyAnnotationEdit } from './lib/spanAlignment.ts';
import {
  DEFAULT_DISCIPLINE,
  DEFAULT_PROTECTED_TERMS,
  OTHER_SECTION_VALUE,
  type AnalyzeResponse,
  type Annotation,
  type PaperSection,
  type ReviewSnapshot,
  type SentenceAnalysis,
} from './types/analysis.ts';

const STORAGE_DISCIPLINE_KEY = 'texrefine.discipline.v1';
const STORAGE_TERMS_KEY = 'texrefine.protectedTerms.v1';
const STORAGE_WELCOME_KEY = 'texrefine.welcomeDismissed.v1';

function readStoredFlag(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function readStoredString(key: string, fallback: string): string {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null && val.trim().length > 0 ? val : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  // Editor inputs (discipline & protectedTerms persisted in localStorage)
  const [discipline, setDiscipline] = useState<string>(() =>
    readStoredString(STORAGE_DISCIPLINE_KEY, DEFAULT_DISCIPLINE),
  );
  const [protectedTermsRaw, setProtectedTermsRaw] = useState<string>(() =>
    readStoredString(STORAGE_TERMS_KEY, DEFAULT_PROTECTED_TERMS.join(', ')),
  );
  const [section, setSection] = useState<PaperSection>('Evaluation');
  const [customSection, setCustomSection] = useState('');
  const [precedingContext, setPrecedingContext] = useState('');
  const [followingContext, setFollowingContext] = useState('');
  const [draft, setDraft] = useState('');
  const [showWelcome, setShowWelcome] = useState<boolean>(
    () => !readStoredFlag(STORAGE_WELCOME_KEY),
  );

  // Analysis & review state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);

  const [originalSnapshot, setOriginalSnapshot] = useState<ReviewSnapshot | null>(
    null,
  );
  const [workingDraft, setWorkingDraft] = useState('');
  const [sentences, setSentences] = useState<SentenceAnalysis[]>([]);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [undoStack, setUndoStack] = useState<ReviewSnapshot[]>([]);

  // Selection & preview controls
  const [activeFilter, setActiveFilter] = useState<FilterValue>('all');
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(
    null,
  );
  const [pinnedCandidateId, setPinnedCandidateId] = useState<string | null>(null);
  const [hoveredCandidateId, setHoveredCandidateId] = useState<string | null>(
    null,
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [analysisMeta, setAnalysisMeta] = useState<AnalyzeResponse['meta']>();

  const protectedTerms = useMemo(
    () => parseProtectedTerms(protectedTermsRaw),
    [protectedTermsRaw],
  );

  // Persist user preferences in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_DISCIPLINE_KEY, discipline);
    } catch {
      // Ignore storage quota errors
    }
  }, [discipline]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_TERMS_KEY, protectedTermsRaw);
    } catch {
      // Ignore storage quota errors
    }
  }, [protectedTermsRaw]);

  // Clear preview state when switching selected annotation
  const handleSelectAnnotation = (id: string) => {
    if (id === selectedAnnotationId) return;
    setSelectedAnnotationId(id);
    setPinnedCandidateId(null);
    setHoveredCandidateId(null);
  };

  // Escape clears pinned candidate preview
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinnedCandidateId(null);
        setHoveredCandidateId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
  };

  const handleDismissWelcome = () => {
    setShowWelcome(false);
    try {
      window.localStorage.setItem(STORAGE_WELCOME_KEY, '1');
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleLoadSample = () => {
    setSection(SAMPLE_DRAFT.section);
    setPrecedingContext(SAMPLE_DRAFT.precedingContext);
    setDraft(SAMPLE_DRAFT.draft);
    setFollowingContext(SAMPLE_DRAFT.followingContext);
    setError(null);
  };

  const handleTrySampleFromWelcome = () => {
    handleLoadSample();
    handleDismissWelcome();
  };

  const effectiveSection =
    section === OTHER_SECTION_VALUE ? customSection.trim() : section;

  const handleAnalyze = async () => {
    const trimmedDraft = draft.trim();
    if (!trimmedDraft) {
      setError('Paste a LaTeX paragraph or load the sample before analyzing.');
      return;
    }

    if (section === OTHER_SECTION_VALUE && !effectiveSection) {
      setError(
        'Enter a custom paper section name or choose one from the dropdown.',
      );
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setStatusNotice(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          draft: trimmedDraft,
          precedingContext: precedingContext.trim() || undefined,
          followingContext: followingContext.trim() || undefined,
          discipline: discipline.trim() || DEFAULT_DISCIPLINE,
          section: effectiveSection,
          protectedTerms,
        }),
      });

      const payload = (await response.json()) as AnalyzeResponse & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || `Analysis failed (${response.status}).`);
      }

      const initialSnapshot: ReviewSnapshot = {
        workingDraft: trimmedDraft,
        sentences: payload.sentences,
        annotations: payload.annotations,
      };

      setOriginalSnapshot(initialSnapshot);
      setWorkingDraft(trimmedDraft);
      setSentences(payload.sentences);
      setAnnotations(payload.annotations);
      setUndoStack([]);
      setHasAnalyzed(true);
      setActiveFilter('all');
      setSelectedAnnotationId(payload.annotations[0]?.id ?? null);
      setPinnedCandidateId(null);
      setHoveredCandidateId(null);
      setAnalysisMeta(payload.meta);

      if (payload.meta && payload.meta.droppedAnnotations > 0) {
        flashNotice(
          `Guardrail check filtered ${payload.meta.droppedAnnotations} suggestion${
            payload.meta.droppedAnnotations === 1 ? '' : 's'
          } that altered locked LaTeX or protected terms.`,
        );
      } else {
        setStatusNotice(null);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to reach analysis service.';
      setError(message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFilterChange = (nextFilter: FilterValue) => {
    setActiveFilter(nextFilter);
    setPinnedCandidateId(null);
    setHoveredCandidateId(null);

    const matching =
      nextFilter === 'all'
        ? annotations
        : annotations.filter((a) => a.category === nextFilter);
    if (!matching.some((a) => a.id === selectedAnnotationId)) {
      setSelectedAnnotationId(matching[0]?.id ?? null);
    }
  };

  const handlePinCandidate = (candidateId: string) => {
    setPinnedCandidateId((prev) => (prev === candidateId ? null : candidateId));
  };

  const handleApply = () => {
    if (!selectedAnnotationId || !pinnedCandidateId) return;

    const result = applyAnnotationEdit(
      workingDraft,
      sentences,
      annotations,
      selectedAnnotationId,
      pinnedCandidateId,
    );
    if (!result) {
      flashNotice('Could not apply edit because the underlying span changed.');
      return;
    }

    // Push current state onto Undo stack before mutating
    setUndoStack((prev) => [
      ...prev,
      { workingDraft, sentences, annotations },
    ]);

    setWorkingDraft(result.workingDraft);
    setSentences(result.sentences);
    setAnnotations(result.annotations);
    setPinnedCandidateId(null);
    setHoveredCandidateId(null);

    const nextVisible =
      activeFilter === 'all'
        ? result.annotations
        : result.annotations.filter((a) => a.category === activeFilter);
    setSelectedAnnotationId(nextVisible[0]?.id ?? null);

    if (result.removedOverlaps > 0) {
      flashNotice(
        `Applied change. Removed ${result.removedOverlaps} overlapping pending suggestion${
          result.removedOverlaps === 1 ? '' : 's'
        } and shifted downstream spans.`,
      );
    } else {
      flashNotice('Applied change and shifted downstream annotation offsets.');
    }
  };

  const handleDismiss = () => {
    if (!selectedAnnotationId) return;
    const remaining = annotations.filter((a) => a.id !== selectedAnnotationId);
    setAnnotations(remaining);
    setPinnedCandidateId(null);
    setHoveredCandidateId(null);

    const nextVisible =
      activeFilter === 'all'
        ? remaining
        : remaining.filter((a) => a.category === activeFilter);
    setSelectedAnnotationId(nextVisible[0]?.id ?? null);
    flashNotice('Dismissed suggestion.');
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setWorkingDraft(last.workingDraft);
    setSentences(last.sentences);
    setAnnotations(last.annotations);
    setPinnedCandidateId(null);
    setHoveredCandidateId(null);

    const nextVisible =
      activeFilter === 'all'
        ? last.annotations
        : last.annotations.filter((a) => a.category === activeFilter);
    setSelectedAnnotationId(nextVisible[0]?.id ?? null);
    flashNotice('Undid last apply.');
  };

  const handleRevert = () => {
    if (!originalSnapshot) return;
    setWorkingDraft(originalSnapshot.workingDraft);
    setSentences(originalSnapshot.sentences);
    setAnnotations(originalSnapshot.annotations);
    setUndoStack([]);
    setPinnedCandidateId(null);
    setHoveredCandidateId(null);

    const nextVisible =
      activeFilter === 'all'
        ? originalSnapshot.annotations
        : originalSnapshot.annotations.filter(
            (a) => a.category === activeFilter,
          );
    setSelectedAnnotationId(nextVisible[0]?.id ?? null);
    flashNotice('Reverted to original analyzed draft.');
  };

  const handleSendToEditor = () => {
    if (!hasAnalyzed) return;
    setDraft(workingDraft);
    flashNotice('Copied refined draft back into the editor for manual edits.');
  };

  const canRevert =
    originalSnapshot !== null &&
    (workingDraft !== originalSnapshot.workingDraft ||
      annotations.length !== originalSnapshot.annotations.length ||
      undoStack.length > 0);

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      {/* Clean single-row Top Bar */}
      <header className="bg-surface border-b border-border-hairline px-6 py-3.5">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0">
            TexRefine
          </span>

          <div className="hidden sm:flex items-center gap-2 text-xs text-ink-muted truncate">
            <span>{effectiveSection || 'Custom Section'}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate max-w-[420px]">
              {discipline || DEFAULT_DISCIPLINE}
            </span>
          </div>

          <div className="flex items-center gap-4 text-xs text-ink-muted whitespace-nowrap shrink-0 tabular-nums">
            {hasAnalyzed && analysisMeta ? (
              <span>
                {sentences.length} {sentences.length === 1 ? 'sentence' : 'sentences'} ·{' '}
                {analysisMeta.lockedTokenCount} locked
              </span>
            ) : (
              <span>LaTeX Refinement</span>
            )}
            {!showWelcome && (
              <button
                type="button"
                onClick={() => setShowWelcome(true)}
                className="font-medium text-accent hover:text-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Guide
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Split-Screen Workspace */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5">
        {showWelcome && (
          <WelcomeBanner
            onDismiss={handleDismissWelcome}
            onTrySample={handleTrySampleFromWelcome}
          />
        )}
        <div
          className={`grid grid-cols-1 lg:grid-cols-[minmax(360px,41%)_1fr] gap-5 items-stretch ${
            showWelcome ? 'min-h-[600px]' : 'min-h-[calc(100vh-100px)]'
          }`}
        >
          <DraftEditorPane
            discipline={discipline}
            onDisciplineChange={setDiscipline}
            section={section}
            onSectionChange={setSection}
            customSection={customSection}
            onCustomSectionChange={setCustomSection}
            precedingContext={precedingContext}
            onPrecedingContextChange={setPrecedingContext}
            followingContext={followingContext}
            onFollowingContextChange={setFollowingContext}
            draft={draft}
            onDraftChange={setDraft}
            protectedTermsRaw={protectedTermsRaw}
            onProtectedTermsRawChange={setProtectedTermsRaw}
            onLoadSample={handleLoadSample}
            onAnalyze={handleAnalyze}
            isAnalyzing={isAnalyzing}
            error={error}
          />

          <ReviewCanvas
            hasAnalyzed={hasAnalyzed}
            isAnalyzing={isAnalyzing}
            workingDraft={workingDraft}
            sentences={sentences}
            annotations={annotations}
            protectedTerms={protectedTerms}
            activeFilter={activeFilter}
            onFilterChange={handleFilterChange}
            selectedAnnotationId={selectedAnnotationId}
            onSelectAnnotation={handleSelectAnnotation}
            hoveredCandidateId={hoveredCandidateId}
            pinnedCandidateId={pinnedCandidateId}
            onHoverCandidate={setHoveredCandidateId}
            onPinCandidate={handlePinCandidate}
            onApply={handleApply}
            onDismiss={handleDismiss}
            onUndo={handleUndo}
            canUndo={undoStack.length > 0}
            onRevert={handleRevert}
            canRevert={canRevert}
            onSendToEditor={handleSendToEditor}
            onLoadAndAnalyzeHint={handleLoadSample}
            statusNotice={statusNotice}
          />
        </div>
      </main>
    </div>
  );
}
