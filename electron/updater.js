// Self-update through GitHub Releases (electron-updater).
// The user picks one of two modes, stored in userData/settings.json:
//   auto: check shortly after launch and every few hours, download in the background and
//         install when the app quits (default).
//   off:  never contact the update server on its own. "Check now" still works, and then
//         asks before downloading.
import { app, ipcMain } from 'electron'
import electronUpdater from 'electron-updater'
import fs from 'node:fs'
import path from 'node:path'

const { autoUpdater } = electronUpdater

const CHECK_DELAY_MS = 10_000
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json')

function readMode() {
  try {
    const { updates } = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))
    return updates === 'off' ? 'off' : 'auto'
  } catch {
    return 'auto'
  }
}

function writeMode(mode) {
  let settings = {}
  try {
    settings = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'))
  } catch {
    // first run, or an unreadable file: start fresh
  }
  fs.mkdirSync(path.dirname(settingsFile()), { recursive: true })
  fs.writeFileSync(settingsFile(), JSON.stringify({ ...settings, updates: mode }, null, 2))
}

/** @param {() => import('electron').BrowserWindow[]} getWindows */
export function setupUpdater(getWindows) {
  // Unpackaged runs (npm run desktop) have no app-update.yml, so nothing is ever checked there.
  // The UI still shows the section, with status 'dev'.
  const enabled = app.isPackaged
  let mode = readMode()
  /** @type {{status: string, version?: string, percent?: number}} */
  let progress = { status: enabled ? 'idle' : 'dev' }
  let timer

  const state = () => ({ mode, current: app.getVersion(), ...progress })
  const push = () => getWindows().forEach((w) => w.webContents.send('updates:state', state()))
  const set = (next) => {
    progress = next
    push()
  }

  ipcMain.handle('updates:get', () => state())
  if (!enabled) {
    ipcMain.handle('updates:set-mode', (_event, next) => {
      mode = next === 'off' ? 'off' : 'auto'
      writeMode(mode)
      return state()
    })
    for (const channel of ['check', 'download', 'install']) ipcMain.handle(`updates:${channel}`, () => {})
    return
  }

  autoUpdater.autoDownload = mode === 'auto'
  autoUpdater.autoInstallOnAppQuit = mode === 'auto'
  autoUpdater.allowPrerelease = false

  autoUpdater.on('checking-for-update', () => set({ status: 'checking' }))
  autoUpdater.on('update-available', (info) =>
    set({ status: mode === 'auto' ? 'downloading' : 'available', version: info.version, percent: 0 }),
  )
  autoUpdater.on('update-not-available', () => set({ status: 'uptodate' }))
  autoUpdater.on('download-progress', (p) => set({ status: 'downloading', version: progress.version, percent: p.percent }))
  autoUpdater.on('update-downloaded', (info) => set({ status: 'ready', version: info.version, percent: 100 }))
  autoUpdater.on('error', () => set({ status: 'error' }))

  const check = () => autoUpdater.checkForUpdates().catch(() => set({ status: 'error' }))

  const schedule = () => {
    clearTimeout(timer)
    clearInterval(timer)
    if (mode !== 'auto') return
    timer = setTimeout(() => {
      check()
      timer = setInterval(check, CHECK_EVERY_MS)
    }, CHECK_DELAY_MS)
  }

  ipcMain.handle('updates:set-mode', (_event, next) => {
    mode = next === 'off' ? 'off' : 'auto'
    writeMode(mode)
    autoUpdater.autoDownload = mode === 'auto'
    autoUpdater.autoInstallOnAppQuit = mode === 'auto'
    schedule()
    push()
    return state()
  })
  ipcMain.handle('updates:check', () => {
    if (progress.status !== 'checking' && progress.status !== 'downloading') return check()
  })
  ipcMain.handle('updates:download', () => autoUpdater.downloadUpdate().catch(() => set({ status: 'error' })))
  ipcMain.handle('updates:install', () => autoUpdater.quitAndInstall())

  schedule()
}
