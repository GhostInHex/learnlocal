# Getting LearnLocal running

Two paths: the 10-minute classroom path (laptop + hotspot, fully offline),
or the developer path (localhost, optional cloud keys for the online lanes).
Both start from the same installer.

## The classroom path (recommended)

You need a teacher laptop (Python 3.11+, 8 GB RAM minimum),
[Ollama](https://ollama.com) with one pulled model, and a Wi-Fi hotspot the
laptop can share. No internet is required after setup.

```bash
git clone <your-repo-url>
cd learnlocal

# One-time: environment, dependencies, database, search index
chmod +x scripts/setup.sh scripts/start.sh scripts/stop.sh
./scripts/setup.sh

# Pull the on-device model (about 1.5 GB, runs in 8 GB RAM)
ollama pull gemma4:e2b          # stronger option for 12 GB+ machines:
                                # ollama pull gemma4:e4b

./scripts/start.sh               # stop with ./scripts/stop.sh
```

Share the hotspot, open the teacher dashboard, and have students scan the
QR code — typically `http://192.168.137.1:8000`, or
`http://learnlocal.local:8000`.

Confirm `.env` says `USE_LOCAL_OLLAMA=true` (the installer default). That
is the whole offline configuration — the model router sends tutor chat,
translation, and notes to the local model with no further changes.

## The developer path

Same clone and `./scripts/setup.sh`. Then, only if you want the online
lanes (cloud translation, hosted demo fallback):

1. Create a key at [Google AI Studio](https://aistudio.google.com/app/apikey) (free within quota).
2. Put it in `learnlocal/.env` as `GEMMA_API_KEY=AIzaSy...`.
3. Leave everything else alone and `./scripts/start.sh`.

Open `http://localhost:8000` for the app and `http://localhost:8000/docs`
for the interactive API. For localhost-only work set `HOST=127.0.0.1`,
which skips the captive-portal DNS and mDNS services. Note the web app
boots without Ollama, but tutor replies need it — student chat never
leaves the local model, by design.

## What the installer actually does

`scripts/setup.sh` is idempotent — safe to re-run after pulling updates:

- Checks for Python 3.11+ and creates `.venv/`
- Installs `requirements.txt` into it
- Copies `.env.example` to `.env` (never overwrites your existing `.env`)
- Creates the SQLite schema
- Warns if `data/curriculum/` is empty, then builds the FAISS index

## Environment variables you'll actually touch

Full list lives in `learnlocal/.env.example`. Day to day you only care about:

| When | Variables |
|---|---|
| Staying offline (default) | `USE_LOCAL_OLLAMA=true` |
| Talking to Ollama somewhere else | `OLLAMA_HOST` (default `http://localhost:11434`) |
| Picking models | `OLLAMA_MODEL_FAST` / `OLLAMA_MODEL_DEEP` / `OLLAMA_TUTOR_MODEL` (defaults `gemma4:e2b` / `gemma4:e4b` / `gemma4:e2b`) |
| Enabling cloud lanes | `GEMMA_API_KEY`, plus `GEMMA_26B_API_KEY` / `GEMMA_26B_MODEL` for live-class translation |
| Hosted demo fallback | `GROQ_API_KEY` / `GROQ_MODEL` |
| Classroom sync groups | `CONTENT_PACK_SECRET` — identical value on every server in the group, or packs import as unverified |
| Binding | `HOST` / `PORT` (`0.0.0.0:8000` serves the hotspot; `127.0.0.1` is localhost-only dev) |

Daily practice, offline sync, fluency studio, the confusion meter, and the
multi-grade planner all run on defaults — nothing extra to configure.

## Adding your own lessons

Drop one plain `.txt` file per topic into `data/curriculum/` — a few
hundred words of clear, simple English per file works best. Re-run
`./scripts/setup.sh` to rebuild the search index, or rebuild just the
index without the full setup:

```bash
source .venv/bin/activate
python data/scripts/build_index.py
```

Materials uploaded through the teacher dashboard are indexed on the spot,
no restart and no rebuild needed.

## If something goes wrong

**"Python 3.11+ required."** Your system Python is older — install 3.11+
from [python.org](https://www.python.org/downloads/) and re-run setup.

**"FAISS index not found" in the logs.** Setup ran before any curriculum
files existed. Add `.txt` files to `data/curriculum/` and run the
`build_index.py` command above.

**"400 Bad Request" from the Gemma API.** The key in `.env` is missing or
has stray whitespace. Online lanes need a valid `GEMMA_API_KEY`; offline
mode never touches it.

**"Port 8000 already in use."** Stop the other process, or set `PORT=8001`
in `.env` and restart.

**Quiz answers come back wrapped in markdown fences.** The quiz parser
strips those automatically. If bad JSON still slips through, check which
model answered in `.env` — the small local model occasionally needs the
retry the parser already performs.
