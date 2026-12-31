import { GoogleGenAI } from '@google/genai';
import type { AnnotationCategory, PaperSection } from '../types/analysis.ts';
import type { RawLLMAnnotation, RawSentenceSpan } from './latexGuardrails.ts';

export interface LLMAnalysisResult {
  sentences: Array<{
    index: number;
    role: string;
    roleNote?: string;
  }>;
  annotations: RawLLMAnnotation[];
  provider: string;
}

interface BuildPromptInput {
  draft: string;
  precedingContext?: string;
  followingContext?: string;
  discipline: string;
  section: PaperSection;
  protectedTerms: string[];
  sentences: RawSentenceSpan[];
  lockedTokenTexts: string[];
}

const VALID_CATEGORIES = new Set<AnnotationCategory>([
  'transition',
  'vagueness_precision',
  'hedging_claims',
  'vocabulary',
]);

function buildSystemInstruction(): string {
  return [
    'You are an exacting academic copy editor for top-tier peer-reviewed research venues.',
    'Analyze the provided LaTeX draft sentence by sentence using its surrounding context, discipline, and paper section.',
    'Return ONLY valid JSON matching the requested schema—no prose, no markdown commentary.',
    '',
    'NON-NEGOTIABLE RULES:',
    '1. SENTENCE ROLES: Assign each sentence a concise communicative role label (2-3 words, e.g. "Pipeline Step", "Vulnerability Characterization", "Prior Work Contrast", "Empirical Finding", "Hedging / Validity Threat", "Transition", "Scope & Setup", "Method Rationale") and a brief 1-sentence roleNote.',
    '2. SPAN-LEVEL ONLY: Never rewrite entire paragraphs or long multi-clause sentences. Flag tight, actionable spans (typically 1-8 words).',
    '3. CATEGORIES (use exact strings):',
    '   - "transition": weak, abrupt, repetitive, or missing inter-sentence transitions.',
    '   - "vagueness_precision": vague phrasing, imprecise quantifiers/references, informal filler, or ambiguous pronouns.',
    '   - "hedging_claims": overclaiming (e.g., "proves", "guarantees", "eliminates"), under-hedged causal leaps, or weak/excessive hedging.',
    '   - "vocabulary": weak verbs, colloquial wording, or imprecise technical register.',
    '4. MISSING TRANSITION ANCHOR RULE: exactText MUST NEVER be empty. If a sentence lacks a transition altogether, anchor exactText to the opening 1-3 words of that sentence (e.g., exactText: "Our pipeline" -> replacement: "To address this limitation, our pipeline"). Preserve capitalization cleanly when inserting a leading transition clause.',
    '5. LATEX PRESERVATION: Keep flagged spans tight and avoid swallowing surrounding \\cite{...}, \\citep{...}, \\citet{...}, \\ref{...}, \\autoref{...}, \\cref{...}, \\label{...}, $...$, $$...$$, \\[...\\], \\texttt{...}, \\url{...}, or % comments unless grammar around them strictly requires it. If a locked token IS inside exactText, every candidate replacement MUST include that exact token verbatim.',
    '6. PROTECTED TERMS ARE IMMUTABLE: Any protected technical term inside exactText MUST appear verbatim (exact spelling and casing) in every candidate replacement.',
    '7. CLAIM PRESERVATION: Never change empirical numbers, experimental scope, benchmark names, direction of results, or causal vs. correlational meaning unless explicitly flagging overclaiming (category: "hedging_claims") and offering calibrated alternatives.',
    '8. NO AI CLICHES: Never suggest "delve", "tapestry", "paramount", "underscore the importance", or "testament to". Prefer crisp, understated, publication-grade phrasing.',
    '9. CANDIDATES: Provide 2 to 4 genuinely distinct candidate replacements per annotation, each with a concise 1-line nuance explaining its rhetorical effect.',
    '10. EXACT SUBSTRING MATCH: exactText must match the exact character sequence inside the referenced sentence. If the same substring appears more than once in that sentence, set occurrence (1-based).',
  ].join('\n');
}

