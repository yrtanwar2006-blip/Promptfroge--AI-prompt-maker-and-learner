/* ============================================================
   PromptForge — API server
   Express REST API + SQLite + LLM evaluation + static hosting.

   Start:  npm install  →  npm start  →  http://localhost:3000
   ============================================================ */

const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const express = require('express');

/* ---------- configuration (must load before modules read env) ---------- */
const ROOT = path.join(__dirname, '..');
try { process.loadEnvFile(path.join(ROOT, '.env')); } catch { /* .env optional */ }

// Validate required environment variables
if (!process.env.AI_API_KEY) {
  console.warn('[WARN] AI_API_KEY not set in .env — AI reviews will use mock mode.');
}
if (!process.env.PORT) {
  console.warn('[WARN] PORT not set in .env — defaulting to 3000.');
}

const db = require('./db');
const { evaluatePrompt, aiStatus } = require('./ai');

const PORT = Number(process.env.PORT) || 3000;
const AI_DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT) || 40;

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '200kb' }));

/* CORS for the Live Server dev workflow (frontend on another port) */
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

/* ============================================================
   Helpers
   ============================================================ */

const now = () => Date.now();
const today = () => new Date().toISOString().slice(0, 10);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password, salt, expectedHex) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function issueToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
  return token;
}

function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
  const row = db.prepare(`
    SELECT sessions.token, users.id, users.name, users.email
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token = ?
  `).get(token);
  if (!row) return res.status(401).json({ error: 'Session expired — please sign in again.' });
  req.user = { id: row.id, name: row.name, email: row.email };
  req.token = token;
  next();
}

function usageToday(userId) {
  return db.prepare('SELECT COUNT(*) AS n FROM ai_usage WHERE user_id = ? AND day = ?')
    .get(userId, today()).n;
}

/* ============================================================
   Health
   ============================================================ */

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    name: 'PromptForge API',
    version: '2.0.0',
    ai: aiStatus()
  });
});

/* ============================================================
   Auth
   ============================================================ */

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body.name || '').trim().slice(0, 24);
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (name.length < 2) return res.status(400).json({ error: 'Name must be at least 2 characters.' });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) return res.status(409).json({ error: 'An account with this email already exists.' });

  const salt = crypto.randomBytes(16).toString('hex');
  const passHash = hashPassword(password, salt);
  const info = db.prepare('INSERT INTO users (name, email, pass_hash, salt) VALUES (?, ?, ?, ?)')
    .run(name, email, passHash, salt);
  const userId = Number(info.lastInsertRowid);
  const token = issueToken(userId);

  res.status(201).json({ token, user: { name, email } });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  const user = db.prepare('SELECT id, name, email, pass_hash, salt FROM users WHERE email = ?').get(email);
  if (!user || !verifyPassword(password, user.salt, user.pass_hash)) {
    return res.status(401).json({ error: 'Incorrect email or password.' });
  }
  const token = issueToken(user.id);
  res.json({ token, user: { name: user.name, email: user.email } });
});

app.post('/api/auth/logout', auth, (req, res) => {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(req.token);
  res.json({ ok: true });
});

app.get('/api/me', auth, (req, res) => {
  const progress = db.prepare('SELECT updated_at FROM progress WHERE user_id = ?').get(req.user.id);
  res.json({
    user: req.user,
    ai: { usedToday: usageToday(req.user.id), dailyLimit: AI_DAILY_LIMIT },
    cloudUpdatedAt: progress ? progress.updated_at : null
  });
});

/* ============================================================
   Progress sync
   ============================================================ */

app.get('/api/progress', auth, (req, res) => {
  const row = db.prepare('SELECT data, updated_at FROM progress WHERE user_id = ?').get(req.user.id);
  res.json({
    data: row ? JSON.parse(row.data) : null,
    updatedAt: row ? row.updated_at : null
  });
});

app.put('/api/progress', auth, (req, res) => {
  const { data, updatedAt } = req.body || {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return res.status(400).json({ error: 'Invalid progress payload.' });
  }
  const serialized = JSON.stringify(data);
  if (serialized.length > 100000) {
    return res.status(413).json({ error: 'Progress payload too large.' });
  }
  const ts = Number(updatedAt) || now();
  db.prepare(`
    INSERT INTO progress (user_id, data, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
  `).run(req.user.id, serialized, ts);
  res.json({ ok: true, updatedAt: ts });
});

/* ============================================================
   AI evaluation
   ============================================================ */

app.post('/api/ai/evaluate', auth, async (req, res) => {
  const promptText = String(req.body.prompt || '').trim();
  if (promptText.length < 10) {
    return res.status(400).json({ error: 'Prompt is too short to evaluate (minimum 10 characters).' });
  }
  if (promptText.length > 6000) {
    return res.status(400).json({ error: 'Prompt is too long (maximum 6000 characters).' });
  }
  if (aiStatus().mode === 'off') {
    return res.status(503).json({
      error: 'AI is not configured. Add AI_API_KEY to the .env file and restart the server.',
      code: 'AI_NOT_CONFIGURED'
    });
  }

  const used = usageToday(req.user.id);
  if (used >= AI_DAILY_LIMIT) {
    return res.status(429).json({ error: `Daily AI review limit reached (${AI_DAILY_LIMIT}). Try again tomorrow.` });
  }

  try {
    const result = await evaluatePrompt(promptText);
    db.prepare('INSERT INTO ai_usage (user_id, chars, day) VALUES (?, ?, ?)')
      .run(req.user.id, promptText.length, today());
    res.json({
      ...result,
      usage: { usedToday: used + 1, dailyLimit: AI_DAILY_LIMIT }
    });
  } catch (err) {
    console.error('[AI] evaluation failed:', err.message, err.detail || '');
    const status = err.status || 502;
    res.status(status).json({
      error: status === 503 ? err.message : 'The AI service could not complete the review. Please try again.',
      code: err.code || 'AI_ERROR',
      detail: process.env.NODE_ENV === 'development' ? err.detail : undefined
    });
  }
});

/* ============================================================
   Static frontend (with private-path guards)
   ============================================================ */

const PRIVATE_PREFIXES = ['/server', '/node_modules', '/.git', '/tools'];
app.use((req, res, next) => {
  const p = req.path.toLowerCase();
  if (PRIVATE_PREFIXES.some(prefix => p === prefix || p.startsWith(prefix + '/')) ||
      p === '/.env' || p === '/.env.example' || p === '/package.json') {
    return res.status(404).json({ error: 'Not found' });
  }
  next();
});

app.use(express.static(ROOT, { extensions: ['html'] }));

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Endpoint not found' });
  res.sendFile(path.join(ROOT, 'index.html'));
});

/* ============================================================
   Boot
   ============================================================ */

app.listen(PORT, () => {
  const status = aiStatus();
  console.log('');
  console.log('  PromptForge server running');
  console.log(`  → App:   http://localhost:${PORT}`);
  console.log(`  → AI:    ${status.mode === 'llm' ? 'configured (' + status.model + ')' : status.mode === 'mock' ? 'MOCK mode (testing only)' : 'not configured — add AI_API_KEY to .env'}`);
  console.log('');
});
