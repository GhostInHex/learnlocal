# LearnLocal contributor guide

**Stack:** Python 3.11 · FastAPI · React 18 · SQLite · Ollama · FAISS · Electron

## How to use this guide

Pick your task from the table, read only that row's pointers, then go read
the code. This guide explains *why things are where they are* — it is not a
spec, and it will drift if you don't update it when you move code.

| I want to... | Look at |
|---|---|
| Add something students see | `app/api/routes/chat.py`, then `frontend/src/screens/StudentSession.jsx` |
| Add a teacher dashboard panel | `app/api/routes/teacher.py` + `TeacherDashboard.jsx` + `TeacherCopilot.jsx` for the pattern |
| Change model selection | `MODEL_PROFILES` in `app/services/model_client.py` |
| Change mastery math | `update_mastery()` in `app/services/db.py` |
| Add a TTS language | `VOICE_MAP` in `app/services/tts_client.py` |
| Add a DB column | `_SCHEMA_SQL` in `app/services/db.py`, migrate with `ALTER TABLE` |
| Change the tutor's behavior | `build_system_prompt()` in `app/core/prompts.py` |
| Add an agent tool | `TOOL_SCHEMAS` + implementation in `app/tools/agent_tools.py` |
| Understand offline/online switching | `load_user_network_settings()` + `check_connectivity()` in `model_client.py` |
| Find why a response is slow | `GET /api/health` → `scheduler.lanes`, see which lane is saturated |
| Change the desktop wizard | `desktop/electron/setup.html` + IPC handlers in `desktop/electron/ipc.js` (server in `server-process.js`, windows in `window-manager.js`, shared paths in `state.js`) |
| Change env file resolution | `_env_file` at the top of `app/core/config.py` |
| Reset a password / wipe the DB | `learnlocal/scripts/reset-admin.sh` |
| Change API keys without restarting | `POST /api/settings/api-keys` or wizard step 1 |
| Add HTTP observability | `http_metrics` middleware/service + `api/routes/metrics.py` + `ObservabilityPanel.jsx` |

## What the system looks like when it runs

One teacher laptop does everything. Students join over a Wi-Fi hotspot with
plain phone/tablet browsers — no accounts, no installs, no internet.

```
                        TEACHER LAPTOP
  +----------------------------------------------------------+
  |  Electron window (optional)                              |
  |    └─> spawns the same server below as a child process  |
  |                                                          |
  |  FastAPI server  (one Uvicorn process)                   |
  |    :8000 HTTP app + API   :8443 HTTPS (microphone needs  |
  |     it, self-signed cert generated on first boot)        |
  |    ├── React SPA served as static files (built once with |
  |    │   `npm run build`, no separate frontend server)     |
  |    ├── 19 routers (one file per area, HTTP layer only)   |
  |    ├── SQLite file, WAL mode, 11 tables                  |
  |    ├── FAISS curriculum index (MiniLM-L12-v2)            |
  |    ├── Whisper speech-to-text, Piper + MMS-TTS voices    |
  |    ├── Captive-portal DNS (:53, needs root/admin)        |
  |    └── mDNS advert `learnlocal.local` (zeroconf)         |
  |                                                          |
  |  Ollama :11434  (Gemma 4 E2B default, E4B for hard tasks) |
  +--------------------------+-------------------------------+
                             |  Wi-Fi hotspot
              +--------------+---------------+
              |              |               |
         student phone  student tablet  student laptop (PWA)
              |              |               |
              +--> HTTP :8000  +--> HTTPS :8443 (mic only)

  Cloud (only when the teacher enables it, never required):
  Gemini API (admin jobs) · Gemma 4 26B (translation/notes) ·
  Beyond Presence (avatar) · Groq (hosted demo text fallback)
```

Offline-first is the constraint behind every decision: at runtime the
classroom loop (chat, quizzes, TTS, search) must work with zero external
dependencies. Cloud models only ever handle teacher-initiated batch work.

## Backend tour

