/* ============================================================
   PromptForge — Prompt Analysis Engine
   Heuristic scorer: measures 5 dimensions of prompt quality
   and produces suggestions + an improved rewrite.
   ============================================================ */

const Analyzer = (() => {

  const VAGUE_WORDS = ['something', 'anything', 'stuff', 'things', 'whatever', 'somehow', 'maybe', 'nice', 'good', 'best', 'etc'];
  const TASK_VERBS = ['write', 'explain', 'summarize', 'summarise', 'list', 'create', 'generate', 'analyze', 'analyse', 'compare', 'classify', 'extract', 'translate', 'rewrite', 'review', 'critique', 'suggest', 'draft', 'convert', 'describe', 'identify', 'rank', 'evaluate', 'design', 'plan', 'solve', 'answer', 'compose', 'outline', 'debug', 'improve', 'calculate', 'find'];
  const CONTEXT_MARKERS = ['context', 'background', 'i am', 'i\'m', 'my ', 'we are', 'our ', 'this is', 'here is', 'below', 'the following', 'note that', 'situation', 'purpose', 'previously', 'for my', 'who is', 'we need'];
  const AUDIENCE_MARKERS = ['audience', 'targeting', 'target audience', 'readers', 'customer', 'client', 'student', 'kid', 'child', 'beginner', 'my team', 'my boss', 'professor', 'investor', 'founder', 'ceo', 'patient', 'developer', 'to a '];
  const TONE_WORDS = ['tone', 'professional', 'formal', 'casual', 'friendly', 'warm', 'confident', 'humorous', 'serious', 'persuasive', 'empathetic', 'enthusiastic', 'neutral', 'playful', 'respectful'];
  const FORMAT_WORDS = ['format', 'json', 'table', 'markdown', 'bullet', 'list', 'paragraph', 'words', 'sentences', 'steps', 'headings', 'sections', 'csv', 'yaml', 'html', 'code', 'numbered', 'exactly', 'rows', 'columns', 'style', 'email', 'post', 'report', 'letter', 'summary'];
  const CONSTRAINT_WORDS = ['do not', 'don\'t', 'avoid', 'must', 'only', 'never', 'no ', 'limit', 'maximum', 'minimum', 'at least', 'at most', 'under', 'without', 'forbid', 'ensure', 'strictly', 'rule'];
  const ROLE_PATTERNS = [/you are an? [\w\s-]{3,}/i, /act as (an? )?[\w\s-]{3,}/i, /you('re| are) an? (expert|senior|professional|specialist|coach|engineer|scientist|analyst|writer|teacher|auditor|reviewer|developer|designer|marketer)/i, /as an? [\w\s-]{3,}/i, /imagine you are/i, /persona:/i, /role:/i];
  const QUESTION_WORDS = ['what', 'why', 'how', 'when', 'where', 'which', 'who'];

  const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

  function analyze(promptText) {
    const text = (promptText || '').trim();
    const lower = text.toLowerCase();
    const words = text ? text.split(/\s+/).length : 0;
    const sentences = text ? text.split(/[.!?\n]+/).filter(s => s.trim().length > 2).length : 0;

    /* ---------- CLARITY ---------- */
    const vagueHits = VAGUE_WORDS.filter(w => lower.includes(w)).length;
    const hasTaskVerb = TASK_VERBS.some(v => lower.includes(v));
    const hasQuestion = QUESTION_WORDS.some(q => lower.startsWith(q)) || lower.includes('?');
    let clarity = 45;
    clarity += hasTaskVerb ? 25 : 0;
    clarity += hasQuestion ? 10 : 0;
    clarity -= vagueHits * 9;
    clarity += Math.min(sentences * 2, 10);
    clarity = clamp(clarity);

    /* ---------- SPECIFICITY ---------- */
    const toneHits = TONE_WORDS.filter(t => lower.includes(t)).length;
    let specificity = 25;
    specificity += Math.min(words * 0.6, 35);
    specificity += /\d/.test(text) ? 12 : 0;
    specificity += Math.min(toneHits * 4, 12);
    specificity += lower.split(/[\n:]/).length > 2 ? 8 : 0;
    specificity -= vagueHits * 7;
    specificity = clamp(specificity);

    /* ---------- CONTEXT ---------- */
    const contextHits = CONTEXT_MARKERS.filter(m => lower.includes(m)).length;
    const audienceHits = AUDIENCE_MARKERS.filter(m => lower.includes(m)).length;
    let context = 20 + Math.min(contextHits * 12, 24) + Math.min(audienceHits * 12, 24);
    context += ROLE_PATTERNS.some(r => r.test(text)) ? 24 : 0;
    if (words > 25) context += 8;
    context = clamp(context);

    /* ---------- STRUCTURE ---------- */
    const formatHits = FORMAT_WORDS.filter(f => lower.includes(f)).length;
    const hasLengthLimit = /\b\d+\s*(word|sentence|character|bullet|item|line|paragraph|row)/.test(lower);
    let structure = 18;
    structure += Math.min(formatHits * 8, 28);
    structure += hasLengthLimit ? 12 : 0;
    structure += /[{}\[\]]/.test(text) ? 12 : 0;
    structure += (text.includes('"""') || text.includes('<') || /^(role|task|context|format|constraint)/im.test(text)) ? 15 : 0;
    structure += lower.split('\n').length >= 3 ? 10 : 0;
    structure = clamp(structure);

    /* ---------- CONSTRAINTS ---------- */
    const constraintHits = CONSTRAINT_WORDS.filter(c => lower.includes(c)).length;
    let constraints = 16;
    constraints += Math.min(constraintHits * 12, 36);
    constraints += hasLengthLimit ? 18 : 0;
    constraints += /\b(only|exactly|never|strictly)\b/i.test(text) ? 8 : 0;
    constraints = clamp(constraints);

    /* ---------- Overall ---------- */
    const dims = { Clarity: clarity, Specificity: specificity, Context: context, Structure: structure, Constraints: constraints };
    const overall = Math.round(Object.values(dims).reduce((a, b) => a + b, 0) / 5);

    const grade = gradeFor(overall);

    /* ---------- Suggestions ---------- */
    const suggestions = [];
    if (!hasTaskVerb && !hasQuestion) suggestions.push('Start with a clear task verb (write, summarize, classify…) or a direct question — right now the model has to guess what you want.');
    if (vagueHits > 0) suggestions.push(`Replace vague words (${[...new Set(VAGUE_WORDS.filter(w => lower.includes(w)))].join(', ')}) with concrete details: exact topics, numbers, names.`);
    if (words < 12) suggestions.push('Your prompt is very short. Add context the AI cannot guess: who this is for, why you need it, and any background.');
    if (!ROLE_PATTERNS.some(r => r.test(text))) suggestions.push('Give the model a role/persona (e.g. "You are a senior data analyst…") to activate expert-level vocabulary and reasoning.');
    if (formatHits === 0) suggestions.push('Specify the output format: length, structure (bullets/table/JSON), and tone.');
    if (constraintHits === 0) suggestions.push('Add constraints: what to avoid, limits (word counts), and rules like "do not invent facts".');
    if (!/\d/.test(text) && words >= 12) suggestions.push('Where possible, use concrete numbers (word limits, counts, dates) — they are the cheapest precision upgrade.');
    if (suggestions.length === 0) suggestions.push('Excellent structure. To go further: add 1–2 few-shot examples, or ask the model to state assumptions before answering.');

    const strengths = [];
    if (ROLE_PATTERNS.some(r => r.test(text))) strengths.push('Clear expert persona assigned — great for depth and vocabulary.');
    if (formatHits >= 2) strengths.push('Output format is well specified — the model knows the shape you want.');
    if (constraintHits >= 2) strengths.push('Good constraint coverage — the answer space is properly bounded.');
    if (words >= 40) strengths.push('Rich context — the model has real material to work with.');

    /* ---------- Improved rewrite ---------- */
    const improved = buildImproved(text, { hasTaskVerb, role: ROLE_PATTERNS.some(r => r.test(text)), format: formatHits > 0, constraints: constraintHits > 0 });

    return { dims, overall, grade, suggestions, strengths, improved, words };
  }

  function buildImproved(text, flags) {
    const lines = [];
    if (!flags.role) lines.push('You are an experienced professional in this domain. Tailor your answer to an informed but busy reader.');
    lines.push('TASK: ' + text.trim());
    if (!flags.format) lines.push('\nFORMAT: Answer in a clear structure (short intro, then the main content as a list or short sections). Unless told otherwise, stay under 250 words.');
    if (!flags.constraints) lines.push('\nCONSTRAINTS: Do not invent facts. If information is missing, state your assumptions briefly before answering.');
    lines.push('\nBefore the final answer, take a moment to reason step by step internally and double-check that every requirement above is met.');
    return lines.join('\n');
  }

  /* Color scale for score bars */
  function gradeFor(overall) {
    return overall >= 72 ? { g: 'A', word: 'Expert-crafted', color: '#a3e635' } :
           overall >= 58 ? { g: 'B', word: 'Strong', color: '#22d3ee' } :
           overall >= 42 ? { g: 'C', word: 'Getting there', color: '#fbbf24' } :
           overall >= 33 ? { g: 'D', word: 'Needs work', color: '#fb923c' } :
                           { g: 'F', word: 'Too vague', color: '#fb7185' };
  }

  function scoreColor(v) {
    return v >= 70 ? '#22d3ee' : v >= 45 ? '#fbbf24' : '#fb7185';
  }

  return { analyze, scoreColor, gradeFor };
})();