/**
 * electron/main.js — LearnLocal desktop entry point.
 *
 * Thin lifecycle wrapper. Responsibilities live in sibling modules:
 *   state.js           paths, .env helpers, logging, shared flags
 *   server-process.js  FastAPI child process + Ollama helpers
 *   ipc.js             setup-wizard IPC handlers (channel names are the contract)
 *   window-manager.js  BrowserWindow / Tray creation
 *
 * Flow:
 *  1. On first launch: show setup wizard (API keys, Ollama, model download)
 *  2. Spawn the FastAPI server as a child process
 *  3. Poll until the server is ready, then open the app window
 *  4. Kill the server cleanly on window close / app quit
 */

const { app, dialog } = require('electron')
const fs = require('fs')
const { SETUP_DONE_FILE, SERVER_PORT, LOG_PATH, flags, log } = require('./state')
const { registerSetupIpc } = require('./ipc')
const { startServer, stopServer, waitForServer } = require('./server-process')
const {
  createMainWindow,
  createTray,
  showLoadingWindow,
  showSetupWindow,
  closeSetupWindow,
  getMainWindow,
  getSetupWindow,
} = require('./window-manager')

process.on('uncaughtException', (err) => {
  log(`uncaughtException: ${err && err.stack ? err.stack : err}`)
  try { dialog.showErrorBox('LearnLocal Error', `An unexpected error occurred:\n\n${(err && err.message) || err}\n\nCheck logs at:\n${LOG_PATH}`) } catch (_) {}
  try { app.quit() } catch (_) {}
})
process.on('unhandledRejection', (reason) => {
  log(`unhandledRejection: ${reason && reason.stack ? reason.stack : reason}`)
})

// ── Launch flow ───────────────────────────────────────────────────────────────
async function proceedToLaunch() {
  createTray()
  const loader = showLoadingWindow()
  startServer()

  try {
    await waitForServer(`http://127.0.0.1:${SERVER_PORT}/api/auth/setup-required`)
    log('Server ready')
    flags.serverReady = true
    createMainWindow()
    loader.close()
  } catch (err) {
    log(`Server failed to start: ${err.message}`)
    loader.close()
    dialog.showErrorBox(
      'LearnLocal Failed to Start',
      `Could not start the background server.\n\n${err.message}\n\nCheck logs at:\n${LOG_PATH}`
    )
    app.quit()
  }
}

// ── App lifecycle ─────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  log('App ready')
  registerSetupIpc({ closeSetupWindow, proceedToLaunch })

  const needsSetup = !fs.existsSync(SETUP_DONE_FILE)
  if (needsSetup) {
    log('First launch — showing setup wizard')
    showSetupWindow()
  } else {
    proceedToLaunch()
  }
})

app.on('window-all-closed', () => {
  log('app event: window-all-closed')
  if (process.platform !== 'darwin') {
    flags.quitting = true
    app.quit()
  }
})

app.on('activate', () => {
  log('app event: activate')
  if (getMainWindow()) getMainWindow().show()
  else if (!getSetupWindow() && fs.existsSync(SETUP_DONE_FILE)) proceedToLaunch()
})

app.on('before-quit', () => {
  log('app event: before-quit')
  flags.quitting = true
  stopServer()
})

app.on('will-quit', () => {
  log('app event: will-quit')
  stopServer()
})
