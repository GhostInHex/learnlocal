/**
 * electron/window-manager.js — all BrowserWindow / Tray creation.
 *
 * Owns the mainWindow, setupWindow, and tray handles. Server startup and IPC
 * stay in server-process.js and ipc.js; main.js orchestrates the launch flow.
 */

const { app, BrowserWindow, shell, dialog, Tray, Menu, nativeImage } = require('electron')
const path = require('path')
const fs = require('fs')
const { SERVER_PORT, flags, log } = require('./state')

let mainWindow = null
let setupWindow = null
let tray = null

function createMainWindow() {
  const iconPath = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'LearnLocal',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
    backgroundColor: '#0f2730',
    show: false,
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http') && !url.startsWith(`http://127.0.0.1:${SERVER_PORT}`)) {
      shell.openExternal(url)
      return { action: 'deny' }
    }
    return { action: 'allow' }
  })

  mainWindow.once('ready-to-show', () => mainWindow.show())

  mainWindow.on('close', (e) => {
    if (!flags.quitting && process.platform === 'darwin') {
      e.preventDefault()
      mainWindow.hide()
    }
  })

  mainWindow.loadURL(`http://127.0.0.1:${SERVER_PORT}`)
}

function createTray() {
  const iconPath = path.join(__dirname, '..', 'assets', 'icon-tray.png')
  if (!fs.existsSync(iconPath)) return
  tray = new Tray(nativeImage.createFromPath(iconPath))
  tray.setToolTip('LearnLocal')
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open LearnLocal', click: () => { mainWindow?.show() } },
    { type: 'separator' },
    { label: 'Quit', click: () => { flags.quitting = true; app.quit() } },
  ]))
  tray.on('click', () => mainWindow?.show())
}

function showLoadingWindow() {
  const loader = new BrowserWindow({
    width: 420,
    height: 280,
    frame: false,
    resizable: false,
    center: true,
    backgroundColor: '#0f2730',
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  })
  loader.loadURL(`data:text/html,${encodeURIComponent(`
    <!DOCTYPE html>
    <html>
    <head><meta charset="utf-8"><style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      body {
        background: #0f2730; color: #fff;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
        display: flex; flex-direction: column;
        align-items: center; justify-content: center;
        height: 100vh; gap: 24px;
      }
      .logo { font-size: 2rem; font-weight: 800; color: #2a8dbf; letter-spacing: -1px; }
      .sub { font-size: 0.9rem; color: rgba(255,255,255,0.55); }
      .bar { width: 200px; height: 4px; background: rgba(255,255,255,0.1); border-radius: 999px; overflow: hidden; }
      .fill {
        height: 100%; background: #2a8dbf; border-radius: 999px;
        animation: load 1.4s ease-in-out infinite;
        transform-origin: left;
      }
      @keyframes load {
        0%   { transform: scaleX(0) translateX(0); }
        50%  { transform: scaleX(1) translateX(0); }
        100% { transform: scaleX(0) translateX(200px); }
      }
    </style></head>
    <body>
      <div class="logo">LearnLocal</div>
      <div class="sub">Starting up, please wait…</div>
      <div class="bar"><div class="fill"></div></div>
    </body>
    </html>
  `)}`)
  return loader
}

function showSetupWindow() {
  log('showSetupWindow called')
  const iconPath = path.join(__dirname, '..', 'assets', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
  log(`icon exists: ${fs.existsSync(iconPath)} (${iconPath})`)
  setupWindow = new BrowserWindow({
    width: 560,
    height: 700,
    minWidth: 480,
    minHeight: 600,
    resizable: true,
    center: true,
    title: 'LearnLocal Setup',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    backgroundColor: '#0f2730',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload-setup.js'),
    },
  })
  setupWindow.webContents.on('did-fail-load', (e, code, desc) => {
    log(`setupWindow did-fail-load: ${code} ${desc}`)
  })
  setupWindow.webContents.on('crashed', (e, killed) => {
    log(`setupWindow crashed: ${killed}`)
  })
  setupWindow.on('close', () => log('setupWindow on close'))
  setupWindow.on('closed', () => {
    log('setupWindow on closed')
    setupWindow = null
  })
  setupWindow.loadFile(path.join(__dirname, 'setup.html'))
    .then(() => log('setupWindow loadFile completed'))
    .catch((err) => {
      log(`setupWindow loadFile error: ${err}`)
      try { dialog.showErrorBox('LearnLocal Setup Failed', `Could not load the setup wizard.\n\n${(err && err.message) || err}`) } catch (_) {}
    })
}

function closeSetupWindow() {
  if (setupWindow) {
    setupWindow.close()
    setupWindow = null
  }
}

function getMainWindow() {
  return mainWindow
}

function getSetupWindow() {
  return setupWindow
}

module.exports = {
  createMainWindow,
  createTray,
  showLoadingWindow,
  showSetupWindow,
  closeSetupWindow,
  getMainWindow,
  getSetupWindow,
}
