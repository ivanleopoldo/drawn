import { useEffect, useRef } from 'react'
import type { Fx } from './lib'

// Same family as the wheel, plus a warm gold — festive but on-palette.
const COLORS = ['#ff5a1f', '#ece6da', '#f5b83d', '#ff8a5c', '#8a8478', '#fff4e0']
const BALLOON_COLORS = ['#ff5a1f', '#f5b83d', '#ece6da', '#ff8a5c', '#5f5a52']

const rand = (a: number, b: number): number => a + Math.random() * (b - a)
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)] as T

interface Confetti {
  x: number
  y: number
  vx: number
  vy: number
  w: number
  h: number
  rot: number
  vrot: number
  wobble: number
  vwobble: number
  color: string
  life: number
}
interface Spark {
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  life: number
  decay: number
  color: string
}
interface Rocket {
  x: number
  y: number
  tx: number
  ty: number
  color: string
  trail: [number, number][]
}
interface Balloon {
  x: number
  y: number
  r: number
  vy: number
  sway: number
  swaySpeed: number
  color: string
}

/**
 * One short, restrained celebration: 4 fireworks, two confetti bursts, 7 balloons.
 * Canvas-based, stops itself after ~9s, renders nothing under reduced motion.
 */
export function Celebration({ fx }: { fx?: Fx | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let W = 0
    let H = 0
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      W = canvas.clientWidth
      H = canvas.clientHeight
      canvas.width = W * dpr
      canvas.height = H * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize)

    const confetti: Confetti[] = []
    const sparks: Spark[] = []
    const rockets: Rocket[] = []
    const balloons: Balloon[] = []
    const scale = Math.min(1.4, Math.max(0.7, W / 1200))

    const burstConfetti = (fromLeft: boolean): void => {
      if (fromLeft) fx?.pop()
      for (let i = 0; i < 60; i++) {
        const angle = fromLeft ? rand(-1.35, -0.75) : rand(-2.4, -1.8)
        const speed = rand(9, 17) * scale
        confetti.push({
          x: fromLeft ? -10 : W + 10,
          y: H * rand(0.75, 0.95),
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          w: rand(6, 10),
          h: rand(3, 5),
          rot: rand(0, Math.PI * 2),
          vrot: rand(-0.25, 0.25),
          wobble: rand(0, Math.PI * 2),
          vwobble: rand(0.08, 0.2),
          color: pick(COLORS),
          life: 1,
        })
      }
    }

    const launchRocket = () => {
      const tx = W * rand(0.18, 0.82)
      const ty = H * rand(0.14, 0.4)
      fx?.whoosh()
      rockets.push({ x: tx + rand(-60, 60), y: H + 10, tx, ty, color: pick(COLORS), trail: [] })
    }

    const explode = (x: number, y: number, color: string): void => {
      fx?.boom()
      const count = 44
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rand(-0.05, 0.05)
        const s = rand(1.6, 4.2) * scale
        sparks.push({ x, y, px: x, py: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, decay: rand(0.012, 0.02), color: Math.random() < 0.25 ? '#fff4e0' : color })
      }
    }

    const spawnBalloons = () => {
      for (let i = 0; i < 7; i++) {
        const r = rand(20, 30) * scale
        balloons.push({
          x: W * ((i + 0.5) / 7) + rand(-40, 40),
          y: H + r * 2 + rand(0, H * 0.5),
          r,
          vy: rand(1.1, 1.9) * scale,
          sway: rand(0, Math.PI * 2),
          swaySpeed: rand(0.015, 0.03),
          color: pick(BALLOON_COLORS),
        })
      }
    }

    const schedule: [number, () => void][] = [
      [0, () => { burstConfetti(true); burstConfetti(false) }],
      [120, launchRocket],
      [300, spawnBalloons],
      [750, launchRocket],
      [1400, launchRocket],
      [2100, launchRocket],
    ]

    const start = performance.now()
    let last = start
    let raf = 0

    const drawBalloon = (b: Balloon): void => {
      const { x, y, r, color } = b
      // string
      ctx.strokeStyle = 'rgba(160,150,135,0.55)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, y + r * 1.18)
      const sw = Math.sin(b.sway * 2) * 8
      ctx.bezierCurveTo(x + sw, y + r * 1.9, x - sw, y + r * 2.6, x + sw * 0.5, y + r * 3.4)
      ctx.stroke()
      // knot
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.moveTo(x, y + r * 1.08)
      ctx.lineTo(x - 4, y + r * 1.25)
      ctx.lineTo(x + 4, y + r * 1.25)
      ctx.closePath()
      ctx.fill()
      // body
      ctx.beginPath()
      ctx.ellipse(x, y, r * 0.86, r * 1.1, 0, 0, Math.PI * 2)
      ctx.fill()
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)'
      ctx.beginPath()
      ctx.ellipse(x - r * 0.32, y - r * 0.42, r * 0.16, r * 0.3, -0.5, 0, Math.PI * 2)
      ctx.fill()
    }

    const frame = (now: number): void => {
      const k = Math.min(3, (now - last) / 16.67)
      last = now
      const t = now - start
      let next: [number, () => void] | undefined
      while ((next = schedule[0]) && next[0] <= t) {
        schedule.shift()
        next[1]()
      }

      ctx.clearRect(0, 0, W, H)

      // balloons (behind everything else)
      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i]
        if (!b) continue
        b.sway += b.swaySpeed * k
        b.y -= b.vy * k
        b.x += Math.sin(b.sway) * 0.5 * k
        if (b.y < -b.r * 4) balloons.splice(i, 1)
        else drawBalloon(b)
      }

      // rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i]
        if (!r) continue
        r.trail.push([r.x, r.y])
        if (r.trail.length > 10) r.trail.shift()
        r.x += (r.tx - r.x) * 0.08 * k
        r.y += (r.ty - r.y) * 0.08 * k
        ctx.strokeStyle = r.color
        ctx.lineWidth = 2
        ctx.lineCap = 'round'
        ctx.globalAlpha = 0.8
        ctx.beginPath()
        r.trail.forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.stroke()
        ctx.globalAlpha = 1
        if (Math.abs(r.y - r.ty) < 6) {
          explode(r.x, r.y, r.color)
          rockets.splice(i, 1)
        }
      }

      // firework sparks
      ctx.lineCap = 'round'
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i]
        if (!s) continue
        s.px = s.x
        s.py = s.y
        s.vx *= Math.pow(0.975, k)
        s.vy = s.vy * Math.pow(0.975, k) + 0.045 * k
        s.x += s.vx * k
        s.y += s.vy * k
        s.life -= s.decay * k
        if (s.life <= 0) {
          sparks.splice(i, 1)
          continue
        }
        ctx.globalAlpha = Math.min(1, s.life * 1.4)
        ctx.strokeStyle = s.color
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(s.px, s.py)
        ctx.lineTo(s.x, s.y)
        ctx.stroke()
      }
      ctx.globalAlpha = 1

      // confetti
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i]
        if (!c) continue
        c.vx *= Math.pow(0.985, k)
        c.vy = c.vy * Math.pow(0.985, k) + 0.22 * k
        c.vy = Math.min(c.vy, 3.2)
        c.x += c.vx * k + Math.sin(c.wobble) * 0.6
        c.y += c.vy * k
        c.rot += c.vrot * k
        c.wobble += c.vwobble * k
        if (t > 4500) c.life -= 0.02 * k
        if (c.y > H + 20 || c.life <= 0) {
          confetti.splice(i, 1)
          continue
        }
        ctx.save()
        ctx.globalAlpha = Math.max(0, c.life)
        ctx.translate(c.x, c.y)
        ctx.rotate(c.rot)
        ctx.scale(1, Math.cos(c.wobble))
        ctx.fillStyle = c.color
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h)
        ctx.restore()
      }

      const done = !schedule.length && !confetti.length && !sparks.length && !rockets.length && !balloons.length
      if (!done && t < 12000) raf = requestAnimationFrame(frame)
      else ctx.clearRect(0, 0, W, H)
    }
    raf = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
    // Runs once per reveal: `fx` is stable for that lifetime, re-running would restart the show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
}