function buildUserPrompt(input: BuildPromptInput): string {
  const numberedSentences = input.sentences
    .map((s) => `[Sentence ${s.index}] ${s.text}`)
    .join('\n');

  const uniqueLocked = Array.from(new Set(input.lockedTokenTexts));

  return [
    `DISCIPLINE / FOCUS: ${input.discipline}`,
    `PAPER SECTION: ${input.section}`,
    `PROTECTED TERMS (must remain verbatim if inside a flagged span): ${
      input.protectedTerms.length > 0 ? input.protectedTerms.join(', ') : '(none)'
    }`,
    `DETECTED LOCKED LATEX TOKENS (must remain verbatim if inside a flagged span): ${
      uniqueLocked.length > 0 ? uniqueLocked.join(' | ') : '(none)'
    }`,
    '',
    'PRECEDING CONTEXT (read-only, do not annotate):',
    input.precedingContext?.trim() || '(none provided)',
    '',
    'TARGET DRAFT SENTENCES TO ANALYZE:',
    numberedSentences,
    '',
    'FOLLOWING CONTEXT (read-only, do not annotate):',
    input.followingContext?.trim() || '(none provided)',
    '',
    'Respond with a JSON object of shape:',
    '{',
    '  "sentences": [{ "index": 0, "role": "Pipeline Step", "roleNote": "..." }],',
    '  "annotations": [',
    '    {',
    '      "sentenceIndex": 0,',
    '      "exactText": "...",',
    '      "occurrence": 1,',
    '      "category": "transition" | "vagueness_precision" | "hedging_claims" | "vocabulary",',
    '      "diagnosis": "1-2 sentences explaining why this hurts clarity, rigor, or flow given the sentence role and context.",',
    '      "candidates": [',
    '        { "replacement": "...", "nuance": "Concise 1-line nuance." }',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n');
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

function normalizeParsedResult(parsed: unknown, provider: string): LLMAnalysisResult {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Model returned an invalid JSON payload.');
  }

  const obj = parsed as Record<string, unknown>;
  const rawSentences = Array.isArray(obj.sentences) ? obj.sentences : [];
  const rawAnnotations = Array.isArray(obj.annotations) ? obj.annotations : [];

  const sentences = rawSentences
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const index = Number(rec.index);
      const role = typeof rec.role === 'string' ? rec.role.trim() : '';
      if (!Number.isInteger(index) || index < 0 || !role) return null;
      return {
        index,
        role,
        roleNote: typeof rec.roleNote === 'string' ? rec.roleNote.trim() : undefined,
      };
    })
    .filter((s): s is NonNullable<typeof s> => s !== null);

  const annotations: RawLLMAnnotation[] = rawAnnotations
    .map((item): RawLLMAnnotation | null => {
      if (!item || typeof item !== 'object') return null;
      const rec = item as Record<string, unknown>;
      const sentenceIndex = Number(rec.sentenceIndex);
      const exactText = typeof rec.exactText === 'string' ? rec.exactText : '';
      const category = typeof rec.category === 'string' ? rec.category.trim() : '';
      const diagnosis = typeof rec.diagnosis === 'string' ? rec.diagnosis.trim() : '';
      const occurrenceRaw = Number(rec.occurrence);
      const occurrence =
        Number.isInteger(occurrenceRaw) && occurrenceRaw >= 1 ? occurrenceRaw : 1;

      if (
        !Number.isInteger(sentenceIndex) ||
        sentenceIndex < 0 ||
        !exactText.trim() ||
        !VALID_CATEGORIES.has(category as AnnotationCategory) ||
        !diagnosis
      ) {
        return null;
      }

      const rawCands = Array.isArray(rec.candidates) ? rec.candidates : [];
      const candidates = rawCands
        .map((c) => {
          if (!c || typeof c !== 'object') return null;
          const crec = c as Record<string, unknown>;
          const replacement =
            typeof crec.replacement === 'string' ? crec.replacement : '';
          const nuance = typeof crec.nuance === 'string' ? crec.nuance.trim() : '';
          if (!replacement.trim()) return null;
          return {
            replacement,
            nuance: nuance || 'Refines academic precision while preserving meaning.',
          };
        })
        .filter((c): c is NonNullable<typeof c> => c !== null)
        .slice(0, 4);

      if (candidates.length === 0) return null;

      return {
        sentenceIndex,
        exactText,
        occurrence,
        category: category as AnnotationCategory,
        diagnosis,
        candidates,
      };
    })
    .filter((a): a is RawLLMAnnotation => a !== null);

  return { sentences, annotations, provider };
}

function validateBaseUrl(rawBaseUrl: string): string {
  const cleaned = rawBaseUrl.trim().replace(/\/+$/, '');
  const parsed = new URL(cleaned);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('LLM_BASE_URL must use http or https protocol.');
  }
  return cleaned;
}