```
learnlocal/app/
  main.py            Entry point: lifespan startup, middleware, router
                     mounts, SPA catch-all for unknown paths.
  api/
    sse.py           One helper: encode a dict as one SSE `data:` line.
                     All streaming routes use it — never hand-roll SSE.
    routes/          HTTP layer only. No SQL, no model calls except
                     through services. One file per area:
      chat.py          Tutor chat + SSE tool-dispatch loop (start here).
      students.py      Student CRUD, progress, report-card PDF/SMS.
      teacher.py       Roster, heatmap, alerts, reteach plan, practice focus.
      teacher_quiz.py  Two routers in one file: builder + student list.
      live_class.py    Real-time transcription → translation pipeline.
      live_quiz.py     Whole-class quiz game engine.
      translate.py     Document translation + study notes.
      feature1.py      Material explain/ask/translate + the TTS router.
      practice.py      Daily practice bundles (+ pinned focus topic).
      quiz.py          Quiz submit/score endpoint.
      sessions.py      Chat session lifecycle.
      auth.py          Teacher JWT login, student PIN login, setup flow.
      materials.py     Uploads + FAISS reindex trigger.
      persona.py       Beyond Presence avatar chat.
      dashboard.py     Aggregated teacher analytics.
      network.py       Hotspot IP, QR code, captive-portal status.
      settings.py      Network-mode toggle + live API-key updates.
      sync.py          Content-pack export/import for offline sharing.
  core/
    config.py        Every setting, from `.env` (or `$ENV_FILE` in desktop
                     mode, which points at the OS user-data dir).
    prompts.py       The hidden tutor system prompt, built per student
                     with mastery data injected. Sanitizes the display
                     name — never interpolate raw user input into prompts.
    report_card.py   Pure parent-report summary + SMS builders (no I/O).
    reteach.py       Pure reteach-card builders (no I/O, no LLM).
    languages.py     Language codes + display names (ISO 639-1).
    grades.py        Grade-level normalisation helpers.
    text_formatting.py  Output cleanup + `sanitize_display_name()`.
  models/
    schemas.py       All Pydantic models. Read before touching a route.
  services/          Business logic. Calls go routes → services → db,
                     never backwards (a service importing a route is a bug
                     that breaks startup with a circular import).
    db.py              The ONLY file that touches SQLite. One place for
                       the WAL pragma and foreign-key enforcement.
    model_client.py    The routing brain: offline / auto / online across
                       Ollama, Gemini, 26B, Groq. See "Routing" below.
    model_scheduler.py Six named lanes (semaphore each), so a quiz build
                       can never starve a live translation.
    context_prep.py    Trims chat history to the context budget.
    faiss_store.py     Curriculum similarity search.
    whisper_client.py  whisper.cpp binary first, transformers fallback.
    tts_client.py      Piper voices + MMS-TTS; uses a thread pool, not
                       asyncio subprocesses (Windows ProactorEventLoop
                       can't do those from async code — don't "fix" this
                       without testing on Windows).
    student_transfer.py  Encrypted ZIP export/import (pyzipper AES-256).
    generated_cache.py Output cache for quiz/report/translation results.
    job_manager.py     In-memory background jobs.
    telemetry.py       AI latency tracing.
    client_tracker.py  Which student devices are on the hotspot.
    network.py         Hotspot IP detection via interface scan.
    dns_server.py      Captive-portal DNS (UDP :53).
    mdns_server.py     mDNS advertisement via zeroconf.
  tools/
    agent_tools.py   The tutor's four tools + TOOL_SCHEMAS. The model
                     only gets them when `_should_plan_tools()` matches
                     a keyword — no planning call on ordinary turns
                     (saves ~12 s per message).
```

## A tutor turn, end to end

1. Browser posts to `/api/chat` with student + session + message.
2. Route loads student, mastery, and history via `db.py`.
3. Route builds the hidden system prompt (`prompts.py`, mastery injected).
4. If the message contains a tool keyword, one bounded `complete_with_tools`
   call runs first (12 s cap); tool events stream as `tool_start/tool_done`
   and the follow-up answer streams after. Otherwise the route streams the
   answer directly.
5. Tokens go out as SSE `{type: token}` events through the shared `sse()`
   helper (always `ensure_ascii=False` — escaping non-Latin scripts would
   bloat payloads 3–6× on thin hotspot bandwidth).
6. Route persists both messages and bumps the session counter.

Error rule for streams: once headers are sent there are no status codes,
so failures arrive as `{type: "error"}` events the `useSSE` hook handles.
Never let an exception escape an `event_stream()` generator — the stream
just dies silently.

## Routing: who answers what

```
  request (carries a profile)
        │
        ▼
  network mode? ── offline ──► local Ollama, always
        │
        ├── online ──► cloud API, always
        │
        └── auto ──► reachable? ──No──► local Ollama
                              └─Yes──► profile allows cloud?
                                          ├─ No  ──► local Ollama
                                          └─ Yes ──► TUTOR      ──► local (always)
                                                      TRANSLATION ──► Gemma 4 26B
                                                      ADMIN       ──► Gemini API
```

