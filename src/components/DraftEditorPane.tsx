import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FileText, Loader2, Shield } from 'lucide-react';
import { extractLockedTokens, parseProtectedTerms } from '../lib/latexGuardrails.ts';
import {
  DEFAULT_DISCIPLINE,
  DEFAULT_PROTECTED_TERMS,
  OTHER_SECTION_VALUE,
  PAPER_SECTIONS,
  type PaperSection,
} from '../types/analysis.ts';

interface DraftEditorPaneProps {
  discipline: string;
  onDisciplineChange: (val: string) => void;
  section: PaperSection;
  onSectionChange: (val: PaperSection) => void;
  customSection: string;
  onCustomSectionChange: (val: string) => void;
  precedingContext: string;
  onPrecedingContextChange: (val: string) => void;
  followingContext: string;
  onFollowingContextChange: (val: string) => void;
  draft: string;
  onDraftChange: (val: string) => void;
  protectedTermsRaw: string;
  onProtectedTermsRawChange: (val: string) => void;
  onLoadSample: () => void;
  onAnalyze: () => void;
  isAnalyzing: boolean;
  error: string | null;
}

export function DraftEditorPane({
  discipline,
  onDisciplineChange,
  section,
  onSectionChange,
  customSection,
  onCustomSectionChange,
  precedingContext,
  onPrecedingContextChange,
  followingContext,
  onFollowingContextChange,
  draft,
  onDraftChange,
  protectedTermsRaw,
  onProtectedTermsRawChange,
  onLoadSample,
  onAnalyze,
  isAnalyzing,
  error,
}: DraftEditorPaneProps) {
  const [contextOpen, setContextOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);

  const lockedTokens = useMemo(() => extractLockedTokens(draft), [draft]);
  const protectedTerms = useMemo(
    () => parseProtectedTerms(protectedTermsRaw),
    [protectedTermsRaw],
  );
  const hasContext =
    precedingContext.trim().length > 0 || followingContext.trim().length > 0;

  return (
    <section
      aria-label="Draft input and analysis controls"
      className="flex flex-col bg-surface border border-border-hairline rounded-xl overflow-hidden"
    >
      {/* Pane header */}
      <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-border-hairline bg-surface">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="font-display text-sm font-semibold text-ink tracking-tight whitespace-nowrap">
            Edit Draft
          </h2>
          <span className="text-border-strong" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-ink-muted truncate">
            Input &amp; guardrails
          </span>
        </div>
        <button
          type="button"
          onClick={onLoadSample}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          Load Sample
        </button>
      </div>

      {/* Scrollable form body */}
      <div className="flex-1 overflow-y-auto workspace-scroll p-5 space-y-5">
        {/* Discipline & Section */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="discipline-input"
              className="block text-xs font-medium text-ink-secondary"
            >
              Discipline / Research Focus
            </label>
            <input
              id="discipline-input"
              type="text"
              value={discipline}
              onChange={(e) => onDisciplineChange(e.target.value)}
              placeholder={DEFAULT_DISCIPLINE}
              className="w-full px-3 py-2 text-sm text-ink bg-canvas border border-border-hairline rounded-lg placeholder:text-ink-muted focus:bg-surface focus:border-accent transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="section-select"
              className="block text-xs font-medium text-ink-secondary"
            >
              Paper Section
            </label>
            <select
              id="section-select"
              value={section}
              onChange={(e) => onSectionChange(e.target.value as PaperSection)}
              className="w-full px-3 py-2 text-sm text-ink bg-canvas border border-border-hairline rounded-lg focus:bg-surface focus:border-accent transition-colors cursor-pointer"
            >
              {PAPER_SECTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
              <option value={OTHER_SECTION_VALUE}>Other (custom)</option>
            </select>

            {section === OTHER_SECTION_VALUE && (
              <div className="pt-1.5 space-y-1">
                <label
                  htmlFor="custom-section-input"
                  className="block text-[11px] text-ink-muted"
                >
                  Custom section name
                </label>
                <input
                  id="custom-section-input"
                  type="text"
                  value={customSection}
                  onChange={(e) => onCustomSectionChange(e.target.value)}
                  maxLength={100}
                  placeholder="e.g., Methodology, System Architecture, Case Study"
                  className="w-full px-3 py-2 text-sm text-ink bg-canvas border border-border-hairline rounded-lg placeholder:text-ink-muted focus:bg-surface focus:border-accent transition-colors"
                  autoFocus
                />
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Context */}
        <div className="border-t border-border-hairline pt-4">
          <button
            type="button"
            onClick={() => setContextOpen((prev) => !prev)}
            aria-expanded={contextOpen}
            className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              {contextOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              )}
              Surrounding Context (Optional)
            </span>
            <span className="text-ink-muted font-normal tabular-nums">
              {hasContext ? 'Provided' : 'None'}
            </span>
          </button>

          {contextOpen && (
            <div className="mt-3 space-y-3">
              <div className="space-y-1">
                <label
                  htmlFor="preceding-context"
                  className="block text-xs text-ink-muted"
                >
                  Preceding paragraph or sentences
                </label>
                <textarea
                  id="preceding-context"
                  rows={3}
                  value={precedingContext}
                  onChange={(e) => onPrecedingContextChange(e.target.value)}
                  placeholder="Optional text appearing immediately before this draft..."
                  className="w-full px-3 py-2 font-mono text-xs leading-relaxed text-ink bg-canvas border border-border-hairline rounded-lg placeholder:text-ink-muted/75 focus:bg-surface focus:border-accent transition-colors resize-y"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="following-context"
                  className="block text-xs text-ink-muted"
                >
                  Following paragraph or sentences
                </label>
                <textarea
                  id="following-context"
                  rows={3}
                  value={followingContext}
                  onChange={(e) => onFollowingContextChange(e.target.value)}
                  placeholder="Optional text appearing immediately after this draft..."
                  className="w-full px-3 py-2 font-mono text-xs leading-relaxed text-ink bg-canvas border border-border-hairline rounded-lg placeholder:text-ink-muted/75 focus:bg-surface focus:border-accent transition-colors resize-y"
                />
              </div>
            </div>
          )}
        </div>

        {/* Main Draft LaTeX Input */}
        <div className="border-t border-border-hairline pt-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="draft-latex"
              className="text-xs font-medium text-ink-secondary"
            >
              Draft LaTeX
            </label>
            <span className="text-xs text-ink-muted tabular-nums">
              {draft.length} chars · {lockedTokens.length} locked{' '}
              {lockedTokens.length === 1 ? 'token' : 'tokens'}
            </span>
          </div>
          <textarea
            id="draft-latex"
            rows={10}
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            placeholder="Paste a LaTeX paragraph or sentence here. Commands such as \cite{...}, \ref{...}, $...$, and \texttt{...} are locked automatically."
            className="w-full px-3.5 py-3 font-mono text-[13px] leading-[1.7] text-ink bg-canvas border border-border-hairline rounded-lg placeholder:text-ink-muted/75 focus:bg-surface focus:border-accent transition-colors resize-y min-h-[210px]"
            spellCheck={false}
          />
          {lockedTokens.length > 0 && (
            <p className="text-[11px] text-ink-muted leading-relaxed">
              Protected LaTeX detected:{' '}
              <span className="font-mono text-ink-secondary">
                {Array.from(new Set(lockedTokens.map((t) => t.text)))
                  .slice(0, 5)
                  .join('  ')}
                {new Set(lockedTokens.map((t) => t.text)).size > 5 ? ' …' : ''}
              </span>
            </p>
          )}
        </div>

        {/* Collapsible Protected Terms */}
        <div className="border-t border-border-hairline pt-4">
          <button
            type="button"
            onClick={() => setTermsOpen((prev) => !prev)}
            aria-expanded={termsOpen}
            className="w-full flex items-center justify-between gap-2 text-left text-xs font-medium text-ink-secondary hover:text-ink transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              {termsOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              )}
              <Shield className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              Protected Technical Terms
            </span>
            <span className="text-ink-muted font-normal tabular-nums">
              {protectedTerms.length} terms
            </span>
          </button>

          {termsOpen && (
            <div className="mt-3 space-y-2">
              <textarea
                id="protected-terms"
                rows={3}
                value={protectedTermsRaw}
                onChange={(e) => onProtectedTermsRawChange(e.target.value)}
                placeholder="LLM, AST, CFG, CVE, CWE, SAST, PoC, pass@1"
                className="w-full px-3 py-2 font-mono text-xs leading-relaxed text-ink bg-canvas border border-border-hairline rounded-lg placeholder:text-ink-muted/75 focus:bg-surface focus:border-accent transition-colors resize-y"
              />
              <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span>Comma- or newline-separated. Exact casing is preserved.</span>
                <button
                  type="button"
                  onClick={() =>
                    onProtectedTermsRawChange(DEFAULT_PROTECTED_TERMS.join(', '))
                  }
                  className="text-accent hover:text-accent-hover whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Reset defaults
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Inline Error Message */}
        {error && (
          <div
            role="alert"
            className="px-3.5 py-2.5 text-xs leading-relaxed text-[#9F1239] bg-[#FFF1F2] border border-[#FECDD3] rounded-lg"
          >
            {error}
          </div>
        )}
      </div>

      {/* Footer primary action */}
      <div className="px-5 py-3.5 border-t border-border-hairline bg-surface flex items-center justify-between gap-3">
        <span className="text-[11px] text-ink-muted truncate">
          Saved locally in browser
        </span>
        <button
          type="button"
          onClick={onAnalyze}
          disabled={isAnalyzing || draft.trim().length === 0}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-accent hover:bg-accent-hover disabled:bg-border-strong disabled:text-ink-muted disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Analyzing…
            </>
          ) : (
            'Analyze Draft'
          )}
        </button>
      </div>
    </section>
  );
}