const GEMINI_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sentences: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          index: { type: 'integer' },
          role: { type: 'string' },
          roleNote: { type: 'string' },
        },
        required: ['index', 'role'],
      },
    },
    annotations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sentenceIndex: { type: 'integer' },
          exactText: { type: 'string' },
          occurrence: { type: 'integer' },
          category: {
            type: 'string',
            enum: ['transition', 'vagueness_precision', 'hedging_claims', 'vocabulary'],
          },
          diagnosis: { type: 'string' },
          candidates: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                replacement: { type: 'string' },
                nuance: { type: 'string' },
              },
              required: ['replacement', 'nuance'],
            },
          },
        },
        required: ['sentenceIndex', 'exactText', 'category', 'diagnosis', 'candidates'],
      },
    },
  },
  required: ['sentences', 'annotations'],
};

async function callOpenAICompatible(
  systemInstruction: string,
  userPrompt: string,
): Promise<LLMAnalysisResult> {
  const apiKey = process.env.LLM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('LLM_API_KEY is not configured.');
  }

  const baseUrl = validateBaseUrl(
    process.env.LLM_BASE_URL || 'https://api.openai.com/v1',
  );
  const model = (process.env.LLM_MODEL || 'gpt-4o-mini').trim();
  const endpoint = baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let providerMessage = response.statusText;
    try {
      const errJson = JSON.parse(errText) as { error?: { message?: string } };
      if (typeof errJson?.error?.message === 'string') {
        providerMessage = errJson.error.message;
      }
    } catch {
      if (errText.trim()) {
        providerMessage = errText.slice(0, 200);
      }
    }
    // Redact any echoed API key fragment before returning/logging
    const safeMessage = providerMessage.replace(
      /\b(sk|AIza|AQ\.|gsk_|xai-)[A-Za-z0-9._*-]{6,}/g,
      '[redacted-key]',
    );
    if (response.status === 401 || response.status === 403) {
      throw new Error(
        `Authentication failed (${response.status}) for ${baseUrl}. Make sure LLM_API_KEY matches LLM_BASE_URL, or clear LLM_API_KEY to use the built-in GEMINI_API_KEY. Details: ${safeMessage}`,
      );
    }
    throw new Error(`Upstream LLM request failed (${response.status}): ${safeMessage}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LLM endpoint returned an empty response.');
  }

  const parsed = JSON.parse(extractJsonObject(content));
  return normalizeParsedResult(parsed, model);
}

function isGeminiStyleKey(key: string): boolean {
  return key.startsWith('AIza') || key.startsWith('AQ.');
}

async function callGeminiInteractions(
  systemInstruction: string,
  userPrompt: string,
  apiKeyOverride?: string,
): Promise<LLMAnalysisResult> {
  const apiKey = apiKeyOverride?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('No LLM_API_KEY or GEMINI_API_KEY configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const model = 'gemini-helium';
  const interaction = await ai.interactions.create({
    model,
    input: userPrompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: GEMINI_RESPONSE_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Model returned an empty analysis response.');
  }

  const parsed = JSON.parse(extractJsonObject(rawText));
  return normalizeParsedResult(parsed, model);
}

export async function runAcademicAnalysis(
  input: BuildPromptInput,
): Promise<LLMAnalysisResult> {
  const systemInstruction = buildSystemInstruction();
  const userPrompt = buildUserPrompt(input);

  const llmKey = process.env.LLM_API_KEY?.trim();
  const rawBaseUrl = process.env.LLM_BASE_URL?.trim().replace(/\/+$/, '') || '';
  const isDefaultOpenAIUrl =
    !rawBaseUrl || rawBaseUrl === 'https://api.openai.com/v1';
  const geminiKey = process.env.GEMINI_API_KEY?.trim();

  // If a Gemini/Google key was placed in LLM_API_KEY while pointing at default OpenAI URL,
  // route it directly to Gemini instead of failing with HTTP 401 on api.openai.com.
  if (llmKey && isDefaultOpenAIUrl && isGeminiStyleKey(llmKey)) {
    return callGeminiInteractions(systemInstruction, userPrompt, llmKey);
  }

  // Prefer explicit OpenAI-compatible env config when provided
  if (llmKey) {
    return callOpenAICompatible(systemInstruction, userPrompt);
  }

  // Otherwise use server-side Gemini Interactions API via GEMINI_API_KEY
  if (geminiKey) {
    return callGeminiInteractions(systemInstruction, userPrompt, geminiKey);
  }

  throw new Error(
    'Server LLM credentials are missing. Configure GEMINI_API_KEY (or LLM_API_KEY with LLM_BASE_URL / LLM_MODEL) in Settings > Secrets.',
  );
}
