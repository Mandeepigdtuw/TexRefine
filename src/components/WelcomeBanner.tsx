import { ArrowRight, X } from 'lucide-react';

interface WelcomeBannerProps {
  onDismiss: () => void;
  onTrySample: () => void;
}

const FEATURES = [
  {
    title: 'LaTeX & term guardrails',
    description:
      'Automatically locks citations, references, math, code identifiers, and your protected technical terms so they remain verbatim in every suggestion.',
  },
  {
    title: 'Context-aware diagnostics',
    description:
      'Identifies each sentence’s communicative role and flags transitions, vague phrasing, hedging or overclaiming, and weak vocabulary.',
  },
  {
    title: 'Inline diffs & full control',
    description:
      'Hover or click candidate phrases to preview red/green diffs in place, then apply, dismiss, undo, revert, or copy clean LaTeX.',
  },
];

const START_STEPS = [
  'Paste a LaTeX paragraph on the left (or load the sample) and confirm your section and protected terms.',
  'Click Analyze Draft to run sentence-role analysis and deterministic guardrail checks.',
  'Select any underlined span on the right to compare candidates and apply only the edits you want.',
];

export function WelcomeBanner({ onDismiss, onTrySample }: WelcomeBannerProps) {
  return (
    <aside
      aria-label="Welcome to TexRefine"
      className="bg-surface border border-border-hairline rounded-xl px-5 py-5 sm:px-6 sm:py-6 mb-5"
    >
      {/* Top row: intro + dismiss */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1.5 max-w-3xl">
          <h1 className="font-display text-lg sm:text-xl font-semibold text-ink tracking-tight text-balance">
            Welcome to TexRefine
          </h1>
          <p className="text-sm text-ink-secondary leading-relaxed">
            A precision editing workspace for academic LaTeX drafts. Get targeted,
            span-level phrasing refinements tailored to your paper section and
            research focus—without altering your scientific claims, LaTeX syntax,
            or authorial voice.
          </p>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss welcome message"
          className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Main features */}
      <div className="mt-5 pt-5 border-t border-border-hairline grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6">
        {FEATURES.map((feature) => (
          <div key={feature.title} className="space-y-1">
            <h2 className="font-display text-xs font-semibold text-ink tracking-tight">
              {feature.title}
            </h2>
            <p className="text-xs text-ink-muted leading-relaxed">
              {feature.description}
            </p>
          </div>
        ))}
      </div>

      {/* Where to start + actions */}
      <div className="mt-5 pt-4 border-t border-border-hairline flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <h2 className="font-display text-xs font-semibold text-ink tracking-tight">
            Where to start
          </h2>
          <ol className="flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-secondary">
            {START_STEPS.map((step, idx) => (
              <li key={idx} className="flex items-start gap-1.5 leading-snug max-w-sm">
                <span className="font-mono text-[11px] font-semibold text-accent tabular-nums shrink-0 mt-px">
                  {idx + 1}.
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onDismiss}
            className="px-3.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-subtle rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={onTrySample}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-accent hover:bg-accent-hover rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Try Sample Draft
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
