// Runs sandboxed before the page. Tells the web app which desktop shell it is in so CSS can
// make room for the window controls (see the "Desktop shell" block at the end of src/index.css).
const { ipcRenderer } = require('electron')

window.addEventListener('DOMContentLoaded', () => {
  const root = document.documentElement
  root.dataset.desktop = process.platform
  ipcRenderer.on('fullscreen', (_event, on) => {
    if (on) root.dataset.fullscreen = ''
    else delete root.dataset.fullscreen
  })
})
