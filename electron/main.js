import { app, BrowserWindow, Menu, nativeTheme, shell } from 'electron'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { setupUpdater } from './updater.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const isMac = process.platform === 'darwin'

// GPU is on by default; these make sure canvas/CSS animation stay GPU-rasterized and never fall back to software.
app.commandLine.appendSwitch('ignore-gpu-blocklist')
app.commandLine.appendSwitch('enable-gpu-rasterization')
app.commandLine.appendSwitch('enable-zero-copy')
if (process.platform === 'win32') app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion')

// Mirrors --color-background / --color-foreground in src/index.css.
const PALETTE = {
  dark: { bg: '#161616', fg: '#f2f2f2' },
  light: { bg: '#fafafa', fg: '#111111' },
}
const palette = () => (nativeTheme.shouldUseDarkColors ? PALETTE.dark : PALETTE.light)
const TITLEBAR_HEIGHT = 44

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 480,
    minHeight: 560,
    backgroundColor: palette().bg,
    title: 'Drawn',
    // Frameless window: the app draws its own chrome. macOS keeps inset traffic lights,
    // Windows gets native caption buttons painted in the app's colours.
    titleBarStyle: 'hidden',
    ...(isMac
      ? { trafficLightPosition: { x: 20, y: 22 } }
      : { titleBarOverlay: { color: palette().bg, symbolColor: palette().fg, height: TITLEBAR_HEIGHT } }),
    show: false,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      preload: path.join(here, 'preload.cjs'),
      backgroundThrottling: false,
      spellcheck: false,
    },
  })
  win.once('ready-to-show', () => win.show())

  // Follow the OS light/dark theme (the web app does too, via prefers-color-scheme).
  const applyTheme = () => {
    const { bg, fg } = palette()
    win.setBackgroundColor(bg)
    if (!isMac) win.setTitleBarOverlay({ color: bg, symbolColor: fg, height: TITLEBAR_HEIGHT })
  }
  nativeTheme.on('updated', applyTheme)
  win.on('closed', () => nativeTheme.off('updated', applyTheme))

  // Traffic lights disappear in fullscreen, so the UI stops reserving room for them.
  win.on('enter-full-screen', () => win.webContents.send('fullscreen', true))
  win.on('leave-full-screen', () => win.webContents.send('fullscreen', false))

  // Only the bundled app may load in the window; anything else opens in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://')) {
      e.preventDefault()
      if (/^https?:/i.test(url)) shell.openExternal(url)
    }
  })

  win.loadFile(path.join(here, '..', 'dist', 'index.html'), process.env.DRAWN_PERF ? { hash: 'perf' } : undefined)
}

app.whenReady().then(() => {
  if (!isMac) Menu.setApplicationMenu(null)
  createWindow()
  setupUpdater(() => BrowserWindow.getAllWindows())
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
