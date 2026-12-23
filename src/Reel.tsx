import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import { animate, mod } from './lib'
import type { StageHandle } from './types'

const reelEase = (t: number): number => 1 - Math.pow(1 - t, 4)

/**
 * Virtualised looping carousel: only the handful of items in view are rendered,
 * so it stays smooth with 100k+ entries.
 */
interface ReelProps {
  entries: readonly string[]
  orientation: 'vertical' | 'horizontal'
  ref?: Ref<StageHandle>
  onTick?: (index: number) => void
  landed?: number | null
}

export function Reel({ entries, orientation, ref, onTick, landed = null }: ReelProps) {
  const vertical = orientation === 'vertical'
  const wrapRef = useRef<HTMLDivElement>(null)
  const posRef = useRef(0)
  const [length, setLength] = useState(0)
  // Cards scale down on narrow screens so the neighbours still peek in.
  const ITEM = vertical ? 76 : Math.round(Math.max(220, Math.min(360, (length || 1000) * 0.74)))
  const CARD_W = ITEM - 20
  const CARD_H = 220
  const [{ pos }, setState] = useState({ pos: 0 })
  const [spinning, setSpinning] = useState(false)
  const n = entries.length
  const digits = String(Math.max(n, 1)).length

  useLayoutEffect(() => {
    const el = wrapRef.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => {
      if (e) setLength(vertical ? e.contentRect.height : e.contentRect.width)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [vertical])

  useEffect(() => {
    posRef.current = n ? mod(Math.round(posRef.current), n) : 0
    setState({ pos: posRef.current })
  }, [n])

  const set = (p: number): void => {
    posRef.current = p
    setState({ pos: p })
  }

  useImperativeHandle(
    ref,
    () => ({
      spin(winner, { reduced, signal }) {
        setSpinning(true)
        const p0 = Math.round(posRef.current)
        const delta = mod(winner - mod(p0, n), n)
        const minTravel = reduced ? 0 : 64
        const target = p0 + delta + (delta < minTravel ? Math.ceil((minTravel - delta) / n) * n : 0)
        let last = p0
        return animate({
          from: posRef.current,
          to: target,
          duration: reduced ? 700 : 6200,
          ease: reelEase,
          signal,
          onFrame: (p) => {
            set(p)
            const i = Math.round(p)
            if (i !== last) {
              last = i
              onTick?.(mod(i, n))
            }
          },
        }).then(async (finished) => {
          if (!finished) {
            // Cancelled: coast a little and settle on the nearest entry.
            const from = posRef.current
            const stop = Math.round(from + Math.min(target - from, reduced ? 0 : 1.5))
            await animate({ from, to: stop, duration: reduced ? 1 : 450, onFrame: (p) => set(p) })
          }
          posRef.current = mod(finished ? target : Math.round(posRef.current), n)
          setState({ pos: posRef.current })
          setSpinning(false)
          return finished
        })
      },
    }),
    [n, onTick],
  )

  const half = Math.ceil(length / ITEM / 2) + 1
  const base = Math.round(pos)
  // Vertical = drum: items sit on a cylinder, centre is largest & sharpest.
  const DRUM_R = Math.max(120, length * 0.46)
  const DRUM_STEP = (24 * Math.PI) / 180
  const fontPx = Math.round(Math.min(80, Math.max(36, DRUM_R * 0.27)))
  const drum = []
  if (vertical && n && length) {
    for (let k = base - 4; k <= base + 4; k++) {
      const d = k - pos
      const theta = d * DRUM_STEP
      if (Math.abs(theta) >= Math.PI / 2 - 0.05) continue
      const c = Math.cos(theta)
      drum.push({
        k,
        i: mod(k, n),
        d,
        y: DRUM_R * Math.sin(theta),
        theta,
        scale: 0.16 + 0.84 * Math.pow(c, 4),
        opacity: 0.08 + 0.92 * Math.pow(c, 5),
        blur: Math.min(10, Math.round(Math.pow(Math.abs(d), 1.1) * 4)),
      })
    }
  }

  const items = []
  if (!vertical && n && length) {
    for (let k = base - half; k <= base + half; k++) {
      const offset = (k - pos) * ITEM
      const t = Math.min(1, Math.abs(offset) / (length / 2))
      const i = mod(k, n)
      items.push({ k, i, offset, opacity: 1 - 0.82 * Math.pow(t, 1.3), scale: 1 - 0.08 * t })
    }
  }
  // Edge fade is an overlay in the page colour, not a mask: masks force the moving layer offscreen every frame.
  const fade = vertical
    ? 'linear-gradient(to bottom, var(--color-background) 4%, transparent 30%, transparent 70%, var(--color-background) 96%)'
    : 'linear-gradient(to right, var(--color-background), transparent 18%, transparent 82%, var(--color-background))'

  return (
    <div
      ref={wrapRef}
      className="absolute inset-0 select-none overflow-hidden"
      aria-roledescription="carousel"
    >
      {n > 0 && <div aria-hidden className="pointer-events-none absolute inset-0 z-20" style={{ background: fade }} />}
      {!n && (
        <div className="grid h-full place-items-center text-muted">Add entries to start a draw.</div>
      )}

      {/* Fixed selection frame */}
      {n > 0 && vertical && (
        <div
          className="pointer-events-none absolute inset-x-6 top-1/2 -translate-y-1/2"
          style={{ height: fontPx * 1.5 }}
        >
          <div className="absolute inset-0 bg-[linear-gradient(to_right,transparent,color-mix(in_oklab,var(--color-foreground)_5%,transparent)_20%,color-mix(in_oklab,var(--color-foreground)_5%,transparent)_80%,transparent)]" />
          <div className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(to_right,transparent,var(--color-rule)_15%,var(--color-rule)_85%,transparent)]" />
          <div className="absolute inset-x-0 bottom-0 h-px bg-[linear-gradient(to_right,transparent,var(--color-rule)_15%,var(--color-rule)_85%,transparent)]" />
          <Marker className="absolute left-0 top-1/2 -translate-y-1/2 -rotate-90" />
          <Marker className="absolute right-0 top-1/2 -translate-y-1/2 rotate-90" />
        </div>
      )}
      {n > 0 && !vertical && (
        <div
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-[34px] border-2 border-accent"
          style={{ width: CARD_W + 16, height: CARD_H + 16 }}
        >
          <Marker className="absolute -top-6 left-1/2 -translate-x-1/2" />
        </div>
      )}

      {vertical && (
        <div
          className="absolute inset-0"
          style={{
            perspective: '1200px',
          }}
        >
          {drum.map(({ k, i, d, y, theta, scale, opacity, blur: b }) => {
            const isWin = !spinning && landed === i && k === base
            const centred = Math.abs(d) < 0.5
            return (
              <div
                key={k}
                className="absolute inset-x-0 top-1/2 flex justify-center will-change-transform"
                style={{
                  height: fontPx * 1.3,
                  marginTop: -(fontPx * 1.3) / 2,
                  opacity,
                  zIndex: 10 - Math.round(Math.abs(d) * 2),
                  filter: b > 0.3 ? `blur(${b}px)` : undefined,
                  transform: `translateY(${y}px) rotateX(${-theta * 0.55}rad) scale(${scale})`,
                }}
              >
                <div
                  className={`flex max-w-[calc(100vw-7rem)] items-center gap-[0.3em] ${isWin ? 'animate-pop motion-reduce:animate-none' : ''}`}
                  style={{ fontSize: fontPx }}
                >
                  <span
                    className={`shrink-0 font-mono text-[0.2em] tabular-nums transition-colors duration-300 ${
                      isWin ? 'text-accent-ink' : 'text-muted'
                    }`}
                  >
                    #{String(i + 1).padStart(digits, '0')}
                  </span>
                  <span
                    className={`truncate leading-[1.15] tracking-[-0.045em] transition-colors duration-300 ${
                      isWin ? 'font-[450] text-accent-ink' : centred ? 'font-[350]' : 'font-[250]'
                    }`}
                  >
                    {entries[i]}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <div
        className="absolute inset-0"
      >
        {items.map(({ k, i, offset, opacity, scale }) => {
          const num = `#${String(i + 1).padStart(digits, '0')}`
          const isWin = !spinning && landed === i && k === base
          return (
            <div
              key={k}
              className="absolute left-1/2 top-1/2 will-change-transform"
              style={{
                width: CARD_W,
                height: CARD_H,
                opacity,
                transform: `translate(${offset - CARD_W / 2}px, -50%) scale(${scale})`,
              }}
            >
              <div
                className={`flex h-full flex-col justify-between rounded-[26px] border p-6 shadow-[0_20px_50px_-30px_rgb(0_0_0/0.35)] transition-colors duration-300 ${
                  isWin
                    ? 'animate-pop border-accent bg-accent text-on-accent motion-reduce:animate-none'
                    : 'border-rule bg-surface'
                }`}
              >
                <span className={`font-mono text-xs tabular-nums ${isWin ? 'text-on-accent/70' : 'text-muted'}`}>{num}</span>
                <span
                  className="truncate whitespace-nowrap font-[300] leading-[1.15] tracking-[-0.04em]"
                  style={{ fontSize: Math.round(Math.min(40, CARD_W * 0.118)) }}
                  title={entries[i]}
                >
                  {entries[i]}
                </span>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Marker({ className = '' }) {
  return (
    <svg viewBox="0 0 16 12" className={`w-4 ${className}`} aria-hidden>
      <path d="M8 12 0 0h16Z" fill="var(--color-accent)" />
    </svg>
  )
}
