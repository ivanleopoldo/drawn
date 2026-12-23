import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { animate, mod } from './lib'
import type { StageHandle } from './types'

// [fill, label] — a quiet two-tone wheel. Orange is reserved for the winning slice.
// With an odd count the last slice would touch the first in the same tone, so it
// takes a slightly different shade of the second.
type Tone = readonly [fill: string, label: string]
const GRAPHITE: Tone = ['#2c2c31', '#f4f1ea']
const CREAM: Tone = ['#ece6da', '#18181b']
const CREAM_ALT: Tone = ['#d3cab8', '#18181b']
const WINNER: Tone = ['#ff5a1f', '#18181b']

function colorFor(i: number, n: number): Tone {
  if (n > 1 && n % 2 === 1 && i === n - 1) return CREAM_ALT
  return i % 2 === 0 ? GRAPHITE : CREAM
}

const wheelEase = (t: number): number => 1 - Math.pow(1 - t, 4)

interface WheelProps {
  entries: readonly string[]
  ref?: Ref<StageHandle>
  onTick?: (index: number) => void
  landed?: number | null
}

export function Wheel({ entries, ref, onTick, landed = null }: WheelProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const pointerRef = useRef<SVGSVGElement>(null)
  const rotation = useRef(0)
  const lastFlap = useRef(0)
  const [size, setSize] = useState(0)
  const [fontsReady, setFontsReady] = useState(false)
  const n = entries.length

  useEffect(() => {
    document.fonts?.ready.then(() => setFontsReady(true))
  }, [])

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      if (!e) return
      const { width, height } = e.contentRect
      setSize(Math.max(0, Math.floor(Math.min(width, height))))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Paint the whole wheel once; spinning only rotates the element.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, size, size)
    const c = size / 2
    const R = c - 1

    if (!n) {
      ctx.beginPath()
      ctx.arc(c, c, R, 0, Math.PI * 2)
      ctx.fillStyle = '#ece6da'
      ctx.fill()
      return
    }

    const seg = (Math.PI * 2) / n
    // Sub-pixel segments alias into moiré; paint them as visual bands of several entries.
    const step = Math.max(1, Math.ceil(4 / (seg * R)))
    const bands = Math.ceil(n / step)
    const overlap = Math.min(0.003, seg * step * 0.25)
    for (let b = 0; b < bands; b++) {
      const a0 = -Math.PI / 2 + b * step * seg
      const a1 = -Math.PI / 2 + Math.min(n, (b + 1) * step) * seg
      ctx.beginPath()
      ctx.moveTo(c, c)
      ctx.arc(c, c, R, a0, n === 1 ? a0 + Math.PI * 2 : a1 + overlap)
      ctx.closePath()
      ctx.fillStyle = colorFor(b, bands)[0]
      ctx.fill()
    }

    // The landed slice lights up in the accent colour.
    const hasWinner = landed != null && landed >= 0 && landed < n
    if (hasWinner) {
      const a0 = -Math.PI / 2 + landed * seg
      ctx.beginPath()
      ctx.moveTo(c, c)
      ctx.arc(c, c, R, a0, n === 1 ? a0 + Math.PI * 2 : a0 + seg + overlap)
      ctx.closePath()
      ctx.fillStyle = WINNER[0]
      ctx.fill()
    }

    const fontSize = Math.min(17, seg * R * 0.72 * 0.6)
    if (fontSize >= 9) {
      const maxW = R * 0.92 - Math.max(14, R * 0.06) - Math.max(40, R * 0.22) - 6
      ctx.font = `400 ${fontSize}px "Inter Tight Variable", system-ui, sans-serif`
      ctx.textAlign = 'right'
      ctx.textBaseline = 'middle'
      for (let i = 0; i < n; i++) {
        let label = entries[i] ?? ''
        if (ctx.measureText(label).width > maxW) {
          while (label.length > 1 && ctx.measureText(label + '…').width > maxW) label = label.slice(0, -1)
          label += '…'
        }
        ctx.save()
        ctx.translate(c, c)
        ctx.rotate(-Math.PI / 2 + (i + 0.5) * seg)
        ctx.fillStyle = hasWinner && i === landed ? WINNER[1] : colorFor(i, n)[1]
        ctx.fillText(label, R - Math.max(14, R * 0.06), 0)
        ctx.restore()
      }
    }

    ctx.beginPath()
    ctx.arc(c, c, R - 0.5, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'
    ctx.lineWidth = 1
    ctx.stroke()
  }, [entries, n, size, fontsReady, landed])

  useEffect(() => {
    if (landed == null) return
    pointerRef.current?.animate(
      [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }],
      { duration: 520, easing: 'cubic-bezier(.2,.9,.3,1.2)' },
    )
  }, [landed])

  useImperativeHandle(
    ref,
    () => ({
      spin(winner, { reduced, signal }) {
        const segDeg = 360 / n
        const indexAt = (r: number): number => Math.min(n - 1, Math.floor(mod(-r, 360) / segDeg))
        // Cosmetic offset inside the already-chosen segment, so it doesn't always stop dead-centre.
        const jitter = n > 1 ? (Math.random() - 0.5) * 0.7 : 0
        const target = mod(-(winner + 0.5 + jitter) * segDeg, 360)
        const r0 = rotation.current
        const rf = r0 + mod(target - r0, 360) + (reduced ? 360 : 360 * 7)
        let last = indexAt(r0)
        const canvas = canvasRef.current
        if (!canvas) return Promise.resolve(false)
        return animate({
          from: r0,
          to: rf,
          duration: reduced ? 900 : 7000,
          ease: wheelEase,
          signal,
          onFrame: (r) => {
            rotation.current = r
            canvas.style.transform = `rotate(${r}deg)`
            const i = indexAt(r)
            if (i !== last) {
              last = i
              onTick?.(i)
              const now = performance.now()
              if (!reduced && now - lastFlap.current > 60) {
                lastFlap.current = now
                pointerRef.current?.animate(
                  [{ transform: 'rotate(-14deg)' }, { transform: 'rotate(0deg)' }],
                  { duration: 140, easing: 'cubic-bezier(.2,.7,.3,1)' },
                )
              }
            }
          },
        }).then(async (finished) => {
          if (!finished) {
            // Cancelled: brake to a stop instead of freezing mid-frame.
            const from = rotation.current
            await animate({
              from,
              to: from + Math.min(rf - from, reduced ? 0 : 50),
              duration: reduced ? 1 : 500,
              onFrame: (r) => {
                rotation.current = r
                canvas.style.transform = `rotate(${r}deg)`
              },
            })
          }
          rotation.current = mod(finished ? rf : rotation.current, 360)
          canvas.style.transform = `rotate(${rotation.current}deg)`
          return finished
        })
      },
    }),
    [n, onTick],
  )

  return (
    <div ref={wrapRef} className="absolute inset-0 grid place-items-center p-10">
      <div className="relative" style={{ width: size, height: size }}>
        <div className="absolute -inset-3 rounded-full border border-rule" />
        <div aria-hidden className="absolute inset-0 rounded-full shadow-[0_30px_80px_-30px_rgb(0_0_0/0.45)]" />
        <canvas
          ref={canvasRef}
          className="relative block will-change-transform"
          style={{ width: size, height: size, transform: `rotate(${rotation.current}deg)` }}
          aria-label={`Wheel with ${n} entries`}
          role="img"
        />
        <svg
          ref={pointerRef}
          viewBox="0 0 28 36"
          className="absolute -top-5 left-1/2 w-7 -translate-x-1/2 origin-[50%_20%] drop-shadow-[0_4px_8px_rgb(0_0_0/0.3)]"
          aria-hidden
        >
          <path d="M14 36 2 8a12 12 0 1 1 24 0Z" fill="var(--color-accent)" />
          <circle cx="14" cy="11" r="4" fill="var(--color-background)" />
        </svg>
        {landed != null && entries[landed] != null && (
          <div key={`chip-${landed}`} className="absolute left-1/2 top-[9%] z-10 -translate-x-1/2">
            <div className="max-w-[min(22rem,70vw)] animate-pop truncate rounded-full border border-white/15 bg-[#18181b] px-5 py-2 text-lg font-medium tracking-[-0.02em] text-[#f4f1ea] shadow-[0_12px_30px_-8px_rgb(0_0_0/0.6)] motion-reduce:animate-none">
              {entries[landed]}
            </div>
          </div>
        )}
        <div
          key={`hub-${landed}`}
          className={`absolute left-1/2 top-1/2 grid aspect-square w-[22%] min-w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border bg-background shadow-[0_8px_30px_-10px_rgb(0_0_0/0.4)] ${
            landed != null ? 'animate-pop border-accent border-2 motion-reduce:animate-none' : 'border-rule'
          }`}
        >
          <div className="text-center leading-none">
            <div className="text-[clamp(1.1rem,2.2vw,1.75rem)] font-[350] tracking-[-0.03em] tabular-nums">
              {n.toLocaleString()}
            </div>
            <div className="mt-1 text-[0.6875rem] uppercase tracking-[0.16em] text-muted">
              {n === 1 ? 'entry' : 'entries'}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
