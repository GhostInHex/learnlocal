/**
 * electron/state.js — shared Electron-main state.
 *
 * Paths, the Python executable picker, .env helpers, logging, and the small
 * mutable flags every other main-process module needs. Imported by ipc.js,
 * server-process.js, and window-manager.js; main.js stays a thin lifecycle
 * wrapper. No windows are created and no servers are started here.
 */

const { app } = require('electron')
const path = require('path')
const fs = require('fs')

// ── Paths ─────────────────────────────────────────────────────────────────────
const IS_DEV = !app.isPackaged
const RES = IS_DEV
  ? path.join(__dirname, '..')          // desktop/ root when running dev
  : process.resourcesPath               // extraResources root in packaged app

const LEARNLOCAL_DIR = IS_DEV
  ? path.join(__dirname, '../../learnlocal')
  : path.join(RES, 'learnlocal')

const PYTHON_RUNTIME_DIR = IS_DEV
  ? null
  : path.join(RES, 'python-runtime')

const USER_DATA = app.getPath('userData')
const ENV_FILE = path.join(USER_DATA, '.env')
const SETUP_DONE_FILE = path.join(USER_DATA, '.setup-done')
const LOG_PATH = path.join(USER_DATA, 'learnlocal-server.log')
const SERVER_PORT = 8000

// ── Shared mutable flags ──────────────────────────────────────────────────────
const flags = {
  quitting: false,
  serverReady: false,
}

// ── Pick Python executable ────────────────────────────────────────────────────
function getPythonExe() {
  if (!IS_DEV && PYTHON_RUNTIME_DIR) {
    const winExe = path.join(PYTHON_RUNTIME_DIR, 'python.exe')
    const macExe = path.join(PYTHON_RUNTIME_DIR, 'bin', 'python3')
    if (process.platform === 'win32' && fs.existsSync(winExe)) return winExe
    if (process.platform !== 'win32' && fs.existsSync(macExe)) return macExe
  }
  const venvWin = path.join(LEARNLOCAL_DIR, '.venv', 'Scripts', 'python.exe')
  const venvMac = path.join(LEARNLOCAL_DIR, '.venv', 'bin', 'python3')
  if (process.platform === 'win32' && fs.existsSync(venvWin)) return venvWin
  if (process.platform !== 'win32' && fs.existsSync(venvMac)) return venvMac
  return process.platform === 'win32' ? 'python' : 'python3'
}

// ── Logging ───────────────────────────────────────────────────────────────────
let logStream = null

function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}\n`
  process.stdout.write(line)
  if (!logStream) {
    try { logStream = fs.createWriteStream(LOG_PATH, { flags: 'a' }) } catch (_) {}
  }
  if (logStream) logStream.write(line)
}

// ── .env helpers ──────────────────────────────────────────────────────────────
function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {}
  const lines = fs.readFileSync(filePath, 'utf8').split('\n')
  const result = {}
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    result[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim()
  }
  return result
}

function writeEnvFile(filePath, vars) {
  // Start from template in learnlocal dir so we preserve all defaults
  const templatePath = path.join(LEARNLOCAL_DIR, '.env.example')
  let base = {}
  if (fs.existsSync(templatePath)) {
    base = readEnvFile(templatePath)
  }
  // Layer in existing user env
  if (fs.existsSync(filePath)) {
    Object.assign(base, readEnvFile(filePath))
  }
  // Apply the new vars
  Object.assign(base, vars)

  // Write back — preserve template comments for readability
  let content = ''
  if (fs.existsSync(templatePath)) {
    const templateLines = fs.readFileSync(templatePath, 'utf8').split('\n')
    const written = new Set()
    for (const line of templateLines) {
      const trimmed = line.trim()
      if (trimmed.startsWith('#') || !trimmed) {
        content += line + '\n'
        continue
      }
      const eq = trimmed.indexOf('=')
      if (eq === -1) { content += line + '\n'; continue }
      const key = trimmed.slice(0, eq).trim()
      const val = base[key] !== undefined ? base[key] : trimmed.slice(eq + 1).trim()
      content += `${key}=${val}\n`
      written.add(key)
    }
    // Append any keys not in template
    for (const [k, v] of Object.entries(base)) {
      if (!written.has(k)) content += `${k}=${v}\n`
    }
  } else {
    for (const [k, v] of Object.entries(base)) {
      content += `${k}=${v}\n`
    }
  }

  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, content, 'utf8')
}

module.exports = {
  IS_DEV,
  RES,
  LEARNLOCAL_DIR,
  PYTHON_RUNTIME_DIR,
  USER_DATA,
  ENV_FILE,
  SETUP_DONE_FILE,
  LOG_PATH,
  SERVER_PORT,
  flags,
  getPythonExe,
  log,
  readEnvFile,
  writeEnvFile,
}
