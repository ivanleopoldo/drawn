import '@fontsource-variable/inter-tight'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './index.css'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Dev-only frame meter: open with #perf in the URL (desktop: DRAWN_PERF=1 npm run desktop).
if (location.hash === '#perf') {
  const el = document.createElement('div')
  el.style.cssText = 'position:fixed;top:8px;right:8px;z-index:99999;padding:4px 8px;border-radius:6px;background:#000c;color:#0f0;font:12px ui-monospace,monospace;pointer-events:none'
  document.body.append(el)
  let last = performance.now(), frames = 0, worst = 0, mark = last, hist: [number, number][] = []
  const tick = (now: number): void => {
    worst = Math.max(worst, now - last)
    last = now
    frames++
    if (now - mark >= 1000) {
      hist.push([now, worst]); hist = hist.filter(([t]) => now - t < 8000)
      const peak = Math.max(...hist.map(([, w]) => w))
      el.textContent = `${frames} fps · worst ${worst.toFixed(0)} ms · 8s peak ${peak.toFixed(0)}`
      frames = 0
      worst = 0
      mark = now
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
