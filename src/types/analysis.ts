export type PresetPaperSection =
  | 'Abstract'
  | 'Introduction'
  | 'Threat Model'
  | 'Approach'
  | 'Evaluation'
  | 'Threats to Validity'
  | 'Related Work';

export type PaperSection = PresetPaperSection | (string & {});

export const OTHER_SECTION_VALUE = '__other__';

export const PAPER_SECTIONS: PresetPaperSection[] = [
  'Abstract',
  'Introduction',
  'Threat Model',
  'Approach',
  'Evaluation',
  'Threats to Validity',
  'Related Work',
];

export type AnnotationCategory =
  | 'transition'
  | 'vagueness_precision'
  | 'hedging_claims'
  | 'vocabulary';

export interface CategoryMeta {
  id: AnnotationCategory;
  label: string;
  filterLabel: string;
  underlineLabel: string;
  textClass: string;
  softBgClass: string;
  hoverBgClass: string;
  activeBgClass: string;
  borderClass: string;
  accentHex: string;
}

export const CATEGORY_META: Record<AnnotationCategory, CategoryMeta> = {
  transition: {
    id: 'transition',
    label: 'Transition',
    filterLabel: 'Transitions',
    underlineLabel: 'solid',
    textClass: 'text-[#3730A3]',
    softBgClass: 'bg-[#EEF2FF]',
    hoverBgClass: 'hover:bg-[#EEF2FF]',
    activeBgClass: 'bg-[#E0E7FF]',
    borderClass: 'border-[#C7D2FE]',
    accentHex: '#3730A3',
  },
  vagueness_precision: {
    id: 'vagueness_precision',
    label: 'Vagueness & Precision',
    filterLabel: 'Vagueness & Precision',
    underlineLabel: 'dashed',
    textClass: 'text-[#92400E]',
    softBgClass: 'bg-[#FFFBEB]',
    hoverBgClass: 'hover:bg-[#FFFBEB]',
    activeBgClass: 'bg-[#FEF3C7]',
    borderClass: 'border-[#FDE68A]',
    accentHex: '#B45309',
  },
  hedging_claims: {
    id: 'hedging_claims',
    label: 'Hedging & Claims',
    filterLabel: 'Hedging & Claims',
    underlineLabel: 'wavy',
    textClass: 'text-[#9F1239]',
    softBgClass: 'bg-[#FFF1F2]',
    hoverBgClass: 'hover:bg-[#FFF1F2]',
    activeBgClass: 'bg-[#FFE4E6]',
    borderClass: 'border-[#FECDD3]',
    accentHex: '#BE123C',
  },
  vocabulary: {
    id: 'vocabulary',
    label: 'Vocabulary',
    filterLabel: 'Vocabulary',
    underlineLabel: 'dotted',
    textClass: 'text-[#115E59]',
    softBgClass: 'bg-[#F0FDFA]',
    hoverBgClass: 'hover:bg-[#F0FDFA]',
    activeBgClass: 'bg-[#CCFBF1]',
    borderClass: 'border-[#99F6E4]',
    accentHex: '#0F766E',
  },
};

export interface AnalyzeRequest {
  draft: string;
  precedingContext?: string;
  followingContext?: string;
  discipline: string;
  section: PaperSection;
  protectedTerms: string[];
}

export interface SentenceAnalysis {
  index: number;
  text: string;
  start: number;
  end: number;
  role: string;
  roleNote?: string;
}

export interface AnnotationCandidate {
  id: string;
  replacement: string;
  nuance: string;
}

export interface Annotation {
  id: string;
  sentenceIndex: number;
  start: number;
  end: number;
  exactText: string;
  category: AnnotationCategory;
  diagnosis: string;
  candidates: AnnotationCandidate[];
}

export interface AnalyzeResponse {
  sentences: SentenceAnalysis[];
  annotations: Annotation[];
  meta?: {
    lockedTokenCount: number;
    droppedAnnotations: number;
    droppedCandidates: number;
    provider: string;
  };
}

export interface LockedToken {
  text: string;
  start: number;
  end: number;
  kind: 'citation' | 'reference' | 'label' | 'math' | 'code' | 'url' | 'comment';
}

export interface ReviewSnapshot {
  workingDraft: string;
  sentences: SentenceAnalysis[];
  annotations: Annotation[];
}

export const DEFAULT_DISCIPLINE =
  'Cybersecurity / Software Engineering (Automated LLM-Based Vulnerability Remediation)';

export const DEFAULT_PROTECTED_TERMS = [
  'LLM',
  'AST',
  'CFG',
  'CVE',
  'CWE',
  'SAST',
  'PoC',
  'pass@1',
  'CodeBLEU',
  'RAG',
  'SFT',
];
