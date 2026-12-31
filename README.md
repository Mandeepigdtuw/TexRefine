TexRefine is a split-screen editing and review workspace for refining academic LaTeX drafts without altering scientific claims, citations, math, or domain terminology. It detects each sentence's communicative role, flags weak or missing transitions, vague phrasing, hedging/overclaiming, and weak vocabulary, and returns verified span-level alternatives with inline red/green diff previews.
Key features:
Automatic locking of LaTeX constructs (\cite, \citep, \citet, \ref, \autoref, \cref, \label, $...$, $$...$$, \[...\], \texttt, \url, and % comments)
Immutable, case-sensitive protected technical terms with deterministic post-LLM verification
Preset and custom paper sections, optional surrounding context, and localStorage persistence
Interactive inline diff previews with category filtering, apply/dismiss controls, undo stack, revert, send-to-editor, and copy clean LaTeX
Server-side LLM analysis supporting GEMINI_API_KEY or any OpenAI-compatible endpoint (LLM_API_KEY, LLM_BASE_URL, LLM_MODEL)
