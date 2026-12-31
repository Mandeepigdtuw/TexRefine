import type { PaperSection } from '../types/analysis.ts';

export interface SamplePreset {
  section: PaperSection;
  precedingContext: string;
  draft: string;
  followingContext: string;
}

export const SAMPLE_DRAFT: SamplePreset = {
  section: 'Evaluation',
  precedingContext:
    'In Section~\\ref{sec:approach}, we retrieve repository-level context around each flagged sink using AST slicing and CFG taint paths before prompting the repair model. Prior single-function baselines \\cite{xia2023keep,pearce2023examining} omit these interprocedural dependencies.',
  draft:
    'Our pipeline gets a really good improvement on real-world CVE benchmarks compared to zero-shot LLM baselines, reaching $34.2\\%$ pass@1 vs. $21.8\\%$ without RAG context \\cite{chen2024vulrepair}. However, it only fixes some kinds of CWE bugs nicely when the AST slice fits inside the prompt window. These numbers prove that pairing SFT with CFG taint guidance completely solves multi-file patching in production repositories \\ref{tab:main_results}. For example, our SAST oracle filtered out broken PoC candidates, keeping CodeBLEU above $0.78$ across all evaluated C projects.',
  followingContext:
    'Table~\\ref{tab:main_results} breaks down repair rates across memory-safety and injection categories, noting the remaining failure modes under truncated context windows.',
};
