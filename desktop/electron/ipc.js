/**
 * electron/ipc.js — setup-wizard IPC handlers.
 *
 * Channel names are the public contract with setup.html's window.setupBridge
 * (see preload-setup.js) and must stay exactly as-is:
 *   setup:saveEnv, setup:checkOllama, setup:openOllamaDownload,
 *   setup:pullModel, setup:launchApp, setup:pullProgress
 */

const { ipcMain, shell } = require('electron')
const { spawn } = require('child_process')
const fs = require('fs')
const path = require('path')
const { ENV_FILE, SETUP_DONE_FILE, writeEnvFile, log } = require('./state')
const { checkOllamaRunning, startOllamaIfNeeded } = require('./server-process')

function registerSetupIpc({ closeSetupWindow, proceedToLaunch }) {
  ipcMain.handle('setup:saveEnv', (_e, vars) => {
    try {
      writeEnvFile(ENV_FILE, vars)
      return { ok: true }
    } catch (err) {
      return { ok: false, error: err.message }
    }
  })

  ipcMain.handle('setup:checkOllama', async () => {
    // First check if it's running; if not, try to start it
    const running = await checkOllamaRunning()
    if (running) return true
    const started = await startOllamaIfNeeded()
    return started
  })

  ipcMain.handle('setup:openOllamaDownload', () => {
    const url = process.platform === 'win32'
      ? 'https://ollama.com/download/windows'
      : 'https://ollama.com/download/mac'
    shell.openExternal(url)
  })

  ipcMain.handle('setup:pullModel', async (event, modelName) => {
    const send = (data) => {
      try { event.sender.send('setup:pullProgress', data) } catch (_) {}
    }

    // Ensure ollama is running
    const running = await startOllamaIfNeeded()
    if (!running) {
      send({ status: 'error', error: 'Ollama is not running. Install it first.' })
      return
    }

    // Call ollama pull via CLI (streams progress to stdout as JSON lines)
    return new Promise((resolve) => {
      const proc = spawn('ollama', ['pull', modelName], {
        windowsHide: true,
      })

      let lastPct = 0

      proc.stdout.on('data', (chunk) => {
        const lines = chunk.toString().split('\n').filter(Boolean)
        for (const line of lines) {
          try {
            const obj = JSON.parse(line)
            // ollama pull outputs {"status":"...","completed":N,"total":N}
            if (obj.total && obj.completed) {
              const pct = Math.round((obj.completed / obj.total) * 100)
              if (pct !== lastPct) {
                lastPct = pct
                const mb = (obj.completed / 1024 / 1024).toFixed(0)
                const total = (obj.total / 1024 / 1024).toFixed(0)
                send({ pct, label: `${mb} MB / ${total} MB`, log: obj.status })
              }
            } else if (obj.status) {
              send({ log: obj.status })
            }
          } catch (_) {
            send({ log: line.trim() })
          }
        }
      })

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString().trim()
        if (text) send({ log: text, type: 'err' })
      })

      proc.on('close', (code) => {
        if (code === 0) {
          send({ pct: 100, label: 'Done!', status: 'done' })
        } else {
          send({ status: 'error', error: `ollama pull exited with code ${code}` })
        }
        resolve()
      })

      proc.on('error', (err) => {
        send({ status: 'error', error: err.message })
        resolve()
      })
    })
  })

  ipcMain.handle('setup:launchApp', () => {
    // Mark setup as done and proceed to start the server
    fs.mkdirSync(path.dirname(SETUP_DONE_FILE), { recursive: true })
    fs.writeFileSync(SETUP_DONE_FILE, new Date().toISOString(), 'utf8')
    log('Setup complete, launching app')
    closeSetupWindow()
    proceedToLaunch()
  })
}

module.exports = { registerSetupIpc }
