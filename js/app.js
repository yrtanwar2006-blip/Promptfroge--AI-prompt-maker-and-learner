/* ============================================================
   PromptForge — Application core
   State (localStorage), SPA router, dashboard, lessons,
   prompt lab, practice, assessments, XP & streaks.
   ============================================================ */

const Store = {
  KEY: 'promptforge_state_v1',
  data: null,

  defaults() {
    return {
      lessonsDone: {},
      quizBest: {},
      practiceBest: {},
      practiceAttempts: 0,
      analyses: [],
      activity: [],
      xp: 0,
      streak: { count: 0, last: null },
      name: null,
      updatedAt: 0
    };
  },

  load() {
    try {
      const raw = localStorage.getItem(this.KEY);
      this.data = raw ? Object.assign(this.defaults(), JSON.parse(raw)) : this.defaults();
    } catch { this.data = this.defaults(); }
    this.touchStreak();
  },

  save() {
    this.data.updatedAt = Date.now();
    localStorage.setItem(this.KEY, JSON.stringify(this.data));
    scheduleCloudPush();
  },

  touchStreak() {
    const today = new Date().toISOString().slice(0, 10);
    if (this.data.streak.last === today) return;
    const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    this.data.streak.count = (this.data.streak.last === yesterday) ? this.data.streak.count + 1 : 1;
    this.data.streak.last = today;
    this.save();
  },

  addXP(n) { this.data.xp += n; this.save(); },

  completeLesson(id) {
    if (this.data.lessonsDone[id]) return false;
    this.data.lessonsDone[id] = true;
    this.addXP(50);
    this.syncBadges();
    return true;
  },

  recordQuiz(id, pct) {
    const prev = this.data.quizBest[id] || 0;
    const isNewBest = pct > prev;
    if (isNewBest) this.data.quizBest[id] = pct;
    if (pct >= 60) this.addXP(40 + Math.round(pct / 5));
    else this.addXP(10);
    this.syncBadges();
    return isNewBest;
  },

  recordPractice(id, score) {
    this.data.practiceAttempts += 1;
    const prev = this.data.practiceBest[id] || 0;
    const isNewBest = score > prev;
    if (isNewBest) this.data.practiceBest[id] = score;
    this.addXP(15);
    this.syncBadges();
    return isNewBest;
  },

  recordAnalysis(result) {
    this.data.analyses.unshift({ dims: result.dims, overall: result.overall, when: Date.now() });
    this.data.analyses = this.data.analyses.slice(0, 6);
    this.save();
  },

  syncBadges() {
    const d = this.data;
    const lessonsDone = Object.keys(d.lessonsDone).length;
    const quizzesPassed = Object.values(d.quizBest).filter(v => v >= 60).length;
    $('#nav-learn-badge').textContent = Math.round(lessonsDone / LESSONS.length * 100) + '%';
    $('#nav-quiz-badge').textContent = `${quizzesPassed}/${QUIZZES.length}`;
    $('#nav-practice-badge').textContent = d.practiceAttempts;
    $('#sidebar-xp').textContent = d.xp;
  }
};

/* ============================================================
   UI helpers
   ============================================================ */

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