Hard rule, enforced in code not config: the `tutor_fast` profile has
`use_cloud_when_auto = False`. Student chat stays on the laptop in every
mode; only translation, notes, and admin jobs may leave it.

Lane mapping (concurrency · timeout): `tutor_fast → student_chat (1·240s)`,
`translation_fast → live_translation (1·180s)`, `notes_balanced →
background (1·600s)`, `admin_balanced → admin (1·300s)`,
`deep_optional → background`. Live-class transcription and translation
get their own lanes (`1·60s`, `3·120s`).

## Startup order

`uvicorn app.main:app` → `lifespan()` loads network settings → ensures
Noto fonts (10 script TTFs, skipped if present) → mints the self-signed
cert for all LAN IPs → `db.init_db()` → captive portal (needs root/admin,
skipped quietly without) → mDNS → background warmups (tutor/translation/
embeddings, so first requests don't pay load time) → stale-session purge
→ hourly cleanup loop → ready. Warmup is async: the server answers
immediately, early students just see a slower first reply.

## Data model in one paragraph

One SQLite file, 11 tables: `students` → `sessions` → `messages`;
`students` → `topic_mastery` (the adaptive engine: every quiz result
flows through `update_mastery()`, mapping running averages to
beginner→developing→proficient→advanced→mastered, and the next chat turn
injects it into the prompt) and `quiz_results`; `teachers` →
`teacher_sessions` (JWTs); `teacher_quizzes` → `quiz_results`;
`materials`, `class_notes` (both FAISS-indexed); `live_games`.

## Voice, briefly

Two independent local subsystems. Speech-to-text: browser MediaRecorder
(16 kHz) → `whisper_client` → whisper.cpp binary if present, else a tiny
transformers fallback. Text-to-speech: `tts_client` looks up the language
in `VOICE_MAP` → Piper voices for 14 languages via a thread pool,
MMS-TTS (lazy-cached) for Tamil/Somali/Amharic/Bengali/Urdu, with uroman
transliteration for Amharic/Urdu.

## Frontend map

```
main.jsx → QueryClientProvider → AuthProvider (sole owner of teacherToken
+ studentId in localStorage — never read localStorage anywhere else) →
BrowserRouter → CanonicalOriginRedirect → NetworkHeartbeat (10 s pings,
students only) → NetworkGate (health poll, OfflineScreen after 2 misses)
→ Routes:
  public:  / (Home) · /setup · /join + /live-quiz/join|play/:id
  teacher (JWT guard): /teacher (dashboard: heatmap, co-pilot panel,
    materials, quiz builder, live-class panel, diagnostics) ·
    /teacher/student/:id · /teacher/live-quiz/:id
  student (id guard): StudentLayout sidebar → home · /session (chat) ·
    /live-translator · /translate-learn · LMS pages
```

Conventions: all HTTP lives in `api/client.js` (screens/hooks/features
import from there, never raw `fetch`); components take props and never
fetch; the seven heaviest screens are thin shells over `features/`
presentational panels; `useSSE`/`useLiveQuizSocket` own the streams;
`ChatMessage` renders Markdown + LaTeX + code.

## Things that bite

- **SSE + multilinguality:** keep `ensure_ascii=False` everywhere on the
  wire path. Centralised in `app/api/sse.py` for a reason.
- **Runtime knobs need no restart:** network mode and API keys update live
  (`POST /api/settings/...`, persisted to `data/user_settings.json` and
  the active `.env`). In desktop mode the active env file lives in the OS
  user-data dir via `ENV_FILE`.
- **Service worker + query params:** the PWA precache only matches exact URLs
  (workbox ignores just `utm_*`/`fbclid`). Any navigation with its own query
  string (e.g. the landing iframe's `/landing.html?theme=`) misses the precache
  and falls back to `index.html` — keep such paths in
  `navigateFallbackDenylist` in `frontend/vite.config.js`, or repeat visitors
  get a blank page while first-time visitors work fine.
- **Mic needs HTTPS:** `MediaRecorder` requires a secure context, hence
  the self-signed cert on `:8443` and the one-time browser warning.
- **Port 53 needs privilege:** without root/admin the captive portal is
  skipped and students use the dashboard QR/URL instead. Nothing breaks.
- **Prompt hygiene:** student-controlled strings (names first) are
  sanitized in `core/text_formatting.py` and quoted as data in prompts.
  Apply the same treatment to any new user input that reaches the model.
- **Tests to keep green:** `pytest learnlocal/tests/` (route + pure-unit),
  `vite build`, and the branding regression tests that fail on
  OptiLearn-ism leaks in UI strings.
