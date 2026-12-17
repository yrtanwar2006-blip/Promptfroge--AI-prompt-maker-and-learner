/* ============================================================
   PromptForge — API client
   Bridges the frontend to the Express backend (auth, cloud
   sync, AI evaluation). The app stays fully usable offline:
   every call degrades gracefully when the server is absent.
   ============================================================ */

const API = {
  base: '',
  token: localStorage.getItem('pf_token') || '',
  user: JSON.parse(localStorage.getItem('pf_user') || 'null'),
  online: false,
  ai: { mode: 'off', model: '' },

  async init() {
    const candidates = [];
    if (location.protocol === 'http:' || location.protocol === 'https:') candidates.push('');
    candidates.push('http://localhost:3000');

    for (const base of candidates) {
      try {
        const r = await fetchWithTimeout(base + '/api/health', {}, 2500);
        if (!r.ok) continue;
        const health = await r.json();
        if (health.ok) {
          this.base = base;
          this.online = true;
          this.ai = health.ai || { mode: 'off', model: '' };
          break;
        }
      } catch { /* try next candidate */ }
    }

    if (this.online && this.token) {
      const me = await this.me();
      if (!me) this.clearSession();
    }
    return this.online;
  },

  headers() {
    const h = { 'Content-Type': 'application/json' };
    if (this.token) h.Authorization = 'Bearer ' + this.token;
    return h;
  },

  async call(path, options = {}) {
    if (!this.online) throw new Error('Server is not running. Start it with start.bat.');
    const res = await fetchWithTimeout(this.base + path, {
      ...options,
      headers: this.headers()
    }, options.timeout || 60000);
    let data = {};
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.code = data.code;
      throw err;
    }
    return data;
  },

  saveSession(token, user) {
    this.token = token;
    this.user = user;
    localStorage.setItem('pf_token', token);
    localStorage.setItem('pf_user', JSON.stringify(user));
  },

  clearSession() {
    this.token = '';
    this.user = null;
    localStorage.removeItem('pf_token');
    localStorage.removeItem('pf_user');
  },

  async register(name, email, password) {
    const data = await this.call('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password })
    });
    this.saveSession(data.token, data.user);
    return data.user;
  },

  async login(email, password) {
    const data = await this.call('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    this.saveSession(data.token, data.user);
    return data.user;
  },

  async logout() {
    try { await this.call('/api/auth/logout', { method: 'POST' }); } catch { /* offline logout is fine */ }
    this.clearSession();
  },

  async me() {
    try {
      const data = await this.call('/api/me');
      this.user = data.user;
      localStorage.setItem('pf_user', JSON.stringify(data.user));
      this.aiUsage = data.ai;
      return data;
    } catch (e) {
      if (e.status === 401) return null;
      return null;
    }
  },

  async getProgress() {
    return this.call('/api/progress');
  },

  async putProgress(data) {
    return this.call('/api/progress', {
      method: 'PUT',
      body: JSON.stringify({ data, updatedAt: data.updatedAt || Date.now() })
    });
  },

  async aiEvaluate(prompt) {
    return this.call('/api/ai/evaluate', {
      method: 'POST',
      body: JSON.stringify({ prompt }),
      timeout: 90000
    });
  }
};

function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}
