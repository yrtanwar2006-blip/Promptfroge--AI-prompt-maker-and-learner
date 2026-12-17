/* ============================================================
   PromptForge — Code Appendix generator
   Reads the project's source files and builds a print-ready
   HTML document (open in browser → Ctrl+P → Save as PDF).
   Run:  node tools/build-appendix.js
   ============================================================ */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'docs');
const OUT_FILE = path.join(OUT_DIR, 'PromptForge-Code-Appendix.html');

const FILES = [
  { file: 'index.html', lang: 'html', purpose: 'Application shell — SPA layout for all modules' },
  { file: 'css/styles.css', lang: 'css', purpose: 'Visual system — aurora theme, custom cursor, float & wobble motion' },
  { file: 'js/data.js', lang: 'js', purpose: 'Content module — 8 lessons, 6 quizzes, 6 practice scenarios' },
  { file: 'js/analyzer.js', lang: 'js', purpose: 'Local heuristic Prompt Quality Analysis Engine (5 dimensions)' },
  { file: 'js/api.js', lang: 'js', purpose: 'API client — auth session, cloud progress sync, AI review calls' },
  { file: 'js/cursor.js', lang: 'js', purpose: 'Custom cursor (dot + trailing ring) and particle background' },
  { file: 'js/app.js', lang: 'js', purpose: 'Application core — state, router, dashboard charts, modules, AI report' },
  { file: 'server/server.js', lang: 'js', purpose: 'Express REST API — auth, progress sync, AI endpoint, static hosting' },
  { file: 'server/db.js', lang: 'js', purpose: 'SQLite database layer — users, sessions, progress, ai_usage tables' },
  { file: 'server/ai.js', lang: 'js', purpose: 'LLM integration — structured prompt evaluation via OpenAI-compatible API' },
  { file: 'README.md', lang: 'md', purpose: 'Project documentation, setup guide and report outline' }
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------- highlighters (operate on escaped text) ---------- */

const JS_KW = '\\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|typeof|instanceof|in|of|this|class|extends|try|catch|finally|throw|async|await|delete|void|yield|import|export|default|null|undefined|true|false)\\b';

function hlJS(src) {
  const re = new RegExp(
    '(\\/\\*[\\s\\S]*?\\*\\/)' +                          // 1 block comment
    '|(\\/\\/[^\\n]*)' +                                   // 2 line comment
    '|(`(?:\\\\.|[^`\\\\])*`)' +                           // 3 template literal
    "|('(?:\\\\.|[^'\\\\])*'|\"(?:\\\\.|[^\"\\\\])*\")" +  // 4 string
    '|(' + JS_KW + ')' +                                  // 5 keyword
    '|(\\b\\d+(?:\\.\\d+)?\\b)',                          // 6 number
    'g'
  );
  return esc(src).replace(re, (m, c1, c2, c3, c4, c5, c6) => {
    if (c1 || c2) return `<span class="c">${c1 || c2}</span>`;
    if (c3 || c4) return `<span class="s">${c3 || c4}</span>`;
    if (c5) return `<span class="k">${c5}</span>`;
    if (c6) return `<span class="n">${c6}</span>`;
    return m;
  });
}

function hlCSS(src) {
  let s = esc(src)
    .replace(/(\/\*[\s\S]*?\*\/)|("[^"\n]*"|'[^'\n]*')|(![a-zA-Z]+)/g,
      (m, com, str, imp) => com ? `<span class="c">${com}</span>`
        : str ? `<span class="s">${str}</span>`
        : `<span class="k">${imp}</span>`)
    .replace(/(#[0-9a-fA-F]{3,8}\b)/g, '<span class="n">$1</span>')
    .replace(/(@[\w-]+)/g, '<span class="k">$1</span>')
    .replace(/(?<![\w.#-])(\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|svh|lvh|s|ms|deg|fr|ch)?)/g, '<span class="n">$1</span>');

  // per-line: selectors at depth 0, properties inside blocks
  let depth = 0;
  return s.split('\n').map(line => {
    const opens = (line.match(/\{/g) || []).length;
    const closes = (line.match(/\}/g) || []).length;
    let out = line;
    if (depth === 0 && /\{/.test(line) && !line.includes('class=')) {
      out = line.replace(/^(\s*)([^{]+)(\{)/, '$1<span class="t">$2</span>$3');
    } else if (depth > 0 && !line.includes('class=')) {
      out = line.replace(/^(\s*)([a-zA-Z-]+)(\s*:)/, '$1<span class="p">$2</span>$3');
    }
    depth += opens - closes;
    if (depth < 0) depth = 0;
    return out;
  }).join('\n');
}

function hlHTML(src) {
  return esc(src)
    .replace(/(&lt;!--[\s\S]*?--&gt;)/g, '<span class="c">$1</span>')
    .replace(/([\w-]+)(=)("(?:[^"\n]*)"|'(?:[^'\n]*)')/g, '<span class="p">$1</span>$2<span class="s">$3</span>')
    .replace(/(&lt;\/?)([a-zA-Z][\w-]*)/g, '$1<span class="k">$2</span>');
}

function hlMD(src) {
  return esc(src).split('\n').map(line => {
    if (line.startsWith('#')) return `<span class="k">${line}</span>`;
    if (line.startsWith('```') || line.startsWith('|')) return `<span class="c">${line}</span>`;
    return line;
  }).join('\n');
}

const HIGHLIGHTERS = { js: hlJS, css: hlCSS, html: hlHTML, md: hlMD };

/* ---------- build document ---------- */

function renderFileSection(listingNo, meta, code) {
  const highlighted = HIGHLIGHTERS[meta.lang](code);
  const lines = highlighted.split('\n');
  const rows = lines.map((ln, i) =>
    `<div class="line"><span class="lno">${i + 1}</span><span class="lc">${ln || '&nbsp;'}</span></div>`
  ).join('');

  return `
<section class="file">
  <h2 class="file-title">Listing ${listingNo} — ${esc(meta.file)}</h2>
  <div class="file-meta">
    <span class="badge">${meta.lang.toUpperCase()}</span>
    <span class="path">${esc(meta.file)}</span>
    <span class="lines">${lines.length} lines</span>
    <span class="purpose">${esc(meta.purpose)}</span>
  </div>
  <div class="code">${rows}</div>
</section>`;
}

function build() {
  let totalLines = 0;
  const sections = FILES.map((meta, i) => {
    const code = fs.readFileSync(path.join(ROOT, meta.file), 'utf8');
    totalLines += code.split('\n').length;
    return renderFileSection(i + 1, meta, code);
  }).join('\n');

  const tocRows = FILES.map((meta, i) => {
    const lines = fs.readFileSync(path.join(ROOT, meta.file), 'utf8').split('\n').length;
    return `<tr><td>Listing ${i + 1}</td><td>${esc(meta.file)}</td><td>${meta.lang.toUpperCase()}</td><td class="r">${lines}</td><td>${esc(meta.purpose)}</td></tr>`;
  }).join('');

  const today = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>PromptForge — Source Code Appendix</title>
<style>
  :root {
    --ink: #1a1a2e; --paper: #ffffff; --faint: #6b6b7d;
    --accent: #5b21b6; --line: #e3e3ec;
  }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; color: var(--ink); background: #ececf3; }
  .sheet { max-width: 900px; margin: 0 auto; background: var(--paper); box-shadow: 0 2px 24px rgba(0,0,0,0.12); }

  /* ---------- screen-only toolbar ---------- */
  .toolbar {
    position: sticky; top: 0; z-index: 10;
    background: #17102a; color: #fff; padding: 14px 22px;
    display: flex; gap: 18px; align-items: center; flex-wrap: wrap;
  }
  .toolbar b { font-size: 15px; }
  .toolbar span { font-size: 12.5px; color: #c9c2e8; }
  .toolbar button {
    margin-left: auto; padding: 9px 20px; border: none; border-radius: 8px;
    background: linear-gradient(120deg, #8b5cf6, #22d3ee); color: #fff;
    font-size: 13.5px; font-weight: 700;
  }

  /* ---------- cover ---------- */
  .cover { padding: 90px 70px 70px; text-align: center; page-break-after: always; }
  .cover .kicker { letter-spacing: 4px; font-size: 12px; color: var(--accent); text-transform: uppercase; margin-bottom: 26px; }
  .cover h1 { font-size: 40px; letter-spacing: 1px; margin-bottom: 12px; }
  .cover h2 { font-size: 19px; font-weight: 500; color: var(--faint); margin-bottom: 46px; }
  .cover .annex { display: inline-block; padding: 10px 26px; border: 2px solid var(--accent); color: var(--accent);
    font-weight: 700; letter-spacing: 3px; margin-bottom: 60px; }
  .cover table { margin: 0 auto; border-collapse: collapse; font-size: 13.5px; }
  .cover td { padding: 7px 16px; border: 1px solid var(--line); text-align: left; }
  .cover td:first-child { font-weight: 700; background: #f6f4fb; }
  .cover .date { margin-top: 56px; color: var(--faint); font-size: 13px; }

  /* ---------- table of contents ---------- */
  .toc { padding: 60px 70px; page-break-after: always; }
  .toc h2 { font-size: 22px; margin-bottom: 22px; border-bottom: 2px solid var(--accent); padding-bottom: 8px; }
  .toc table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .toc th { background: #17102a; color: #fff; padding: 8px 10px; text-align: left; font-size: 11.5px; }
  .toc td { padding: 7px 10px; border: 1px solid var(--line); vertical-align: top; }
  .toc td.r { text-align: right; font-family: Consolas, monospace; }

  /* ---------- file sections ---------- */
  .file { padding: 46px 48px 60px; }
  .file-title {
    font-size: 17px; color: var(--accent); margin-bottom: 10px;
    border-left: 5px solid var(--accent); padding-left: 12px;
  }
  .file-meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; font-size: 12px; color: var(--faint); }
  .file-meta .badge { background: var(--accent); color: #fff; padding: 2px 9px; border-radius: 4px; font-family: Consolas, monospace; font-size: 10.5px; }
  .file-meta .path { font-family: Consolas, monospace; background: #f1f0f7; padding: 2px 8px; border-radius: 4px; }
  .file-meta .lines { font-family: Consolas, monospace; }
  .file-meta .purpose { font-style: italic; }

  .code {
    border: 1px solid var(--line); border-radius: 8px; overflow: hidden;
    font-family: Consolas, 'Courier New', monospace; font-size: 8.6pt; line-height: 1.5;
  }
  .line { display: flex; }
  .line:nth-child(even) { background: #fafafd; }
  .lno { width: 3.6em; flex-shrink: 0; text-align: right; padding-right: 0.9em; color: #b3b3c6;
    background: #f3f3f8; user-select: none; }
  .lc { white-space: pre-wrap; word-break: break-word; padding-right: 1em; }

  /* syntax colours */
  .c { color: #6a9955; } .s { color: #a31515; } .k { color: #0000c0; font-weight: 600; }
  .n { color: #098658; } .p { color: #c0009b; } .t { color: #7a3e00; font-weight: 600; }

  /* ---------- print ---------- */
  @page { size: A4; margin: 16mm 12mm; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .sheet { box-shadow: none; max-width: none; }
    .cover, .toc { padding: 30px 10px; }
    .file { padding: 0 0 20px; page-break-before: always; }
    .file:first-of-type { page-break-before: auto; }
    .code { font-size: 8pt; }
  }
</style>
</head>
<body>
  <div class="toolbar">
    <b>PromptForge — Code Appendix</b>
    <span>To save as PDF: Ctrl+P → Destination “Save as PDF” → Paper: A4 → Margins: Default → turn ON “Background graphics”</span>
    <button onclick="window.print()">Save as PDF</button>
  </div>

  <div class="sheet">
    <div class="cover">
      <div class="kicker">B.Tech Major Project</div>
      <h1>PromptForge</h1>
      <h2>AI Prompt Maker and Learner Studio — Learn, Build, Check &amp; Master Prompts</h2>
      <div class="annex">SOURCE CODE APPENDIX</div>
      <table>
        <tr><td>Project Title</td><td>PromptForge — AI Prompt Maker and Learner Studio</td></tr>
        <tr><td>Technology Stack</td><td>HTML5, CSS3, Vanilla JavaScript, Node.js, Express, SQLite, LLM API, Canvas API, GSAP</td></tr>
        <tr><td>Architecture</td><td>Single Page Application + REST API backend + LLM integration</td></tr>
        <tr><td>Modules</td><td>Dashboard, Learn, Prompt Lab, Practice, Assessment, Auth &amp; Cloud Sync, AI Evaluation</td></tr>
        <tr><td>Total Source Files</td><td>${FILES.length} files · ${totalLines} lines</td></tr>
        <tr><td>Storage</td><td>SQLite (server) + LocalStorage (offline mode)</td></tr>
      </table>
      <div class="date">Generated on ${today}</div>
    </div>

    <div class="toc">
      <h2>Index of Listings</h2>
      <table>
        <tr><th>Listing</th><th>File</th><th>Language</th><th>Lines</th><th>Purpose</th></tr>
        ${tocRows}
      </table>
    </div>

    ${sections}
  </div>
</body>
</html>`;

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, html, 'utf8');
  console.log(`Appendix written: ${OUT_FILE}`);
  console.log(`Files: ${FILES.length}, Total lines: ${totalLines}, Size: ${(html.length / 1024).toFixed(1)} KB`);
  buildPdf();
}

function buildPdf() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    (process.env.LOCALAPPDATA || '') + '\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  const chrome = candidates.find(p => { try { return p && fs.existsSync(p); } catch { return false; } });
  if (!chrome) {
    console.log('Chrome not found — open the HTML file and press Ctrl+P to export the PDF.');
    return;
  }
  const { execFileSync } = require('node:child_process');
  const pdfPath = OUT_FILE.replace(/\.html$/, '.pdf');
  const fileUrl = 'file:///' + OUT_FILE.replace(/\\/g, '/');
  try {
    execFileSync(chrome, [
      '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`, fileUrl
    ], { stdio: 'pipe', timeout: 120000 });
    console.log(`PDF written: ${pdfPath}`);
  } catch {
    console.log('PDF export failed — open the HTML file and press Ctrl+P instead.');
  }
}

build();
