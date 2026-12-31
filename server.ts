import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  extractLockedTokens,
  splitLatexSentences,
  splitsLockedToken,
  verifyCandidate,
} from './src/lib/latexGuardrails.ts';
import { runAcademicAnalysis } from './src/lib/llmClient.ts';
import {
  resolveOverlappingAnnotations,
  resolveSpanOffset,
} from './src/lib/spanAlignment.ts';
import {
  DEFAULT_DISCIPLINE,
  type AnalyzeRequest,
  type AnalyzeResponse,
  type Annotation,
  type PaperSection,
  type SentenceAnalysis,
} from './src/types/analysis.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MAX_DRAFT_CHARS = 12000;
const MAX_CONTEXT_CHARS = 6000;
const MAX_SECTION_CHARS = 100;

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '1mb' }));

  app.post('/api/analyze', async (req, res) => {
    try {
      const body = (req.body ?? {}) as Partial<AnalyzeRequest>;
      const draft = typeof body.draft === 'string' ? body.draft.trim() : '';

      if (!draft) {
        res.status(400).json({ error: 'Draft LaTeX text is required.' });
        return;
      }
      if (draft.length > MAX_DRAFT_CHARS) {
        res
          .status(400)
          .json({ error: `Draft exceeds the ${MAX_DRAFT_CHARS}-character limit.` });
        return;
      }

      const precedingContext =
        typeof body.precedingContext === 'string'
          ? body.precedingContext.slice(0, MAX_CONTEXT_CHARS)
          : '';
      const followingContext =
        typeof body.followingContext === 'string'
          ? body.followingContext.slice(0, MAX_CONTEXT_CHARS)
          : '';
      const discipline =
        typeof body.discipline === 'string' && body.discipline.trim()
          ? body.discipline.trim().slice(0, 300)
          : DEFAULT_DISCIPLINE;
      const rawSection =
        typeof body.section === 'string'
          ? body.section.replace(/\s+/g, ' ').trim().slice(0, MAX_SECTION_CHARS)
          : '';
      const section: PaperSection = rawSection || 'Evaluation';
      const protectedTerms = Array.isArray(body.protectedTerms)
        ? body.protectedTerms
            .filter((t): t is string => typeof t === 'string')
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 100)
        : [];

      const rawSentences = splitLatexSentences(draft);
      const lockedTokens = extractLockedTokens(draft);

      const llmResult = await runAcademicAnalysis({
        draft,
        precedingContext,
        followingContext,
        discipline,
        section,
        protectedTerms,
        sentences: rawSentences,
        lockedTokenTexts: lockedTokens.map((t) => t.text),
      });

      // Merge sentence roles returned by LLM onto our exact character-offset spans
      const roleByIndex = new Map(llmResult.sentences.map((s) => [s.index, s]));
      const sentences: SentenceAnalysis[] = rawSentences.map((s) => {
        const assigned = roleByIndex.get(s.index);
        return {
          index: s.index,
          text: s.text,
          start: s.start,
          end: s.end,
          role: assigned?.role || 'Manuscript Sentence',
          roleNote: assigned?.roleNote,
        };
      });

      // Deterministic post-LLM verification & exact offset alignment
      let droppedAnnotations = 0;
      let droppedCandidates = 0;
      const verifiedAnnotations: Annotation[] = [];

      llmResult.annotations.forEach((rawAnn, idx) => {
        if (!rawAnn.exactText || rawAnn.exactText.trim().length === 0) {
          droppedAnnotations += 1;
          return;
        }

        const resolved = resolveSpanOffset(
          draft,
          rawSentences,
          rawAnn.sentenceIndex,
          rawAnn.exactText,
          rawAnn.occurrence,
        );

        if (!resolved) {
          droppedAnnotations += 1;
          return;
        }

        // Prevent splitting any locked LaTeX construct (e.g., inside \cite{...} or $...$)
        if (splitsLockedToken(resolved.start, resolved.end, lockedTokens)) {
          droppedAnnotations += 1;
          return;
        }

        const validCandidates = [];
        for (let cIdx = 0; cIdx < rawAnn.candidates.length; cIdx += 1) {
          const cand = rawAnn.candidates[cIdx];
          const check = verifyCandidate(
            rawAnn.exactText,
            cand.replacement,
            protectedTerms,
          );
          if (check.valid) {
            validCandidates.push({
              id: `ann-${idx}-cand-${cIdx}`,
              replacement: cand.replacement,
              nuance: cand.nuance,
            });
          } else {
            droppedCandidates += 1;
          }
        }

        if (validCandidates.length === 0) {
          droppedAnnotations += 1;
          return;
        }

        verifiedAnnotations.push({
          id: `ann-${idx}-${resolved.start}-${resolved.end}`,
          sentenceIndex: resolved.sentenceIndex,
          start: resolved.start,
          end: resolved.end,
          exactText: rawAnn.exactText,
          category: rawAnn.category,
          diagnosis: rawAnn.diagnosis,
          candidates: validCandidates,
        });
      });

      const annotations = resolveOverlappingAnnotations(verifiedAnnotations);
      droppedAnnotations += verifiedAnnotations.length - annotations.length;

      const response: AnalyzeResponse = {
        sentences,
        annotations,
        meta: {
          lockedTokenCount: lockedTokens.length,
          droppedAnnotations,
          droppedCandidates,
          provider: llmResult.provider,
        },
      };

      res.json(response);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unexpected server error during analysis.';
      console.error('[/api/analyze] error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`TexRefine server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