function esc(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ============================================================
   Router
   ============================================================ */

function showPage(page) {
  $$('.page').forEach(p => p.classList.remove('active'));
  $(`#page-${page}`).classList.add('active');
  $$('.nav-item').forEach(n => n.classList.toggle('active', n.dataset.page === page));
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (page === 'dashboard') renderDashboard();
  if (page === 'learn') renderLessons();
  if (page === 'practice') renderPracticeGrid();
  if (page === 'assessment') renderQuizGrid();
}

/* ============================================================
   Dashboard
   ============================================================ */

function renderDashboard() {
  const d = Store.data;

  const lessonsDone = Object.keys(d.lessonsDone).length;
  const quizzesPassed = Object.values(d.quizBest).filter(v => v >= 60).length;
  const avg = Object.keys(d.quizBest).length
    ? Math.round(Object.values(d.quizBest).reduce((a, b) => a + b, 0) / Object.keys(d.quizBest).length)
    : null;

  $('#stat-lessons').innerHTML = `${lessonsDone}<span class="stat-den">/${LESSONS.length}</span>`;
  $('#stat-lessons-bar').style.width = (lessonsDone / LESSONS.length * 100) + '%';
  $('#stat-quizzes').innerHTML = `${quizzesPassed}<span class="stat-den">/${QUIZZES.length}</span>`;
  $('#stat-quizzes-bar').style.width = (quizzesPassed / QUIZZES.length * 100) + '%';
  $('#stat-practice').textContent = d.practiceAttempts;
  $('#stat-practice-bar').style.width = Math.min(d.practiceAttempts * 10, 100) + '%';
  $('#stat-avg').textContent = avg === null ? '—' : avg + '%';
  $('#stat-avg-bar').style.width = (avg || 0) + '%';

  $('#nav-learn-badge').textContent = Math.round(lessonsDone / LESSONS.length * 100) + '%';
  $('#nav-quiz-badge').textContent = `${quizzesPassed}/${QUIZZES.length}`;
  $('#nav-practice-badge').textContent = d.practiceAttempts;
  $('#sidebar-xp').textContent = d.xp;

  const hr = new Date().getHours();
  const part = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  $('#dash-greeting').textContent = `${part}${d.name ? ', ' + d.name : ''} — keep forging.`;

  $('#streak-display').textContent = `🔥 ${d.streak.count} day${d.streak.count === 1 ? '' : 's'}`;
  $('#streak-note').textContent = d.streak.count >= 3
    ? 'Impressive consistency. Momentum is compounding.'
    : 'Visit daily to grow your streak.';

  const act = $('#activity-list');
  act.innerHTML = d.activity.map(a => `<li>${a.text}</li>`).join('');
  $('#activity-empty').style.display = d.activity.length ? 'none' : 'block';

  drawChart();
  drawRadar();
}

function drawChart() {
  const canvas = $('#chart-canvas');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = 420, H = 300;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const vals = QUIZZES.map(q => Store.data.quizBest[q.id] ?? null);
  const any = vals.some(v => v !== null);
  $('#chart-empty').style.display = any ? 'none' : 'block';
  if (!any) return;

  const bw = 40, gap = (W - 40 - bw * QUIZZES.length) / (QUIZZES.length - 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.fillStyle = 'rgba(168,158,199,0.9)';
  ctx.font = '10px JetBrains Mono, monospace';
  for (let g = 0; g <= 100; g += 25) {
    const y = H - 34 - (g / 100) * (H - 70);
    ctx.beginPath(); ctx.moveTo(30, y); ctx.lineTo(W - 10, y); ctx.stroke();
    ctx.fillText(g + '', 6, y + 3);
  }
  vals.forEach((v, i) => {
    const x = 34 + i * (bw + gap);
    const h = v === null ? 0 : (v / 100) * (H - 70);
    const y = H - 34 - h;
    const grad = ctx.createLinearGradient(0, y, 0, H - 34);
    grad.addColorStop(0, v >= 60 ? '#22d3ee' : '#8b5cf6');
    grad.addColorStop(1, 'rgba(139,92,246,0.25)');
    ctx.fillStyle = v === null ? 'rgba(255,255,255,0.06)' : grad;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, Math.max(h, v === null ? 4 : 0), 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(244,240,255,0.85)';
    ctx.font = '11px Space Grotesk, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(v === null ? '—' : v + '', x + bw / 2, y - 8);
    ctx.fillStyle = 'rgba(168,158,199,0.8)';
    ctx.font = '9.5px JetBrains Mono, monospace';
    ctx.fillText('Q' + (i + 1), x + bw / 2, H - 16);
  });
  ctx.textAlign = 'left';
}

function drawRadar() {
  const canvas = $('#radar-canvas');
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = 420, H = 340;
  canvas.width = W * dpr; canvas.height = H * dpr;
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const latest = Store.data.analyses[0];
  $('#radar-empty').style.display = latest ? 'none' : 'block';

  const keys = ['Clarity', 'Specificity', 'Context', 'Structure', 'Constraints'];
  const cx = W / 2, cy = H / 2 + 8, R = 112;
  const n = keys.length;

  const pt = (i, r) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
  };

  for (let ring = 1; ring <= 4; ring++) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const [x, y] = pt(i % n, (R * ring) / 4);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.stroke();
  }

  ctx.font = '11px Space Grotesk, sans-serif';
  keys.forEach((k, i) => {
    const [x, y] = pt(i, R);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(x, y);
    ctx.strokeStyle = 'rgba(255,255,255,0.09)'; ctx.stroke();
    const [lx, ly] = pt(i, R + 24);
    ctx.fillStyle = 'rgba(168,158,199,0.95)';
    ctx.textAlign = Math.abs(lx - cx) < 12 ? 'center' : lx > cx ? 'left' : 'right';
    ctx.fillText(k, lx, ly + 4);
  });

  if (!latest) return;
  const vals = keys.map(k => latest.dims[k]);

  ctx.beginPath();
  vals.forEach((v, i) => {
    const [x, y] = pt(i, (v / 100) * R);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  });
  ctx.closePath();
  const grad = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
  grad.addColorStop(0, 'rgba(139,92,246,0.55)');
  grad.addColorStop(1, 'rgba(34,211,238,0.45)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 2; ctx.stroke();

  vals.forEach((v, i) => {
    const [x, y] = pt(i, (v / 100) * R);
    ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#f472d0'; ctx.fill();
  });
  ctx.textAlign = 'left';
}

/* ============================================================ Learn */

function renderLessons() {
  const done = Store.data.lessonsDone;
  const grid = $('#lesson-grid');
  grid.innerHTML = LESSONS.map(l => `
    <div class="lesson-card hoverable ${done[l.id] ? 'done' : ''}" data-lesson="${l.id}">
      ${done[l.id] ? '<div class="lesson-done-tick">✓</div>' : ''}
      <span class="lesson-num">LESSON ${l.num} · ${l.minutes} MIN</span>
      <h3>${l.title}</h3>
      <p>${l.blurb}</p>
      <span class="lesson-go">${done[l.id] ? 'Review lesson →' : 'Start lesson →'}</span>
    </div>`).join('');

  const n = Object.keys(done).length;
  $('#learn-progress-fill').style.width = (n / LESSONS.length * 100) + '%';
  $('#learn-progress-text').textContent = `${n} of ${LESSONS.length} lessons`;

  $$('#lesson-grid .lesson-card').forEach(card => {
    card.addEventListener('click', () => openLesson(card.dataset.lesson));
  });
}

function openLesson(id) {
  const l = LESSONS.find(x => x.id === id);
  $('#lesson-article').innerHTML = `
    <h2>${l.title}</h2>
    <div class="la-meta">LESSON ${l.num} · ${l.minutes} MIN READ</div>
    ${l.body}
    <div class="lesson-actions">
      <button class="cta hoverable" id="mark-done">${Store.data.lessonsDone[id] ? '✓ Completed' : 'Mark as Complete · +50 XP'}</button>
    </div>`;
  $('#mark-done').addEventListener('click', () => {
    if (Store.completeLesson(id)) toast('Lesson complete! +50 XP');
    else toast('Already completed — nice review though.');
    openLesson(id);
    syncBadges();
  });
  showPage('lesson-view');
}

/* ============================================================ Prompt Lab */

function initLab() {
  $$('.lab-tab').forEach(tab => tab.addEventListener('click', () => {
    $$('.lab-tab').forEach(t => t.classList.remove('active'));
    $$('.lab-pane').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    $(`#lab-${tab.dataset.lab}`).classList.add('active');
  }));

  $('#build-btn').addEventListener('click', () => {
    const role = $('#b-role').value.trim();
    const task = $('#b-task').value.trim();
    const context = $('#b-context').value.trim();
    const format = $('#b-format').value.trim();
    const constraints = $('#b-constraints').value.trim();
    const example = $('#b-example').value.trim();

    if (!task) { toast('The Task field is required — what should the AI do?'); return; }

    const parts = [];
    if (role) parts.push('ROLE:\n' + role);
    if (context) parts.push('CONTEXT:\n' + context);
    parts.push('TASK:\n' + task);
    if (format) parts.push('FORMAT:\n' + format);
    if (constraints) parts.push('CONSTRAINTS:\n' + constraints);
    if (example) parts.push('EXAMPLE:\n' + example);
    const built = parts.join('\n\n---\n\n');

    $('#built-prompt').textContent = built;
    Store.addXP(10);
    Store.log('Forged a new prompt in the <b>Prompt Maker</b> · +10 XP');
    syncBadges();
    toast('Prompt forged! +10 XP');
  });

  $('#copy-built').addEventListener('click', async () => {
    const txt = $('#built-prompt').textContent;
    try { await navigator.clipboard.writeText(txt); toast('Copied to clipboard.'); }
    catch { toast('Copy failed — select the text manually.'); }
  });

  $('#check-built').addEventListener('click', () => {
    const txt = $('#built-prompt').textContent;
    if (txt.startsWith('Fill the fields')) { toast('Forge a prompt first.'); return; }
    $('#check-input').value = txt;
    $$('.lab-tab').forEach(t => t.classList.remove('active'));
    $$('.lab-pane').forEach(p => p.classList.remove('active'));
    $('.lab-tab[data-lab="checker"]').classList.add('active');
    $('#lab-checker').classList.add('active');
    runAnalysis(txt, $('#checker-report'));
  });

  $('#analyze-btn').addEventListener('click', () => {
    const txt = $('#check-input').value.trim();
    if (!txt) { toast('Paste or type a prompt first.'); return; }
    runAnalysis(txt, $('#checker-report'));
  });

  let sampleIdx = 0;
  $('#sample-btn').addEventListener('click', () => {
    $('#check-input').value = SAMPLE_PROMPTS[sampleIdx % SAMPLE_PROMPTS.length];
    sampleIdx++;
  });
}

function runAnalysis(text, mount) {
  const r = Analyzer.analyze(text);
  Store.recordAnalysis(r);

  const rows = Object.entries(r.dims).map(([k, v]) => `
    <div class="score-row">
      <div class="score-row-top"><b>${k}</b><span>${v}/100</span></div>
      <div class="score-track"><div class="score-fill" style="width:0%;background:${Analyzer.scoreColor(v)}" data-w="${v}"></div></div>
    </div>`).join('');

  const sugs = [
    ...r.strengths.map(s => `<li class="good">${s}</li>`),
    ...r.suggestions.map(s => `<li>${s}</li>`)
  ].join('');

  mount.innerHTML = `
    <div class="report-head">
      <div class="grade-ring" style="--grade-pct:${r.overall};--grade-color:${r.grade.color}">${r.grade.g}</div>
      <div>
        <div class="report-grade-word" style="color:${r.grade.color}">${r.grade.word}</div>
        <div class="report-verdict">Overall score ${r.overall}/100 · ${r.words} words · grade ${r.grade.g}</div>
      </div>
    </div>
    ${rows}
    <div class="suggestions"><h4>Feedback</h4><ul>${sugs}</ul></div>
    <div class="improved-block">
      <h4>Suggested Upgrade</h4>
      <pre class="prompt-output">${esc(r.improved)}</pre>
    </div>`;

  requestAnimationFrame(() => requestAnimationFrame(() => {
    mount.querySelectorAll('.score-fill').forEach(f => { f.style.width = f.dataset.w + '%'; });
  }));
  syncBadges();
}

/* ============================================================ Practice */

function renderPracticeGrid() {
  const grid = $('#practice-grid');
  grid.style.display = 'grid';
  $('#practice-workspace').style.display = 'none';
  grid.innerHTML = PRACTICE.map(p => {
    const best = Store.data.practiceBest[p.id];
    return `
    <div class="practice-card hoverable" data-practice="${p.id}">
      <span class="diff diff-${p.diff}">${p.diff}</span>
      <h3>${p.title}</h3>
      <p>${p.brief.replace(/<[^>]+>/g, '')}</p>
      <span class="best">${best !== undefined ? 'Best score: ' + best + '/100' : 'Not attempted yet'}</span>
      <button class="ghost-btn hoverable practice-open">Open exercise →</button>
    </div>`;
  }).join('');
  $$('#practice-grid .practice-card').forEach(card => {
    card.addEventListener('click', () => openPractice(card.dataset.practice));
  });
}

let activePractice = null;
function openPractice(id) {
  activePractice = id;
  const p = PRACTICE.find(x => x.id === id);
  $('#practice-grid').style.display = 'none';
  const ws = $('#practice-workspace');
  ws.style.display = 'flex';
  $('#practice-brief').innerHTML = `
    <h3 class="panel-title">${p.title}</h3>
    <p>${p.brief}</p>
    <div class="pb-scenario">${p.scenario}</div>`;
  $('#practice-input').value = '';
  $('#practice-report').innerHTML = '<p class="panel-empty">Write your prompt and score it — aim for 70+.</p>';
  $('#model-answer-slot')?.remove();
}

function initPractice() {
  $('#practice-back').addEventListener('click', renderPracticeGrid);
  $('#practice-submit').addEventListener('click', () => {
    const txt = $('#practice-input').value.trim();
    if (!txt) { toast('Write your prompt first.'); return; }
    const r = Analyzer.analyze(txt);
    const isBest = Store.recordPractice(activePractice, r.overall);
    if (isBest) toast(`New personal best: ${r.overall}/100! +15 XP`);
    else toast(`Scored ${r.overall}/100. +15 XP`);
    runAnalysis(txt, $('#practice-report'));
    renderPracticeGridInlineKeep();
    syncBadges();
  });
  $('#practice-model').addEventListener('click', () => {
    const p = PRACTICE.find(x => x.id === activePractice);
    let slot = $('#model-answer-slot');
    if (!slot) {
      slot = document.createElement('div');
      slot.id = 'model-answer-slot';
      slot.className = 'model-answer';
      $('#practice-brief').appendChild(slot);
    }
    slot.textContent = 'MODEL ANSWER:\n\n' + p.model;
    toast('Model answer revealed. Study it, then improve yours.');
  });
}

function renderPracticeGridInlineKeep() {
  PRACTICE.forEach(p => {
    const card = document.querySelector(`[data-practice="${p.id}"] .best`);
    if (card) card.textContent = 'Best score: ' + (Store.data.practiceBest[p.id] ?? '—') + '/100';
  });
}

/* ============================================================ Assessments */

function renderQuizGrid() {
  $('#quiz-grid').style.display = 'grid';
  $('#quiz-runner').style.display = 'none';
  const passed = Object.values(Store.data.quizBest).filter(v => v >= 60).length;
  $('#quiz-grid').innerHTML = QUIZZES.map((q, i) => {
    const best = Store.data.quizBest[q.id];
    const isPassed = best !== undefined && best >= 60;
    return `
    <div class="quiz-card hoverable ${isPassed ? 'passed' : ''}" data-quiz="${q.id}">
      <span class="lesson-num">QUIZ ${String(i + 1).padStart(2, '0')} · ${q.questions.length} QUESTIONS · PASS 60%</span>
      <h3>${q.title}</h3>
      <div class="quiz-meta">Based on Lesson ${String(i + 1).padStart(2, '0')}</div>
      <div class="quiz-best">${best !== undefined ? 'Best: ' + best + '%' + (isPassed ? ' · PASSED ✓' : ' · not passed yet') : 'Not attempted yet'}</div>
      <button class="ghost-btn hoverable quiz-open">${best !== undefined ? 'Retake quiz →' : 'Start quiz →'}</button>
    </div>`;
  }).join('');
  $$('#quiz-grid .quiz-card').forEach(card => {
    card.addEventListener('click', () => startQuiz(card.dataset.quiz));
  });
  $('#nav-quiz-badge').textContent = `${passed}/${QUIZZES.length}`;
}

let quizState = null;
function startQuiz(id) {
  quizState = { id, idx: 0, correct: 0, answered: false };
  $('#quiz-grid').style.display = 'none';
  $('#quiz-runner').style.display = 'flex';
  renderQuizQuestion();
}

function renderQuizQuestion() {
  const quiz = QUIZZES.find(q => q.id === quizState.id);
  const q = quiz.questions[quizState.idx];
  quizState.answered = false;

  $('#quiz-panel').innerHTML = `
    <div class="quiz-progress">QUESTION ${quizState.idx + 1} / ${quiz.questions.length} · ${quiz.title.toUpperCase()}</div>
    <div class="quiz-q">${q.q}</div>
    <div class="quiz-opts">
      ${q.opts.map((o, i) => `<button class="quiz-opt hoverable" data-opt="${i}">${String.fromCharCode(65 + i)}. ${o}</button>`).join('')}
    </div>
    <div class="quiz-explain" id="quiz-explain">${q.explain}</div>
    <div style="margin-top:20px;display:flex;gap:12px;">
      <button class="cta hoverable" id="quiz-next" style="display:none;">${quizState.idx + 1 === quiz.questions.length ? 'See Results' : 'Next Question'} →</button>
    </div>`;

  $$('#quiz-panel .quiz-opt').forEach(btn => {
    btn.addEventListener('click', () => {
      if (quizState.answered) return;
      quizState.answered = true;
      const picked = Number(btn.dataset.opt);
      const right = picked === q.a;
      if (right) quizState.correct++;
      $$('#quiz-panel .quiz-opt').forEach(b => {
        b.disabled = true;
        if (Number(b.dataset.opt) === q.a) b.classList.add('correct');
      });
      if (!right) btn.classList.add('wrong');
      $('#quiz-explain').style.display = 'block';
      $('#quiz-next').style.display = 'inline-block';
    });
  });

  $('#quiz-next').addEventListener('click', () => {
    quizState.idx++;
    if (quizState.idx < quiz.questions.length) renderQuizQuestion();
    else finishQuiz();
  });
}

function finishQuiz() {
  const quiz = QUIZZES.find(q => q.id === quizState.id);
  const pct = Math.round((quizState.correct / quiz.questions.length) * 100);
  const passed = pct >= 60;
  const newBest = Store.recordQuiz(quizState.id, pct);

  $('#quiz-panel').innerHTML = `
    <div class="quiz-result">
      <div class="big-score ${passed ? 'pass' : 'fail'}">${pct}%</div>
      <p>You answered <b>${quizState.correct}</b> of <b>${quiz.questions.length}</b> correctly.
      ${passed ? (newBest ? 'New personal best — quiz PASSED. ' : 'Quiz PASSED. ') : 'You need 60% to pass — review the lesson and retake. '}
      ${passed ? '+' + (40 + Math.round(pct / 5)) + ' XP earned.' : '+10 XP for trying.'}</p>
      <div style="display:flex;gap:12px;justify-content:center;">
        <button class="ghost-btn hoverable" id="quiz-retry">Retake</button>
        <button class="cta hoverable" id="quiz-done">Back to Assessments</button>
      </div>
    </div>`;
  $('#quiz-retry').addEventListener('click', () => startQuiz(quizState.id));
  $('#quiz-done').addEventListener('click', () => { renderQuizGrid(); syncBadges(); });
  toast(passed ? 'Quiz passed! Well done.' : 'Not quite — you\'ll get it next time.');
}

/* ============================================================ Cloud sync + Auth */

let cloudPushTimer = null;
function scheduleCloudPush() {
  if (!API.online || !API.token) return;
  clearTimeout(cloudPushTimer);
  cloudPushTimer = setTimeout(() => {
    API.putProgress(Store.data).catch(() => {});
  }, 900);
}

async function syncFromCloud() {
  try {
    const cloud = await API.getProgress();
    if (cloud.data && (cloud.updatedAt || 0) > (Store.data.updatedAt || 0)) {
      Store.data = Object.assign(Store.defaults(), cloud.data);
      localStorage.setItem(Store.KEY, JSON.stringify(Store.data));
      renderDashboard();
      syncBadges();
      toast('Progress restored from the cloud.');
    } else {
      await API.putProgress(Store.data);
    }
  } catch { /* keep working locally */ }
}

function renderAccount() {
  const dot = $('#acc-dot');
  const label = $('#acc-label');
  if (!dot || !label) return;
  dot.className = 'acc-dot';
  if (API.token && API.user) {
    dot.classList.add('cloud');
    label.textContent = '☁ ' + API.user.name;
  } else if (API.online) {
    dot.classList.add('online');
    label.textContent = 'Sign in to sync';
  } else {
    label.textContent = 'Offline mode';
  }
}

let authMode = 'login';

function openAuth(mode = 'login', message = '') {
  authMode = mode;
  $('#auth-modal').style.display = 'grid';
  $('#auth-error').classList.remove('show');
  renderAuthModal(message);
}

function closeAuth() {
  $('#auth-modal').style.display = 'none';
}

function renderAuthModal(message = '') {
  const loggedIn = !!API.user;
  $('#auth-sub').textContent = message || (loggedIn
    ? 'Your progress syncs to your PromptForge server.'
    : 'Sign in to sync your progress and unlock AI reviews.');
  $('#auth-tabs').style.display = loggedIn ? 'none' : 'flex';
  $('#auth-name-field').style.display = (!loggedIn && authMode === 'register') ? 'flex' : 'none';
  $('#auth-email').closest('.field').style.display = loggedIn ? 'none' : 'flex';
  $('#auth-pass').closest('.field').style.display = loggedIn ? 'none' : 'flex';
  $('#auth-submit').style.display = loggedIn ? 'none' : 'block';
  $('#auth-submit').textContent = authMode === 'register' ? 'Create account' : 'Sign in';

  let box = $('#auth-account-box');
  if (loggedIn) {
    if (!box) {
      box = document.createElement('div');
      box.id = 'auth-account-box';
      box.className = 'auth-account-info';
      $('#auth-tabs').before(box);
    }
    const aiLine = !API.online ? 'Server offline'
      : API.ai.mode === 'llm' ? 'AI review ready · ' + API.ai.model
      : API.ai.mode === 'mock' ? 'AI in mock mode (testing)'
      : 'AI key not configured on server';
    box.innerHTML = `
      <div class="big">☁ ${esc(API.user.name)}</div>
      <div class="mail">${esc(API.user.email)}</div>
      <div class="auth-usage">${esc(aiLine)}</div>
      <button class="ghost-btn hoverable" id="auth-signout" style="margin-top:12px;">Sign out</button>`;
    $('#auth-signout').addEventListener('click', signOut);
  } else if (box) {
    box.remove();
  }
}

async function submitAuth() {
  const errEl = $('#auth-error');
  const btn = $('#auth-submit');
  errEl.classList.remove('show');
  btn.disabled = true;
  const oldLabel = btn.textContent;
  btn.textContent = 'Please wait…';
  try {
    if (authMode === 'register') {
      await API.register($('#auth-name').value.trim(), $('#auth-email').value.trim(), $('#auth-pass').value);
    } else {
      await API.login($('#auth-email').value.trim(), $('#auth-pass').value);
    }
    closeAuth();
    renderAccount();
    await syncFromCloud();
    toast(`Welcome, ${API.user.name}! Cloud sync is on.`);
  } catch (e) {
    errEl.textContent = e.message;
    errEl.classList.add('show');
  } finally {
    btn.disabled = false;
    btn.textContent = oldLabel;
  }
}

async function signOut() {
  await API.logout();
  closeAuth();
  renderAccount();
  toast('Signed out. Your progress stays on this device.');
}

/* ============================================================ AI review */

async function runAIReview() {
  const text = $('#check-input').value.trim();
  if (text.length < 10) { toast('Write or paste a prompt first (10+ characters).'); return; }
  if (!API.online) { toast('Start the server with start.bat to use AI Review.'); return; }
  if (!API.token) { openAuth('login', 'Sign in to unlock AI reviews.'); return; }

  const btn = $('#ai-review-btn');
  const oldLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = '✦ Reviewing…';
  $('#checker-report').innerHTML = '<p class="panel-empty">The AI is reading your prompt…</p>';

  try {
    const res = await API.aiEvaluate(text);
    renderAIReport($('#checker-report'), res, text);

    const local = Analyzer.analyze(text);
    Store.recordAnalysis({
      dims: {
        Clarity: local.dims.Clarity, Specificity: local.dims.Specificity, Context: local.dims.Context,
        Structure: local.dims.Structure, Constraints: local.dims.Constraints
      },
      overall: local.overall
    });

    Store.log(`AI review scored <b>${local.overall}/100</b> · local heuristic`);
    syncBadges();
    toast('AI review complete.');
  } catch (e) {
    $('#checker-report').innerHTML = `<p class="panel-empty">${esc(e.message)}</p>`;
    toast(e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = oldLabel;
  }
}

function renderAIReport(mount, res, promptText) {
  const ev = res.evaluation;
  const grade = Analyzer.gradeFor(ev.overall);
  const local = Analyzer.analyze(promptText);
  const usage = res.usage || {};

  const rows = Object.entries({
    Clarity: ev.dimensions.clarity, Specificity: ev.dimensions.specificity,
    Context: ev.dimensions.context, Structure: ev.dimensions.structure,
    Constraints: ev.dimensions.constraints
  }).map(([k, v]) => `
    <div class="score-row">
      <div class="score-row-top"><b>${k}</b><span>${v}/100</span></div>
      <div class="score-track"><div class="score-fill" style="width:0%;background:${Analyzer.scoreColor(v)}" data-w="${v}"></div></div>
    </div>`).join('');

  const strengths = ev.strengths.length
    ? ev.strengths.map(s => `<li class="good">${esc(s)}</li>`).join('')
    : '<li class="good">No notable strengths detected — the suggestions below are the fastest wins.</li>';

  mount.innerHTML = `
    <div class="report-head">
      <div class="grade-ring" style="--grade-pct:${ev.overall};--grade-color:${grade.color}">${grade.g}</div>
      <div>
        <span class="ai-badge">✦ AI REVIEW · ${esc(String(res.model || 'AI').toUpperCase())}</span>
        <div class="report-grade-word" style="color:${grade.color};margin-top:8px;">${grade.word}</div>
        <div class="report-verdict">AI score ${ev.overall}/100 · ${local.words} words</div>
      </div>
    </div>
    ${ev.verdict ? `<div class="ai-verdict">${esc(ev.verdict)}</div>` : ''}
    ${rows}
    <div class="suggestions">
      <h4>What works</h4>
      <ul>${strengths}</ul>
      <h4 style="margin-top:16px;">What to improve</h4>
      <ul>${ev.improvements.map(s => `<li>${esc(s)}</li>`).join('')}</ul>
    </div>
    <div class="improved-block">
      <h4>AI-rewritten prompt</h4>
      <pre class="prompt-output">${esc(ev.rewritten)}</pre>
    </div>
    <div class="ai-compare">
      AI ${ev.overall}/100 (${grade.g}) · Local heuristic ${local.overall}/100 (${local.grade.g})${usage.usedToday ? ` · AI reviews today: ${usage.usedToday}/${usage.dailyLimit}` : ''}
    </div>`;

  requestAnimationFrame(() => requestAnimationFrame(() => {
    mount.querySelectorAll('.score-fill').forEach(f => { f.style.width = f.dataset.w + '%'; });
  }));
}

/* ============================================================ Boot */

function init() {
  Store.load();

  if (!Store.data.name) {
    const modal = $('#welcome-modal');
    modal.style.display = 'grid';
    const submit = () => {
      Store.data.name = ($('#welcome-name').value || '').trim().slice(0, 24) || 'Learner';
      Store.save();
      modal.style.display = 'none';
      renderDashboard();
      toast(`Welcome, ${Store.data.name}! Your journey starts now.`);
    };
    $('#welcome-go').addEventListener('click', submit);
    $('#welcome-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    setTimeout(() => $('#welcome-name').focus(), 100);
  }

  $$('.nav-item').forEach(btn => btn.addEventListener('click', () => showPage(btn.dataset.page)));
  $$('.stat-card[data-goto]').forEach(card => {
    card.addEventListener('click', () => showPage(card.dataset.goto));
  });
  $('#lesson-back').addEventListener('click', () => showPage('learn'));

  initLab();
  initPractice();
  $('#quiz-back').addEventListener('click', renderQuizGrid);

  /* auth + cloud */
  $('#account-chip').addEventListener('click', () => openAuth('login'));
  $('#auth-close').addEventListener('click', closeAuth);
  $$('.auth-tab').forEach(tab => tab.addEventListener('click', () => {
    authMode = tab.dataset.auth;
    $$('.auth-tab').forEach(t => t.classList.toggle('active', t === tab));
    renderAuthModal();
  }));
  $('#auth-submit').addEventListener('click', submitAuth);
  $('#auth-pass').addEventListener('keydown', (e) => { if (e.key === 'Enter') submitAuth(); });
  $('#ai-review-btn').addEventListener('click', runAIReview);

  syncBadges();
  showPage('dashboard');

  API.init().then(async (online) => {
    renderAccount();
    if (online && API.token && API.user) await syncFromCloud();
  });
}

document.addEventListener('DOMContentLoaded', init);
/* ============================================================
   End of application core
   ============================================================ */