/**
 * electron/server-process.js — FastAPI child-process + Ollama helpers.
 *
 * Owns the server child process handle and everything that talks to local
 * services (Ollama probe/starter, server boot, readiness polling). IPC and
 * window code call into these; nothing here touches BrowserWindow.
 */

const { spawn } = require('child_process')
const { dialog } = require('electron')
const path = require('path')
const fs = require('fs')
const http = require('http')
const {
  LEARNLOCAL_DIR,
  USER_DATA,
  ENV_FILE,
  LOG_PATH,
  SERVER_PORT,
  flags,
  getPythonExe,
  log,
} = require('./state')

let serverProcess = null

// ── Ollama helpers ────────────────────────────────────────────────────────────
function checkOllamaRunning() {
  return new Promise((resolve) => {
    http.get('http://localhost:11434/api/version', (res) => {
      resolve(res.statusCode === 200)
    }).on('error', () => resolve(false))
    setTimeout(() => resolve(false), 3000)
  })
}

function startOllamaIfNeeded() {
  return new Promise((resolve) => {
    checkOllamaRunning().then((running) => {
      if (running) { resolve(true); return }
      // Try to start it (it auto-starts on both Mac and Windows if installed)
      const ollamaCmd = process.platform === 'win32' ? 'ollama' : 'ollama'
      const proc = spawn(ollamaCmd, ['serve'], {
        detached: true, stdio: 'ignore',
        windowsHide: true,
      })
      proc.unref()
      // Wait up to 5s for it to come up
      let tries = 0
      const check = setInterval(async () => {
        tries++
        const ok = await checkOllamaRunning()
        if (ok || tries >= 10) {
          clearInterval(check)
          resolve(ok)
        }
      }, 500)
    })
  })
}

// ── Server management ─────────────────────────────────────────────────────────
function startServer() {
  const python = getPythonExe()
  const env = {
    ...process.env,
    PYTHONUNBUFFERED: '1',
    PORT: String(SERVER_PORT),
    HOST: '0.0.0.0',
    FRONTEND_DIST: path.join(LEARNLOCAL_DIR, 'frontend', 'dist'),
  }

  env.DB_PATH = path.join(USER_DATA, 'learnlocal.db')
  env.FAISS_INDEX_PATH = path.join(USER_DATA, 'curriculum.index')
  env.FAISS_META_PATH = path.join(USER_DATA, 'curriculum_meta.json')
  env.CURRICULUM_DIR = path.join(LEARNLOCAL_DIR, 'data', 'curriculum')
  env.MATERIALS_DIR = path.join(USER_DATA, 'materials')
  env.SSL_CERT_PATH = path.join(USER_DATA, 'ssl', 'cert.pem')
  env.SSL_KEY_PATH = path.join(USER_DATA, 'ssl', 'key.pem')

  // On Windows the piper/whisper binaries have .exe extensions.
  const binExt = process.platform === 'win32' ? '.exe' : ''
  env.PIPER_BINARY = path.join(LEARNLOCAL_DIR, 'bin', `piper${binExt}`)
  env.WHISPER_BINARY = path.join(LEARNLOCAL_DIR, 'bin', `whisper${binExt}`)

  // Copy .env from learnlocal source only if we have no user .env yet
  const envSrc = path.join(LEARNLOCAL_DIR, '.env')
  if (fs.existsSync(envSrc) && !fs.existsSync(ENV_FILE)) {
    try { fs.copyFileSync(envSrc, ENV_FILE) } catch (_) {}
  }
  if (fs.existsSync(ENV_FILE)) env.ENV_FILE = ENV_FILE

  log(`Starting server: python=${python} cwd=${LEARNLOCAL_DIR}`)

  serverProcess = spawn(
    python,
    ['-m', 'uvicorn', 'app.main:app',
     '--host', '0.0.0.0',
     '--port', String(SERVER_PORT),
     '--no-access-log'],
    { cwd: LEARNLOCAL_DIR, env, windowsHide: true }
  )

  serverProcess.stdout.on('data', (d) => log(`[server] ${d.toString().trim()}`))
  serverProcess.stderr.on('data', (d) => log(`[server] ${d.toString().trim()}`))
  serverProcess.on('exit', (code) => {
    log(`Server exited with code ${code}`)
    if (!flags.quitting) {
      dialog.showErrorBox(
        'LearnLocal Server Stopped',
        `The background server exited unexpectedly (code ${code}).\n\nCheck logs at:\n${LOG_PATH}`
      )
    }
  })
}

function stopServer() {
  if (!serverProcess) return
  flags.quitting = true
  log('Stopping server...')
  try {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(serverProcess.pid), '/f', '/t'])
    } else {
      serverProcess.kill('SIGTERM')
    }
  } catch (_) {}
  serverProcess = null
}

// ── Wait for server ───────────────────────────────────────────────────────────
function waitForServer(url, maxWaitMs = 60000, intervalMs = 500) {
  return new Promise((resolve, reject) => {
    const start = Date.now()
    function check() {
      http.get(url, (res) => {
        if (res.statusCode < 500) { resolve(); return }
        retry()
      }).on('error', retry)
    }
    function retry() {
      if (Date.now() - start > maxWaitMs) {
        reject(new Error(`Server did not start within ${maxWaitMs / 1000}s`))
        return
      }
      setTimeout(check, intervalMs)
    }
    check()
  })
}

module.exports = {
  checkOllamaRunning,
  startOllamaIfNeeded,
  startServer,
  stopServer,
  waitForServer,
}
