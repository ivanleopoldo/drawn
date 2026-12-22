export const mod = (a, n) => ((a % n) + n) % n

export const easeOutQuart = (t) => 1 - Math.pow(1 - t, 4)

/** Uniform integer in [0, n) from the platform CSPRNG (rejection sampling, no modulo bias). */
export function secureRandomInt(n) {
  const max = 2 ** 32
  const limit = max - (max % n)
  const buf = new Uint32Array(1)
  do crypto.getRandomValues(buf)
  while (buf[0] >= limit)
  return buf[0] % n
}

export function shuffle(list) {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function parseEntries(text) {
  return text
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

/** First column of each CSV/TSV row, or each line of plain text. */
export function parseImport(text, filename = '') {
  const isTable = /\.(csv|tsv)$/i.test(filename)
  return parseEntries(text)
    .map((line) => {
      if (!isTable) return line
      const cell = line.split(/[,\t;]/)[0] ?? ''
      return cell.replace(/^"(.*)"$/, '$1').trim()
    })
    .filter(Boolean)
}

export function animate({ from, to, duration, ease = easeOutQuart, onFrame, signal }) {
  return new Promise((resolve) => {
    const start = performance.now()
    const step = (now) => {
      if (signal?.cancelled) return resolve(false)
      const t = Math.min(1, (now - start) / duration)
      onFrame(from + (to - from) * ease(t))
      if (t < 1) requestAnimationFrame(step)
      else resolve(true)
    }
    requestAnimationFrame(step)
  })
}

export const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/** Master volume (0–1) shared by every synthesised sound. */
export const audio = { volume: 0.8 }

export function createTicker() {
  let ctx = null
  let last = 0
  const tick = () => {
    const now = performance.now()
    if (!ctx || now - last < 38) return
    last = now
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = 'triangle'
    o.frequency.value = 1500 + Math.random() * 250
    g.gain.setValueAtTime(Math.max(0.0002, 0.06 * audio.volume), ctx.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.035)
    o.connect(g).connect(ctx.destination)
    o.start()
    o.stop(ctx.currentTime + 0.04)
  }
  tick.unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (AC) ctx = new AC()
    }
    ctx?.resume?.()
  }
  return tick
}

/** One-shot celebration sound effects (synthesised — no assets). Call `unlock()` from a user gesture. */
export function createFx() {
  let ctx = null
  let noise = null
  const unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (AC) ctx = new AC()
    }
    ctx?.resume?.()
  }
  const buf = () => {
    if (!noise) {
      noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    return noise
  }
  const burst = (t, dur, type, freq, gain, sweepTo) => {
    const src = ctx.createBufferSource()
    src.buffer = buf()
    src.loop = true
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(freq, t)
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * audio.volume), t + Math.min(0.02, dur / 4))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(f).connect(g).connect(ctx.destination)
    src.start(t, Math.random())
    src.stop(t + dur + 0.05)
  }
  const tone = (t, dur, freq, gain, type = 'sine', to) => {
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * audio.volume), t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
  const run = (fn) => {
    if (ctx && ctx.state !== 'closed') fn(ctx.currentTime)
  }
  return {
    unlock,
    /** Party-popper crack. */
    pop: () => run((t) => { burst(t, 0.14, 'bandpass', 1800, 0.35); tone(t, 0.12, 220, 0.25, 'sine', 60) }),
    /** Rocket rising. */
    whoosh: () => run((t) => burst(t, 0.55, 'bandpass', 350, 0.12, 2400)),
    /** Firework burst + crackle. */
    boom: () => run((t) => {
      burst(t, 0.7, 'lowpass', 900, 0.5, 120)
      tone(t, 0.5, 110, 0.4, 'sine', 38)
      for (let i = 0; i < 9; i++) burst(t + 0.12 + Math.random() * 0.55, 0.04, 'highpass', 3500, 0.12)
    }),
    /** Short rising fanfare for the reveal. */
    fanfare: () => run((t) => {
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(t + i * 0.09, 0.5, f, 0.1, 'triangle')
        tone(t + i * 0.09, 0.5, f * 2, 0.03, 'sine')
      })
      tone(t + 0.36, 1.1, 1046.5, 0.08, 'triangle')
      tone(t + 0.36, 1.1, 523.25, 0.06, 'triangle')
    }),
  }
}

const FIRST = ['Ava', 'Noah', 'Mia', 'Liam', 'Zoe', 'Ethan', 'Luna', 'Kai', 'Ivy', 'Leo', 'Nora', 'Owen', 'Ruby', 'Theo', 'Maya', 'Felix', 'Iris', 'Jude', 'Cleo', 'Milo', 'Hana', 'Arlo', 'Esme', 'Rafa', 'Sana', 'Omar', 'Lena', 'Yuki', 'Diego', 'Priya']
const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Reyes', 'Novak', 'Haddad', 'Castillo', 'Brennan', 'Silva', 'Kowalski', 'Nguyen', 'Adeyemi', 'Fischer', 'Romano', 'Park', 'Duarte', 'Ivanova', 'Mensah', 'Whitlock', 'Abara', 'Sato', 'Varga', 'Quinn', 'Achebe', 'Larsen', 'Ortega', 'Bianchi', 'Khan', 'Delacroix']

export function sampleEntries(count) {
  const out = []
  const initials = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `${c}. `)]
  for (let i = 0; i < count; i++) {
    const f = FIRST[i % FIRST.length]
    const l = LAST[Math.floor(i / FIRST.length) % LAST.length]
    const m = initials[Math.floor(i / (FIRST.length * LAST.length)) % initials.length]
    out.push(`${f} ${m}${l}`)
  }
  return shuffle(out)
}
