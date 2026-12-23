// Runs sandboxed before the page. Tells the web app which desktop shell it is in so CSS can
// make room for the window controls (see the "Desktop shell" block at the end of src/index.css).
const { contextBridge, ipcRenderer } = require('electron')

// Auto-update controls for the Updates section in the help popover (see electron/updater.js).
contextBridge.exposeInMainWorld('drawnDesktop', {
  updates: {
    get: () => ipcRenderer.invoke('updates:get'),
    setMode: (mode) => ipcRenderer.invoke('updates:set-mode', mode),
    check: () => ipcRenderer.invoke('updates:check'),
    download: () => ipcRenderer.invoke('updates:download'),
    install: () => ipcRenderer.invoke('updates:install'),
    onState: (cb) => {
      const listener = (_event, state) => cb(state)
      ipcRenderer.on('updates:state', listener)
      return () => ipcRenderer.removeListener('updates:state', listener)
    },
  },
})

window.addEventListener('DOMContentLoaded', () => {
  const root = document.documentElement
  root.dataset.desktop = process.platform
  ipcRenderer.on('fullscreen', (_event, on) => {
    if (on) root.dataset.fullscreen = ''
    else delete root.dataset.fullscreen
  })
})
