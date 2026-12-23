export const mod = (a: number, n: number): number => ((a % n) + n) % n

export const easeOutQuart = (t: number): number => 1 - Math.pow(1 - t, 4)

/** Uniform integer in [0, n) from the platform CSPRNG (rejection sampling, no modulo bias). */
export function secureRandomInt(n: number): number {
  const max = 2 ** 32
  const limit = max - (max % n)
  const buf = new Uint32Array(1)
  let v: number
  do {
    crypto.getRandomValues(buf)
    v = buf[0] as number
  } while (v >= limit)
  return v % n
}

export function shuffle<T>(list: readonly T[]): T[] {
  const a = list.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1)
    ;[a[i], a[j]] = [a[j] as T, a[i] as T]
  }
  return a
}

export function parseEntries(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((s: string) => s.trim())
    .filter(Boolean)
}

/** First column of each CSV/TSV row, or each line of plain text. */
export function parseImport(text: string, filename = ''): string[] {
  const isTable = /\.(csv|tsv)$/i.test(filename)
  return parseEntries(text)
    .map((line) => {
      if (!isTable) return line
      const cell = line.split(/[,\t;]/)[0] ?? ''
      return cell.replace(/^"(.*)"$/, '$1').trim()
    })
    .filter(Boolean)
}

/** Cooperative cancel flag shared between the caller and a running animation. */
export interface CancelSignal {
  cancelled: boolean
}

interface AnimateOptions {
  from: number
  to: number
  duration: number
  ease?: (t: number) => number
  onFrame: (value: number) => void
  signal?: CancelSignal | undefined
}

/** Resolves `true` when the animation finished, `false` if `signal.cancelled` stopped it. */
export function animate({ from, to, duration, ease = easeOutQuart, onFrame, signal }: AnimateOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const start = performance.now()
    const step = (now: number): void => {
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

type AudioCtor = typeof AudioContext
const getAudioContext = (): AudioContext | null => {
  const AC: AudioCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext
  return AC ? new AC() : null
}

export interface Ticker {
  (): void
  unlock: () => void
}

export function createTicker(): Ticker {
  let ctx: AudioContext | null = null
  let last = 0
  const tick = (): void => {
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
  tick.unlock = (): void => {
    if (!ctx) {
      ctx = getAudioContext()
    }
    void ctx?.resume()
  }
  return tick
}

export interface Fx {
  unlock: () => void
  pop: () => void
  whoosh: () => void
  boom: () => void
  fanfare: () => void
}

/** One-shot celebration sound effects (synthesised — no assets). Call `unlock()` from a user gesture. */
export function createFx(): Fx {
  let ctx: AudioContext | null = null
  let noise: AudioBuffer | null = null
  const unlock = (): void => {
    if (!ctx) ctx = getAudioContext()
    void ctx?.resume()
  }
  const buf = (c: AudioContext): AudioBuffer => {
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    return noise
  }
  const burst = (
    c: AudioContext,
    t: number,
    dur: number,
    type: BiquadFilterType,
    freq: number,
    gain: number,
    sweepTo?: number,
  ): void => {
    const src = c.createBufferSource()
    src.buffer = buf(c)
    src.loop = true
    const f = c.createBiquadFilter()
    f.type = type
    f.frequency.setValueAtTime(freq, t)
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur)
    const g = c.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * audio.volume), t + Math.min(0.02, dur / 4))
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(f).connect(g).connect(c.destination)
    src.start(t, Math.random())
    src.stop(t + dur + 0.05)
  }
  const tone = (
    c: AudioContext,
    t: number,
    dur: number,
    freq: number,
    gain: number,
    type: OscillatorType = 'sine',
    to?: number,
  ): void => {
    const o = c.createOscillator()
    const g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * audio.volume), t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(c.destination)
    o.start(t)
    o.stop(t + dur + 0.05)
  }
  const run = (fn: (c: AudioContext, t: number) => void): void => {
    if (ctx && ctx.state !== 'closed') fn(ctx, ctx.currentTime)
  }
  return {
    unlock,
    /** Party-popper crack. */
    pop: () => run((c, t) => { burst(c, t, 0.14, 'bandpass', 1800, 0.35); tone(c, t, 0.12, 220, 0.25, 'sine', 60) }),
    /** Rocket rising. */
    whoosh: () => run((c, t) => burst(c, t, 0.55, 'bandpass', 350, 0.12, 2400)),
    /** Firework burst + crackle. */
    boom: () => run((c, t) => {
      burst(c, t, 0.7, 'lowpass', 900, 0.5, 120)
      tone(c, t, 0.5, 110, 0.4, 'sine', 38)
      for (let i = 0; i < 9; i++) burst(c, t + 0.12 + Math.random() * 0.55, 0.04, 'highpass', 3500, 0.12)
    }),
    /** Short rising fanfare for the reveal. */
    fanfare: () => run((c, t) => {
      ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(c, t + i * 0.09, 0.5, f, 0.1, 'triangle')
        tone(c, t + i * 0.09, 0.5, f * 2, 0.03, 'sine')
      })
      tone(c, t + 0.36, 1.1, 1046.5, 0.08, 'triangle')
      tone(c, t + 0.36, 1.1, 523.25, 0.06, 'triangle')
    }),
  }
}

const FIRST = ['Ava', 'Noah', 'Mia', 'Liam', 'Zoe', 'Ethan', 'Luna', 'Kai', 'Ivy', 'Leo', 'Nora', 'Owen', 'Ruby', 'Theo', 'Maya', 'Felix', 'Iris', 'Jude', 'Cleo', 'Milo', 'Hana', 'Arlo', 'Esme', 'Rafa', 'Sana', 'Omar', 'Lena', 'Yuki', 'Diego', 'Priya']
const LAST = ['Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Reyes', 'Novak', 'Haddad', 'Castillo', 'Brennan', 'Silva', 'Kowalski', 'Nguyen', 'Adeyemi', 'Fischer', 'Romano', 'Park', 'Duarte', 'Ivanova', 'Mensah', 'Whitlock', 'Abara', 'Sato', 'Varga', 'Quinn', 'Achebe', 'Larsen', 'Ortega', 'Bianchi', 'Khan', 'Delacroix']

export function sampleEntries(count: number): string[] {
  const out: string[] = []
  const initials = ['', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((c) => `${c}. `)]
  for (let i = 0; i < count; i++) {
    const f = FIRST[i % FIRST.length]
    const l = LAST[Math.floor(i / FIRST.length) % LAST.length]
    const m = initials[Math.floor(i / (FIRST.length * LAST.length)) % initials.length]
    out.push(`${f} ${m}${l}`)
  }
  return shuffle(out)
}
