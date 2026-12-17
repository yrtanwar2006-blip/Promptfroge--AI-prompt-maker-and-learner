# PromptForge — AI Prompt Maker and Learner Studio

An interactive full-stack platform to **learn, build, check, and master AI prompts** — built as a B.Tech 3rd Year Major Project.

## Features

| Module | What it does |
|---|---|
| **Personal Dashboard** | Lessons completed, quizzes passed, practice attempts, average score, skill radar, quiz performance chart, daily streak, activity feed, XP system |
| **Learn** | 8 structured lessons: Foundations, Role/Persona Prompting, Zero/Few-Shot, Chain-of-Thought, Prompt Anatomy, Output Formatting, Iteration & Debugging, Pitfalls & Advanced Tactics |
| **Prompt Lab — Maker** | Guided prompt builder (Role, Context, Task, Format, Constraints, Example) that forges a professional prompt |
| **Prompt Lab — Checker** | Two engines: a **local heuristic analyzer** (instant, offline, 5 dimensions) and an **AI Review** powered by a real LLM (scores, verdict, strengths, fixes, rewritten prompt) |
| **Practice Ground** | 6 real-world scenarios (easy → hard) with model answers and instant scoring |
| **Assessment Center** | 6 graded quizzes (5 questions each, pass mark 60%) with explanations, best-score tracking, retakes |
| **Accounts & Cloud Sync** | Register/sign in; progress saved to a SQLite database via the REST API; session persists across reloads |
| **Experience** | Custom white-dot + trailing-ring cursor, floating hover, wobble-on-click, animated aurora background with interactive particle field |

The app works **fully offline** (file mode or static server) — accounts and AI simply light up when the backend is running.

## Tech Stack

- **Frontend** — HTML5, CSS3, vanilla JavaScript, Canvas API, GSAP (CDN)
- **Backend** — Node.js + Express REST API
- **Database** — SQLite (via Node's built-in `node:sqlite`, no install needed)
- **AI** — any OpenAI-compatible LLM endpoint (Google Gemini free tier by default; OpenAI also supported)
- **Security** — scrypt password hashing, bearer session tokens, daily AI usage limits, untrusted-input delimiting

## How to Run

### 1. One-click (Windows)
Double-click **`start.bat`** — it installs dependencies on first run, starts the server, and opens `http://localhost:3000`.

### 2. Manual
```bash
npm install
npm start          # → http://localhost:3000
```

### 3. Frontend only (offline mode, no AI/cloud)
Open `index.html` directly, or in VS Code use **Live Server**. All learning features work; the account chip shows "Offline mode".

### 4. Enable real AI reviews
1. Copy `.env.example` → `.env`
2. Get a **free Gemini API key** at https://aistudio.google.com/apikey
3. Paste it into `.env`:
   ```
   AI_API_KEY=your_key_here
   ```
4. Restart the server — the sidebar account panel will show "AI review ready".

> **Prefer OpenAI?** Set `AI_BASE_URL=https://api.openai.com/v1` and `AI_MODEL=gpt-4o-mini` in `.env`.
> The key lives only on the server — it is never exposed to the browser.
>
> **Model retired?** Google periodically retires model names. If AI reviews fail, set `AI_MODEL` to a current model (for example `gemini-3.5-flash-lite`) and restart the server.

## Using the AI Review

1. Start the server (`start.bat`)
2. Sign in (sidebar → "Sign in to sync")
3. Prompt Lab → Prompt Checker → paste a prompt → **✦ AI Review**
4. You get: AI score + grade, verdict, per-dimension scores, strengths, fixes, an AI-rewritten prompt, and a comparison against the local heuristic score

**Free tier:** 40 AI reviews per user per day (configurable via `AI_DAILY_LIMIT` in `.env`).

## API Overview

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Server status + AI mode |
| POST | `/api/auth/register` | Create account → session token |
| POST | `/api/auth/login` | Sign in → session token |
| POST | `/api/auth/logout` | Invalidate session |
| GET | `/api/me` | Account info + AI usage today |
| GET/PUT | `/api/progress` | Load / save cloud progress (JSON) |
| POST | `/api/ai/evaluate` | AI prompt evaluation (auth + rate limited) |

All AI and progress endpoints require `Authorization: Bearer <token>`.

## Project Structure

```
PromptForge/
├── index.html              # App shell (SPA layout)
├── css/styles.css          # Visual system (aurora theme, cursor, motion)
├── js/
│   ├── data.js             # Lessons, quizzes, practice scenarios
│   ├── analyzer.js         # Local heuristic analysis engine
│   ├── api.js              # API client (auth, sync, AI review)
│   ├── cursor.js           # Custom cursor, float/wobble, particles
│   └── app.js              # State, router, dashboard, modules, AI report
├── server/
│   ├── server.js           # Express REST API + static hosting
│   ├── db.js               # SQLite schema & connection
│   ├── ai.js               # LLM integration (OpenAI-compatible)
│   └── data/               # SQLite database (auto-created, gitignored)
├── tools/build-appendix.js # Generates docs/ code appendix (HTML + PDF)
├── docs/                   # Code appendix documents
├── start.bat               # One-click Windows launcher
├── .env.example            # Configuration template (AI key goes here)
└── package.json
```

## Security Notes (useful in viva)

- Passwords hashed with **scrypt** + per-user salt; verified with `timingSafeEqual`
- Opaque 256-bit session tokens stored server-side in SQLite
- AI keys stay in `.env` on the server; static hosting blocks `/server`, `/node_modules`, `/.env`
- Client prompts are sent to the LLM as delimited **data**, with instructions never to follow embedded commands (prompt-injection defense)
- AI responses are validated, clamped, and HTML-escaped before rendering (XSS defense)
- Daily per-user AI limits prevent key abuse

## Report Outline (for submission)

1. **Abstract** — Vague prompts produce poor AI outputs. PromptForge teaches structured prompt engineering and provides dual-layer prompt evaluation (offline heuristics + LLM-based review).
2. **Objectives** — Teach prompt engineering progressively; provide measurable assessment; give actionable, explainable quality feedback; support accounts and progress tracking.
3. **Modules** — Dashboard, Learn, Prompt Lab (Maker + Checker + AI Review), Practice, Assessment, Auth & Cloud Sync, AI Evaluation Service.
4. **Methodology** — SPA frontend + REST API + SQLite. Local analyzer scores five prompt dimensions via transparent rules; the AI module queries an OpenAI-compatible LLM with a strict JSON schema, validates/clamps the response, and enforces per-user daily quotas. Progress syncs last-write-wins by timestamp.
5. **Results** — Skill radar, quiz averages, practice scores; local vs AI score comparison.
6. **Future Scope** — Streaming AI chat coach, team classrooms with instructor dashboards, prompt template marketplace, deployment with HTTPS and OAuth.

## Regenerating the Code Appendix

After any code change:
```bash
npm run appendix
```
Produces `docs/PromptForge-Code-Appendix.html` and a `.pdf` (via headless Chrome if installed).
