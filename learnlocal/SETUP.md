# LearnLocal Setup Guide

LearnLocal is an offline-first learning system for classrooms with little or no internet. It runs on the teacher's laptop and serves every student device in the room over a local Wi-Fi hotspot. A student can photograph a textbook page and get the concept explained in their own language, at their own level, followed by a short quiz that checks understanding.

---

## Prerequisites

| Tool | Version |
|---|---|
| Python | 3.11 or higher |
| Node.js | 18 or higher (Phase 2, frontend only) |
| git | Any recent version |

---

## Getting a Gemma API Key

During development, LearnLocal can call Google's Gemma models through the Gemini API. In the classroom it normally runs fully offline against a local model instead (see "Switching to Local Ollama" below); the API key is only needed for the online path.

1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey).
2. Sign in with a Google account.
3. Click **Create API key** and copy the key value.
4. You will paste this into your `.env` file in step 4 below. The key is free to use within quota limits.

---

## Installation

```bash
# 1. Clone the repository
git clone <your-repo-url>
cd learnlocal

# 2. Run the one-shot installer
chmod +x scripts/setup.sh scripts/start.sh scripts/stop.sh
./scripts/setup.sh
```

The setup script will:
- Verify Python 3.11+
- Create a `.venv` virtual environment
- Install all pinned dependencies from `requirements.txt`
- Copy `.env.example` → `.env`
- Initialise the SQLite database schema
- Check for curriculum files
- Build the FAISS vector index

---

## Configuration

```bash
# 3. Edit .env and add your API key
nano .env      # or open with any text editor
```

Set:
```
GEMMA_API_KEY=AIzaSy...your_key_here...
```

All other defaults work out of the box for local development.

Key environment variables (see `.env.example` for the full list):

| Variable | Purpose |
|---|---|
| `USE_LOCAL_OLLAMA` | `true` = fully offline classroom runtime (recommended) |
| `OLLAMA_HOST` | Ollama server URL (default `http://localhost:11434`) |
| `OLLAMA_MODEL_FAST` / `OLLAMA_MODEL_DEEP` | Fast vs deep local models (default `gemma4:e2b` / `gemma4:e4b`) |
| `GEMMA_26B_API_KEY` / `GEMMA_26B_MODEL` | Cloud model for live-class translation when internet is fast (blank = disabled) |
| `GROQ_API_KEY` / `GROQ_MODEL` | Online text fallback for the hosted demo |
| `CONTENT_PACK_SECRET` | Shared secret every classroom server in a sync group must set to the same value — packs signed without it are treated as unverified |
| `HOST` / `PORT` | Server bind (classroom hotspot serving uses `0.0.0.0:8000`; `127.0.0.1` for localhost-only dev) |

Hackathon features (daily practice, offline sync, fluency studio, confusion meter, multi-grade planner) work with the defaults — no extra setup.

---

## Starting the Server

```bash
./scripts/start.sh
```

The API will be available at: **http://localhost:8000**

Interactive API docs: **http://localhost:8000/docs**

For localhost-only development, set `HOST=127.0.0.1`. This skips classroom captive-DNS and mDNS services. The web app can start without Ollama, but student tutor responses still require Ollama because student chat is local-only.

---

## Stopping the Server

```bash
./scripts/stop.sh
```

---

## Adding Curriculum Content

Place plain `.txt` files in `data/curriculum/`. Each file should cover one topic and be 300–800 words of clear, simple English. The FAISS index will be rebuilt the next time you run `setup.sh`.

To rebuild the index manually without re-running full setup:
```bash
source .venv/bin/activate
python data/scripts/build_index.py
```

---

## Switching to Local Ollama (Offline Mode)

When you are ready to go fully offline (Phase 3):

1. Install [Ollama](https://ollama.com) on the teacher's laptop.
2. Pull the Gemma models: `ollama pull gemma4:e2b` (and optionally `ollama pull gemma4:e4b`)
3. In `.env`, confirm these values:
   ```
   USE_LOCAL_OLLAMA=true
   OLLAMA_MODEL_FAST=gemma4:e2b
   OLLAMA_TUTOR_MODEL=gemma4:e2b
   ```
4. Restart the server: `./scripts/stop.sh && ./scripts/start.sh`

No other changes are needed — the model client routes automatically.

Students connect at `http://learnlocal.local:8000` (or the hotspot IP shown
in the teacher dashboard). Bookmarks saved under the old `learnlocal.local`
name still work: they resolve to this server and redirect automatically.

---

## Troubleshooting

### 1. "Python 3.11+ required"
**Cause:** Your system Python is older.
**Fix:** Download Python 3.11 or higher from [python.org](https://www.python.org/downloads/), then re-run `./setup.sh`.

### 2. "FAISS index not found" warning in logs
**Cause:** The index has not been built yet (no curriculum files when `./setup.sh` ran).
**Fix:** Add `.txt` files to `data/curriculum/`, then run `python data/build_index.py`.

### 3. "400 Bad Request" from Gemma API
**Cause:** Invalid or missing API key.
**Fix:** Check `GEMMA_API_KEY` in `.env`. Make sure there are no leading/trailing spaces.

### 4. "Port 8000 already in use"
**Cause:** Another process is using port 8000.
**Fix:** Either stop the other process, or change `PORT=8001` in `.env` and restart.

### 5. Quiz returns invalid JSON
**Cause:** Gemma occasionally wraps JSON in markdown code fences despite instructions.
**Fix:** This is handled automatically by `tools.py`. If it persists, check your model version in `.env` (`GEMMA_MODEL`).
