# LearnLocal desktop app

A native wrapper around the LearnLocal web app for teachers who want a
double-clickable program instead of a terminal. It targets Windows and macOS
and is built with Electron.

The wrapper never changes the web app. It launches the same FastAPI server
from `learnlocal/`, waits for it to answer, and shows it in a desktop
window pointed at `localhost:8000`.

## Running it without building anything

For trying the app or testing a change, skip the installer entirely:

```bash
# One-time setup: create learnlocal/.venv first
bash learnlocal/scripts/setup.sh

cd desktop
./scripts/dev.sh
```

This opens the Electron window against your local `.venv` — no bundling,
no packaging delay. To see the first-launch wizard again in dev mode,
delete the marker file:

- macOS: `~/Library/Application Support/LearnLocal/.setup-done`
- Windows: `%APPDATA%\LearnLocal\.setup-done`

## What happens on first launch

Brand-new installs open a three-step wizard before the classroom app
appears. It runs exactly once; later launches skip straight to a loading
screen while the server starts.

1. **Keys (optional).** Paste a Gemini key for richer cloud answers and/or a
   Beyond Presence key for the avatar, or flip on offline-only mode and skip
   both. Keys are written to the user-data folder, never into the installer.
2. **Ollama check.** The wizard pings `localhost:11434`. If Ollama is
   missing, a button opens the correct download page; "Check again"
   re-verifies after installing.
3. **Model download.** Pick LearnLocal Tutor (~1.5 GB, recommended for any
   machine) or LearnLocal Tutor Plus (~2.5 GB, needs more RAM). A progress
   bar follows `ollama pull` live. Skippable if a model is already present.

After the wizard, if no teacher account exists yet, the app opens the
`/setup` page to create one.

## Where data lives

The database, uploaded materials, and settings live in the OS user-data
folder so they survive app updates:

- macOS: `~/Library/Application Support/LearnLocal/`
- Windows: `%APPDATA%\LearnLocal\`

## What you need on the machine

| Need | Included? | How it gets there |
|---|---|---|
| Python + all packages | Yes | Copied into `python-runtime/` at build time |
| App source + built frontend | Yes | Copied into `learnlocal/` at build time |
| Ollama | No | Wizard points you to the download |
| AI model weights | No | Wizard downloads (~1.5 GB) |
| API keys | No | Wizard asks once |

Installers are unsigned, so the OS will warn once: on macOS right-click →
Open (Gatekeeper), on Windows "More info" → "Run anyway" (SmartScreen).

## Building the installers

Requirements: Node.js 18+, a completed `learnlocal/.venv`, and — for the
macOS build — a Mac (the DMG step uses the system Python to dodge a
Homebrew library clash). Windows builds run on Windows or in CI. Icon
conversion needs ImageMagick, but only if you change the artwork.

```bash
cd desktop
./scripts/build.sh --mac   # on a Mac → LearnLocal-1.0.0.dmg
./scripts/build.sh --win   # on Windows → LearnLocal Setup 1.0.0.exe
```

Finished installers appear in `desktop/dist-electron/`. What goes inside:
the `learnlocal/` tree (app code, built frontend, starter curriculum,
scripts), the `python-runtime/` venv snapshot, and the Electron shell.
Your `.env` is deliberately left out — each install creates its own on
first launch.

## Files in this folder

```
desktop/
  electron/
    main.js             Main process: owns the app lifecycle, spawns the
                        FastAPI server, shows setup/loading/main windows,
                        manages the tray icon
    preload.js          Narrow bridge exposed to the main window
    preload-setup.js    IPC bridge for the wizard (save keys, check Ollama,
                        stream the model download, launch the app)
    setup.html          First-launch wizard UI
  scripts/
    build.sh            Frontend build + Python bundling + electron-builder
    bundle_python.py    Snapshots .venv into python-runtime/
    dev.sh / dev.bat    Dev loop without bundling
  assets/               Window, installer, and tray icons
  package.json          Electron + electron-builder configuration
  python-runtime/       Generated at build time (not committed)
  dist-electron/        Finished installers (not committed)
```
