import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from 'react'
import { Celebration } from './Celebration'
import { Wordmark } from './Logo'
import { Reel } from './Reel'
import { Wheel } from './Wheel'
import {
  audio,
  type CancelSignal,
  type Fx,
  createFx,
  createTicker,
  parseEntries,
  parseImport,
  prefersReducedMotion,
  sampleEntries,
  secureRandomInt,
  shuffle,
} from './lib'
import type { Mode, StageHandle, Swipe, UpdateState, WinnerRecord } from './types'

const DEFAULT_ENTRIES = [
  'Ava Okafor', 'Noah Lindqvist', 'Mia Moreau', 'Liam Tanaka', 'Zoe Reyes', 'Ethan Novak',
  'Luna Haddad', 'Kai Castillo', 'Ivy Brennan', 'Leo Silva', 'Nora Kowalski', 'Owen Nguyen',
  'Ruby Adeyemi', 'Theo Fischer', 'Maya Romano', 'Felix Park',
].join('\n')

interface ModeDef {
  id: Mode
  label: string
  icon: () => ReactNode
}

const MODES: readonly ModeDef[] = [
  { id: 'wheel', label: 'Wheel', icon: WheelIcon },
  { id: 'vertical', label: 'Vertical', icon: VerticalIcon },
  { id: 'horizontal', label: 'Horizontal', icon: HorizontalIcon },
]

const LARGE_LIST = 250

function usePersistent<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key)
      return s == null ? initial : (JSON.parse(s) as T)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* quota exceeded — keep working in memory */
    }
  }, [key, value])
  return [value, setValue]
}

/** Touch-only swipe/tap recogniser. Returns pointer handlers; `onTap`, `onSwipe(dir)` are optional. */
interface SwipeHandlers {
  onPointerDown: (e: ReactPointerEvent) => void
  onPointerUp: (e: ReactPointerEvent) => void
  onPointerCancel: () => void
}

function useSwipe({ onTap, onSwipe }: { onTap?: () => void; onSwipe?: (dir: Swipe) => void }): SwipeHandlers {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onPointerDown: (e) => {
      start.current = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null
    },
    onPointerUp: (e) => {
      const s = start.current
      start.current = null
      if (!s) return
      const dx = e.clientX - s.x
      const dy = e.clientY - s.y
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)
      if (ax < 12 && ay < 12) onTap?.()
      else if (ay > 56 && ay > ax * 1.4) onSwipe?.(dy < 0 ? 'up' : 'down')
      else if (ax > 56 && ax > ay * 1.4) onSwipe?.(dx < 0 ? 'left' : 'right')
    },
    onPointerCancel: () => {
      start.current = null
    },
  }
}

export default function App() {
  const [text, setText] = usePersistent('drawn:entries', DEFAULT_ENTRIES)
  const [mode, setMode] = usePersistent<Mode>('drawn:mode', 'wheel')
  const [sound, setSound] = usePersistent('drawn:sound', true)
  const [volume, setVolume] = usePersistent('drawn:volume', 0.8)
  const [volOpen, setVolOpen] = useState(false)
  audio.volume = volume
  const [history, setHistory] = usePersistent<WinnerRecord[]>('drawn:history', [])
  const deferredText = useDeferredValue(text)
  const entries = useMemo(() => parseEntries(deferredText), [deferredText])
  const n = entries.length

  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState<WinnerRecord | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerFull, setDrawerFull] = useState(false)
  const [landed, setLanded] = useState<number | null>(null)
  const [helpOpen, setHelpOpen] = useState(false)
  const updates = useUpdates()
  const [updateDismissed, setUpdateDismissed] = useState<string | null>(null)
  // An update is waiting, but the user pressed Later: hint at it on the help button instead.
  const updateWaiting =
    !!updates.state?.version &&
    (updates.state.status === 'available' || updates.state.status === 'ready') &&
    updateDismissed === updates.state.version
  const [cancelled, setCancelled] = useState(false)
  const spinSignal = useRef<CancelSignal | null>(null)
  const redrawPending = useRef(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const stageRef = useRef<StageHandle>(null)
  const readout = useRef<((name: string | null) => void) | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const ticker = useMemo(createTicker, [])
  const fx = useMemo(createFx, [])
  const live = useRef({ entries, sound })
  live.current = { entries, sound }

  const onTick = useCallback(
    (i: number) => {
      readout.current?.(live.current.entries[i] ?? null)
      if (live.current.sound) ticker()
    },
    [ticker],
  )

  const spin = useCallback(async () => {
    if (spinning || !n || !stageRef.current) return
    const list = entries
    const w = secureRandomInt(list.length)
    const reduced = prefersReducedMotion()
    setSpinning(true)
    setWinner(null)
    setLanded(null)
    setCancelled(false)
    ticker.unlock()
    fx.unlock()
    const signal: CancelSignal = { cancelled: false }
    spinSignal.current = signal
    const finished = await stageRef.current.spin(w, { reduced, signal })
    spinSignal.current = null
    if (!finished) {
      setSpinning(false)
      setCancelled(true)
      return
    }
    // Let the winning entry pop on stage before the reveal takes over.
    setLanded(w)
    await new Promise((r) => setTimeout(r, reduced ? 150 : 900))
    setSpinning(false)
    const record: WinnerRecord = { name: list[w] ?? '', index: w, total: list.length, at: Date.now(), draw: history.length + 1 }
    setWinner(record)
    setHistory((h) => [record, ...h].slice(0, 500))
  }, [spinning, n, entries, ticker, fx, history.length, setHistory])

  // The "cancelled" notice is transient: fades after ~3s, then the stage shows "Ready to draw".
  useEffect(() => {
    if (!cancelled) return
    const t = setTimeout(() => setCancelled(false), 3600)
    return () => clearTimeout(t)
  }, [cancelled])

  const resting = !spinning && landed == null && !winner

  const cancelSpin = useCallback(() => {
    if (spinSignal.current) spinSignal.current.cancelled = true
  }, [])

  useEffect(() => {
    setLanded(null)
  }, [entries])

  const closeWinner = useCallback(
    (remove?: boolean) => {
      if (remove && winner && entries[winner.index] === winner.name) {
        setText(entries.filter((_, i) => i !== winner.index).join('\n'))
      }
      setWinner(null)
    },
    [winner, entries, setText],
  )

  const openEditor = useCallback(() => {
    setDrawerFull(true)
    setDrawerOpen(true)
  }, [])

  // "Draw again": optionally the winner leaves the list first, then a new spin starts
  // once the stage has the updated entries (see the effect below).
  const drawAgain = useCallback((remove = true) => {
    if (remove && winner && entries[winner.index] === winner.name) {
      const next = entries.filter((_, i) => i !== winner.index)
      setWinner(null)
      setText(next.join('\n'))
      redrawPending.current = next.length > 0
      return
    }
    spin()
  }, [winner, entries, setText, spin])

  useEffect(() => {
    if (!redrawPending.current) return
    redrawPending.current = false
    spin()
  }, [entries]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      // Read the live signal, not state, so Esc works from the very first frame.
      if (spinSignal.current || spinning) {
        if (e.key === 'Escape') {
          e.preventDefault()
          cancelSpin()
        }
        if (e.code === 'Space') e.preventDefault()
        return
      }
      if (helpOpen && e.key === 'Escape') {
        setHelpOpen(false)
        return
      }
      if (winner) {
        if (e.key === 'Escape') closeWinner(false)
        // A focused button handles its own Space/Enter; otherwise Space draws again.
        else if ((e.code === 'Space' || e.key === 'Enter') && (e.target as HTMLElement).tagName !== 'BUTTON') {
          e.preventDefault()
          drawAgain(true)
        }
        return
      }
      if (drawerOpen) {
        if (e.key === 'Escape') setDrawerOpen(false)
        return
      }
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'BUTTON' || tag === 'SELECT') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault()
        spin()
        return
      }
      const key = e.key.toLowerCase()
      if (key === 'e') {
        e.preventDefault()
        if (n === 0) setDrawerFull(true)
        setDrawerOpen(true)
      } else if (key === 'm') setSound((v) => !v)
      else if (key === '?' || key === 'h') setHelpOpen((v) => !v)
      else {
        const m = MODES[Number(key) - 1]
        if (m) setMode(m.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [spin, drawAgain, spinning, cancelSpin, winner, closeWinner, drawerOpen, helpOpen, setMode, setSound, n])

  useEffect(() => {
    if (drawerOpen) {
      textareaRef.current?.focus({ preventScroll: true })
      return
    }
    const t = setTimeout(() => setDrawerFull(false), 350)
    return () => clearTimeout(t)
  }, [drawerOpen])

  const tools: { label: string; run: () => void; disabled?: boolean }[] = [
    { label: 'Shuffle', run: () => setText(shuffle(entries).join('\n')), disabled: n < 2 },
    { label: 'Sort A–Z', run: () => setText([...entries].sort((a, b) => a.localeCompare(b)).join('\n')), disabled: n < 2 },
    { label: 'Remove duplicates', run: () => setText([...new Set(entries)].join('\n')), disabled: n < 2 },
    { label: 'Import…', run: () => fileRef.current?.click() },
    { label: 'Sample 10k', run: () => setText(sampleEntries(10000).join('\n')) },
    { label: 'Clear', run: () => setText(''), disabled: !text },
  ]

  const onImport = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setText(parseImport(await file.text(), file.name).join('\n'))
  }

  const stageSwipe = useSwipe({
    onTap: () => {
      if (spinning) cancelSpin()
    },
    onSwipe: (dir) => {
      if (drawerOpen || winner || helpOpen) return
      if (dir === 'up') {
        if (!spinning && n > 0) spin()
      }
    },
  })
  const winnerSwipe = useSwipe({
    onSwipe: (dir) => {
      if (dir === 'up') drawAgain(true)
      else if (dir === 'down') closeWinner()
    },
  })
  const drawerSwipe = useSwipe({ onSwipe: (dir) => dir === 'down' && setDrawerOpen(false) })

  return (
    <div className="relative h-dvh overflow-hidden text-base">
      <input ref={fileRef} type="file" accept=".txt,.csv,.tsv,text/plain,text/csv" hidden onChange={onImport} />
      {/* Stage — full bleed, leaves room for the dock */}
      <div className="absolute inset-x-0 top-0 bottom-20 touch-none" {...stageSwipe}>
        {/* At rest (no winner on stage) the stage recedes so nothing reads as "selected". */}
        <div
          className={`absolute inset-0 transition-[opacity,filter,scale] duration-500 ease-out motion-reduce:transition-none ${
            n === 0
              ? 'opacity-0'
              : resting
                ? 'scale-[0.96] opacity-[0.12] blur-[6px]'
                : 'scale-100 opacity-100 blur-none'
          }`}
        >
          {mode === 'wheel' ? (
            <Wheel ref={stageRef} entries={entries} onTick={onTick} landed={landed} />
          ) : (
            <Reel key={mode} ref={stageRef} entries={entries} orientation={mode} onTick={onTick} landed={landed} />
          )}
        </div>
        {resting && n > 0 && (
          <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center px-6">
            {cancelled ? (
              <div key="cancelled" className="animate-fadeout motion-reduce:animate-none">
              <div className="flex animate-pop flex-col items-center text-center motion-reduce:animate-none">
                <span className="grid size-14 place-items-center rounded-full border border-rule bg-surface text-muted">
                  <CloseIcon />
                </span>
                <p className="mt-5 text-[clamp(2.25rem,6vw,4rem)] font-[300] leading-none tracking-[-0.04em]">Draw cancelled</p>
                <p className="mt-3 text-base text-muted">
                  No winner was picked.{' '}
                  <span className="pointer-coarse:hidden">
                    Press <kbd className="mx-0.5 inline-block rounded-md border border-rule border-b-[3px] bg-background px-2 py-px align-baseline font-sans text-xs font-normal leading-5 text-foreground shadow-[0_1px_0_rgb(255_255_255/0.05)_inset]">Space</kbd> to draw again.
                  </span>
                  <span className="hidden pointer-coarse:inline-flex items-center gap-1.5 align-middle"><ArrowIcon /> Swipe up to draw again.</span>
                </p>
              </div>
              </div>
            ) : (
              <div key="ready" className="flex animate-rise flex-col items-center text-center motion-reduce:animate-none">
                <p className="text-[clamp(2.25rem,6vw,4rem)] font-[300] leading-none tracking-[-0.04em]">Ready to draw</p>
                <p className="mt-3 text-base text-muted">
                  {n.toLocaleString()} {n === 1 ? 'entry' : 'entries'} ·{' '}
                  <span className="pointer-coarse:hidden">
                    press <kbd className="mx-0.5 inline-block rounded-md border border-rule border-b-[3px] bg-background px-2 py-px align-baseline font-sans text-xs font-normal leading-5 text-foreground shadow-[0_1px_0_rgb(255_255_255/0.05)_inset]">Space</kbd> to spin
                  </span>
                  <span className="hidden pointer-coarse:inline-flex items-center gap-1.5 align-middle"><ArrowIcon /> swipe up to spin</span>
                </p>
              </div>
            )}
          </div>
        )}
        {n === 0 && (
          <div className="absolute inset-0 z-10 grid place-items-center px-6">
            <div className="flex max-w-xl animate-rise flex-col items-center text-center motion-reduce:animate-none">
              <span className="grid size-14 place-items-center rounded-full border border-rule bg-surface text-muted">
                <ListPlusIcon />
              </span>
              <h2 className="mt-6 text-[clamp(2.25rem,6vw,4rem)] font-[300] leading-none tracking-[-0.04em]">
                Add your entries
              </h2>
              <p className="mt-4 text-base text-muted">
                Paste a list, type one name per line, or import a file. Then spin.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  autoFocus
                  onClick={openEditor}
                  className="flex h-12 items-center gap-3 whitespace-nowrap rounded-full bg-accent pl-7 pr-2.5 text-base font-medium text-on-accent shadow-[0_12px_40px_-10px_color-mix(in_oklab,var(--color-accent)_80%,transparent)] transition-transform active:scale-[0.97]"
                >
                  Add entries
                  <kbd className="rounded-full bg-black/15 px-3 py-1 font-sans text-sm font-normal pointer-coarse:hidden">E</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="h-12 whitespace-nowrap rounded-full border border-rule px-6 text-base transition-colors hover:bg-foreground/5"
                >
                  Import file
                </button>
                <button
                  type="button"
                  onClick={() => setText(sampleEntries(12).join('\n'))}
                  className="h-12 whitespace-nowrap rounded-full border border-rule px-6 text-base text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
                >
                  Try a sample list
                </button>
              </div>
              <p className="mt-6 text-sm text-muted">.txt and .csv files work — one entry per line.</p>
            </div>
          </div>
        )}
      </div>

      {/* Wordmark */}
      <div
        className={`pointer-events-none absolute left-[var(--inset-left,1.5rem)] top-5 flex items-baseline gap-2.5 text-sm tracking-[-0.01em] transition-opacity duration-500 ${
          spinning ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <Wordmark />
        <span aria-hidden className="text-muted">·</span>
        <span className="-ml-0.5 text-muted">
          {n.toLocaleString()} {n === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {mode === 'wheel' && n > LARGE_LIST && !spinning && !winner && (
        <div className="absolute bottom-[5.5rem] left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full border border-rule bg-background/90 py-1.5 pl-4 pr-1.5 text-sm shadow-lg sm:whitespace-nowrap">
          <span className="text-muted">
            Large list<span className="max-sm:hidden"> — names get hard to read on a wheel</span>.
          </span>
          <button type="button" onClick={() => setMode('vertical')} className="h-7 shrink-0 whitespace-nowrap rounded-full bg-foreground px-3 text-background">
            Use carousel
          </button>
        </div>
      )}

      {/* Live readout */}
      <div
        aria-live="off"
        className={`pointer-events-none absolute inset-x-0 bottom-[5.25rem] z-10 flex justify-center px-6 text-sm text-muted transition-opacity duration-300 ${
          spinning ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <Readout hook={readout} />
      </div>

      {/* Dock */}
      <div
        className={`absolute bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 rounded-full border border-rule bg-surface/95 p-1 sm:bottom-5 sm:gap-1 sm:p-1.5 shadow-[0_20px_50px_-20px_rgb(0_0_0/0.5)] transition-opacity duration-500 ${
          winner ? 'pointer-events-none opacity-0' : spinning ? 'opacity-70 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <Tip label="Entries" keys={['E']}>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-expanded={drawerOpen}
          aria-controls="entries-drawer"
          className="flex h-10 items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm text-muted transition-colors hover:bg-foreground/5 hover:text-foreground sm:px-3.5"
        >
          <ListIcon />
          <span className="tabular-nums">{n.toLocaleString()}</span>
        </button>
        </Tip>

        <span className="mx-0.5 h-5 w-px bg-rule sm:mx-1" />

        <div role="radiogroup" aria-label="Display" className="flex">
          {MODES.map(({ id, label, icon: Icon }, idx) => (
            <Tip key={id} label={label} keys={[String(idx + 1)]}>
            <button
              type="button"
              role="radio"
              aria-checked={mode === id}
              aria-label={label}
              disabled={spinning}
              onClick={() => setMode(id)}
              className={`grid size-9 place-items-center rounded-full transition-colors disabled:opacity-50 sm:size-10 ${
                mode === id ? 'bg-foreground text-background' : 'text-muted hover:bg-foreground/5 hover:text-foreground'
              }`}
            >
              <Icon />
            </button>
            </Tip>
          ))}
        </div>

        <span className="mx-0.5 h-5 w-px bg-rule sm:mx-1" />

        <div
          className="group/vol relative"
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setVolOpen(false)
          }}
        >
          <div
            className={`absolute bottom-full left-1/2 z-10 -translate-x-1/2 pb-3 transition-[opacity,translate] duration-150 group-focus-within/vol:pointer-events-auto group-focus-within/vol:translate-y-0 group-focus-within/vol:opacity-100 pointer-fine:group-hover/vol:pointer-events-auto pointer-fine:group-hover/vol:translate-y-0 pointer-fine:group-hover/vol:opacity-100 ${
              volOpen ? 'pointer-events-auto translate-y-0 opacity-100' : 'pointer-events-none translate-y-1 opacity-0'
            }`}
          >
            <div className="flex items-center gap-2.5 rounded-full border border-rule bg-background/95 py-1.5 pl-1.5 pr-4 shadow-lg">
              <button
                type="button"
                onClick={() => setSound((s) => !s)}
                aria-pressed={sound}
                aria-label={sound ? 'Mute sounds' : 'Unmute sounds'}
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                <SoundIcon on={sound && volume > 0} />
              </button>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(volume * 100)}
                onChange={(e) => {
                  setVolume(Number(e.target.value) / 100)
                  setSound(true)
                }}
                aria-label="Volume"
                className="h-1 w-28 cursor-pointer accent-accent"
              />
              <span className="w-8 text-right text-xs tabular-nums text-muted">{sound ? Math.round(volume * 100) : 0}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => (window.matchMedia('(pointer: coarse)').matches ? setVolOpen((v) => !v) : setSound((s) => !s))}
            aria-label={sound ? 'Sound on — volume' : 'Sound off — volume'}
            className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-foreground/5 hover:text-foreground sm:size-10"
          >
            <SoundIcon on={sound && volume > 0} />
          </button>
        </div>

        <Tip label="Shortcuts" keys={['?']} className="max-sm:hidden">
          <button
            type="button"
            onClick={() => setHelpOpen((v) => !v)}
            aria-expanded={helpOpen}
            aria-controls="help-popover"
            aria-label={updateWaiting ? 'Keyboard shortcuts. An update is waiting.' : 'Keyboard shortcuts'}
            className={`relative grid size-10 place-items-center rounded-full transition-colors hover:bg-foreground/5 hover:text-foreground ${
              helpOpen ? 'bg-foreground/5 text-foreground' : 'text-muted'
            }`}
          >
            <HelpIcon />
            {updateWaiting && (
              <span aria-hidden className="absolute right-2 top-2 size-2 rounded-full bg-accent ring-2 ring-surface" />
            )}
          </button>
        </Tip>

        <button
          type="button"
          onClick={spinning ? cancelSpin : spin}
          disabled={!spinning && !n}
          className={`ml-0.5 flex h-10 items-center gap-2.5 whitespace-nowrap rounded-full px-5 text-[0.9375rem] font-medium sm:ml-1 sm:pr-2 transition-[transform,opacity,background-color,color] active:scale-[0.97] disabled:opacity-50 ${
            spinning ? 'bg-foreground text-background' : 'bg-accent text-on-accent'
          }`}
        >
          {spinning ? 'Stop' : 'Spin'}
          <kbd
            className={`hidden rounded-full px-2 py-0.5 font-sans text-xs font-normal sm:inline ${spinning ? 'bg-background/15' : 'bg-black/10'}`}
          >
            {spinning ? 'Esc' : 'Space'}
          </kbd>
        </button>
      </div>

      {!winner && <UpdateBanner updates={updates} dismissed={updateDismissed} onDismiss={setUpdateDismissed} />}

      {helpOpen && !winner && <HelpPopover onClose={() => setHelpOpen(false)} updates={updates} />}

      {winner && (
        <WinnerReveal
          winner={winner}
          onClose={closeWinner}
          onDrawAgain={drawAgain}
          swipe={winnerSwipe}
          fx={sound ? fx : null}
        />
      )}

      {/* Entries drawer */}
      <div
        onClick={() => setDrawerOpen(false)}
        className={`absolute inset-0 z-40 bg-black/30 transition-opacity duration-300 ${
          drawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
        aria-hidden
      />
      <aside
        id="entries-drawer"
        aria-label="Entries"
        inert={!drawerOpen}
        className={`absolute bottom-3 right-3 top-[max(0.75rem,var(--titlebar-h,0px))] z-50 flex flex-col rounded-[22px] border border-rule bg-surface shadow-[0_30px_80px_-20px_rgb(0_0_0/0.55)] transition-[transform,opacity,width] duration-300 ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:transition-none ${
          drawerFull ? 'w-[calc(100%-1.5rem)]' : 'w-[min(24rem,calc(100%-1.5rem))]'
        } ${drawerOpen ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-8 opacity-0'}`}
      >
        <div {...drawerSwipe} className="flex h-14 shrink-0 touch-none items-center justify-between pl-5 pr-2.5">
          <div className="flex items-baseline gap-2">
            <h2 className="text-[0.9375rem] font-medium">Entries</h2>
            <span className="text-sm tabular-nums text-muted">{n.toLocaleString()}</span>
          </div>
          <div className="flex shrink-0 items-center">
            <button
              type="button"
              onClick={() => setDrawerFull((v) => !v)}
              aria-label={drawerFull ? 'Shrink editor' : 'Expand editor to full screen'}
              aria-pressed={drawerFull}
              title={drawerFull ? 'Shrink' : 'Full screen'}
              className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              {drawerFull ? <CollapseIcon /> : <ExpandIcon />}
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close entries"
              className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <section className={`flex min-h-0 w-full flex-1 flex-col px-5 ${drawerFull ? 'mx-auto max-w-3xl' : ''}`}>
          <p className="text-xs text-muted">One per line. Repeat a name to give it extra tickets.</p>
          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={spinning}
            spellCheck={false}
            placeholder={'Paste or type names…\nOne per line'}
            aria-label="Entries, one per line"
            className={`mt-3 min-h-24 flex-1 resize-none rounded-xl border border-rule bg-background outline-none transition-colors placeholder:text-muted/70 focus:border-foreground/40 read-only:opacity-60 ${
              drawerFull ? 'px-5 py-4 text-[1.0625rem] leading-7' : 'px-3.5 py-3 text-[0.9375rem] leading-6'
            }`}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {tools.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={t.run}
                disabled={t.disabled || spinning}
                className={`rounded-full border border-rule transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:pointer-events-none disabled:opacity-40 ${
                  drawerFull ? 'h-8 px-3.5 text-sm' : 'h-7 px-2.5 text-[0.8125rem]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-4 flex max-h-44 min-h-0 shrink-0 flex-col border-t border-rule pb-4 pt-4">
          <div className={`flex min-h-0 w-full flex-1 flex-col px-5 ${drawerFull ? 'mx-auto max-w-3xl' : ''}`}>
          <div className="flex items-baseline justify-between">
            <h2 className="text-sm font-medium">Winners</h2>
            {history.length > 0 && (
              <button type="button" onClick={() => setHistory([])} className="text-xs text-muted hover:text-foreground">
                Clear
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="mt-2 text-sm text-muted">No draws yet.</p>
          ) : (
            <ol className="-mx-2 mt-2 min-h-0 overflow-auto">
              {history.map((h, i) => (
                <li
                  key={h.at}
                  className={`flex items-baseline gap-3 rounded-lg px-2 py-1 text-sm ${
                    i === 0 ? 'animate-pop bg-accent/15 motion-reduce:animate-none' : ''
                  }`}
                >
                  <span className="w-6 shrink-0 font-mono text-xs tabular-nums text-muted">
                    {String(h.draw).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{h.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {new Date(h.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </li>
              ))}
            </ol>
          )}
          </div>
        </section>
      </aside>
    </div>
  )
}

function Readout({ hook }: { hook: RefObject<((name: string | null) => void) | null> }) {
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    hook.current = setName
    return () => {
      hook.current = null
    }
  }, [hook])
  return (
    <span className="min-w-0 truncate">
      Passing <span className="text-foreground">{name ?? '…'}</span>
    </span>
  )
}

/** Scale the winner's name down as it gets longer so it always fits on screen. */
function winnerSize(name: string): string {
  const len = name.length
  if (len <= 12) return 'text-[clamp(3rem,12vw,9rem)] leading-[0.95] tracking-[-0.055em]'
  if (len <= 28) return 'text-[clamp(2.5rem,8vw,6rem)] leading-[1] tracking-[-0.05em]'
  if (len <= 70) return 'text-[clamp(1.75rem,4.5vw,3.25rem)] leading-[1.1] tracking-[-0.035em]'
  return 'text-[clamp(1.25rem,2.8vw,1.875rem)] leading-[1.25] tracking-[-0.02em]'
}

interface WinnerRevealProps {
  winner: WinnerRecord
  onClose: (remove?: boolean) => void
  onDrawAgain: (remove: boolean) => void
  swipe: SwipeHandlers
  fx: Fx | null
}

function WinnerReveal({ winner, onClose, onDrawAgain, swipe, fx }: WinnerRevealProps) {
  const [confirmKeep, setConfirmKeep] = useState(false)
  useEffect(() => {
    fx?.fanfare()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-name"
      {...swipe}
      className="absolute inset-0 z-20 touch-none grid animate-fade place-items-center overflow-hidden bg-background/95 motion-reduce:animate-none"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[min(60rem,140vw)] -translate-x-1/2 -translate-y-1/2 animate-glow rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--color-accent)_30%,transparent),transparent)] motion-reduce:animate-none"
      />
      <span className="pointer-events-none absolute left-1/2 top-1/2 size-[36rem] -translate-x-1/2 -translate-y-1/2 animate-burst rounded-full border border-accent motion-reduce:hidden" />
      <span className="pointer-events-none absolute left-1/2 top-1/2 size-[36rem] -translate-x-1/2 -translate-y-1/2 animate-burst rounded-full border border-accent/60 [animation-delay:180ms] motion-reduce:hidden" />
      <Celebration fx={fx} />
      {confirmKeep && (
        <div
          role="presentation"
          className="absolute inset-0 z-10 grid place-items-center bg-black/70 px-6"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.nativeEvent.stopPropagation()
              setConfirmKeep(false)
            }
          }}
        >
          <div role="alertdialog" aria-modal="true" aria-labelledby="keep-title" className="w-full max-w-sm animate-pop rounded-3xl border border-rule bg-surface p-6 text-center shadow-[0_30px_80px_-20px_rgb(0_0_0/0.6)] motion-reduce:animate-none">
            <h3 id="keep-title" className="line-clamp-3 text-xl font-medium tracking-tight [overflow-wrap:anywhere]">Keep {winner.name} in the list?</h3>
            <p className="mt-2 line-clamp-3 text-sm text-muted [overflow-wrap:anywhere]">{winner.name} could win again on the next draw.</p>
            <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
              <button
                type="button"
                autoFocus
                onClick={() => onDrawAgain(false)}
                className="h-11 shrink-0 sm:flex-1 whitespace-nowrap rounded-full bg-accent px-5 font-medium text-on-accent transition-transform active:scale-[0.97]"
              >
                Keep &amp; draw again
              </button>
              <button
                type="button"
                onClick={() => setConfirmKeep(false)}
                className="h-11 shrink-0 sm:flex-1 whitespace-nowrap rounded-full border border-rule px-5 transition-colors hover:bg-foreground/5"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="relative max-h-full w-full max-w-5xl overflow-y-auto overscroll-contain px-6 py-8 text-center sm:px-10">
        <p className="inline-flex animate-pop items-center gap-2.5 rounded-full bg-accent px-5 py-2 text-sm font-medium uppercase tracking-[0.22em] shadow-[0_0_50px_-5px_color-mix(in_oklab,var(--color-accent)_70%,transparent)] text-on-accent motion-reduce:animate-none">
          <TrophyIcon />
          Winner · Draw {String(winner.draw).padStart(2, '0')}
        </p>
        <h2
          id="winner-name"
          title={winner.name}
          className={`mt-8 animate-winner line-clamp-4 [overflow-wrap:anywhere] font-[400] [animation-delay:120ms] motion-reduce:animate-none ${winnerSize(winner.name)}`}
        >
          <span className="[text-shadow:0_0_28px_color-mix(in_oklab,var(--color-accent)_45%,transparent)]">{winner.name}</span>
        </h2>
        <p className="mt-6 animate-rise text-base tabular-nums text-muted [animation-delay:480ms] motion-reduce:animate-none">
          Ticket #{(winner.index + 1).toLocaleString()} of {winner.total.toLocaleString()}
        </p>
        <div className="mx-auto mt-10 flex w-full max-w-xs animate-rise flex-col gap-2 [animation-delay:600ms] motion-reduce:animate-none sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center">
          <button
            type="button"
            autoFocus
            onClick={() => onDrawAgain(true)}
            className="flex h-12 items-center justify-center gap-3 whitespace-nowrap rounded-full bg-accent px-6 text-base font-medium text-on-accent sm:pr-2.5 shadow-[0_12px_40px_-10px_color-mix(in_oklab,var(--color-accent)_80%,transparent)] transition-transform active:scale-[0.97]"
          >
            <MinusIcon />
            Remove &amp; draw again
            <kbd className="animate-nudge rounded-full bg-black/15 px-3 py-1 pointer-coarse:hidden font-sans text-sm font-normal motion-reduce:animate-none">
              Space
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setConfirmKeep(true)}
            className="h-12 whitespace-nowrap rounded-full border border-rule px-6 text-base transition-colors hover:bg-foreground/5"
          >
            Keep &amp; draw again
          </button>
          <button
            type="button"
            onClick={() => onClose(false)}
            className="flex h-12 items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-rule px-6 text-base transition-colors hover:bg-foreground/5 sm:pr-3"
          >
            Close
            <kbd className="rounded-full bg-foreground/10 px-2.5 py-0.5 font-sans text-xs font-normal text-muted pointer-coarse:hidden">Esc</kbd>
          </button>
        </div>
        <p className="mt-6 animate-rise text-sm text-muted pointer-coarse:hidden [animation-delay:800ms] motion-reduce:animate-none">
          <span className="pointer-coarse:hidden">
            <kbd className="mr-0.5 inline-block rounded-md border border-rule border-b-[3px] bg-surface px-2 py-px align-baseline font-sans text-xs leading-5 text-foreground shadow-[0_1px_0_rgb(255_255_255/0.04)_inset]">
              Space
            </kbd>{' '}
            removes
          </span>{' '}
          the winner from the list and draws again.
          <span className="pointer-coarse:hidden"> Close keeps them.</span>
        </p>
      </div>
    </div>
  )
}

function WheelIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M8 1.75v12.5M1.75 8h12.5M3.6 3.6l8.8 8.8M12.4 3.6l-8.8 8.8" />
    </svg>
  )
}
function VerticalIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <rect x="2" y="6" width="12" height="4" rx="1.2" />
      <path d="M4 2.75h8M4 13.25h8" />
    </svg>
  )
}
function HorizontalIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.3" aria-hidden>
      <rect x="6" y="2" width="4" height="12" rx="1.2" />
      <path d="M2.75 4v8M13.25 4v8" />
    </svg>
  )
}
function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
      <path d="M3.5 7.5h3l4-3.5v12l-4-3.5h-3z" strokeLinejoin="round" />
      {on ? <path d="M13.5 7.2a4 4 0 0 1 0 5.6M15.6 5a7 7 0 0 1 0 10" /> : <path d="m13.5 8 4 4m0-4-4 4" />}
    </svg>
  )
}
function ListIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden>
      <path d="M5.5 4h8M5.5 8h8M5.5 12h8" />
      <circle cx="2.5" cy="4" r=".6" fill="currentColor" />
      <circle cx="2.5" cy="8" r=".6" fill="currentColor" />
      <circle cx="2.5" cy="12" r=".6" fill="currentColor" />
    </svg>
  )
}
function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden>
      <path d="m4 4 8 8m0-8-8 8" />
    </svg>
  )
}
function TrophyIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden>
      <path d="M4.5 2.5h7v3.5a3.5 3.5 0 0 1-7 0z" />
      <path d="M4.5 4H2.5a2 2 0 0 0 2 2.5M11.5 4h2a2 2 0 0 1-2 2.5M8 9.5v3M5.5 13.5h5" strokeLinecap="round" />
    </svg>
  )
}

function Tip({
  label,
  keys = [],
  className = '',
  children,
}: {
  label: string
  keys?: readonly string[]
  className?: string
  children: ReactNode
}) {
  return (
    <span className={`group/tip relative flex ${className}`}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 mb-3 flex pointer-coarse:hidden -translate-x-1/2 translate-y-1 items-center gap-2 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1.5 text-xs text-background opacity-0 shadow-lg transition-[opacity,translate] delay-0 duration-150 group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-hover/tip:delay-300 group-has-[:focus-visible]/tip:translate-y-0 group-has-[:focus-visible]/tip:opacity-100"
      >
        {label}
        {keys.map((k) => (
          <kbd key={k} className="inline-block min-w-5 rounded-[5px] border border-background/25 border-b-2 bg-background/10 px-1.5 text-center font-sans text-[0.6875rem] leading-4">
            {k}
          </kbd>
        ))}
      </span>
    </span>
  )
}

const SHORTCUTS: readonly (readonly [string, readonly string[]])[] = [
  ['Spin', ['Space']],
  ['Stop spin', ['Esc']],
  ['Entries', ['E']],
  ['Wheel · Vertical · Horizontal', ['1', '2', '3']],
  ['Mute / unmute', ['M']],
  ['Close panel or dialog', ['Esc']],
  ['Show shortcuts', ['?']],
]

function HelpPopover({ onClose, updates }: { onClose: () => void; updates: UpdatesHandle }) {
  return (
    <>
      <div className="absolute inset-0 z-30" onClick={onClose} aria-hidden />
      <div
        id="help-popover"
        role="dialog"
        aria-label="Keyboard shortcuts"
        className="absolute bottom-[5.75rem] left-1/2 z-40 w-[min(20rem,calc(100%-2rem))] -translate-x-1/2 animate-rise rounded-2xl border border-rule bg-surface p-4 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.55)] motion-reduce:animate-none"
      >
        <p className="text-xs uppercase tracking-[0.16em] text-muted">Shortcuts</p>
        <ul className="mt-3 space-y-2">
          {SHORTCUTS.map(([label, keys]) => (
            <li key={label} className="flex items-center justify-between gap-4 text-sm">
              <span>{label}</span>
              <span className="flex gap-1">
                {keys.map((k) => (
                  <kbd
                    key={k}
                    className="inline-block min-w-7 rounded-md border border-rule border-b-[3px] bg-background px-2 py-px text-center font-sans text-xs font-normal leading-5 text-foreground shadow-[0_1px_0_rgb(255_255_255/0.05)_inset]"
                  >
                    {k}
                  </kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
        <UpdatesSection updates={updates} />
      </div>
    </>
  )
}

const UPDATE_BTN =
  'rounded-full border border-rule px-3 py-1 text-xs text-foreground transition-colors hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-accent'

/** Desktop only: the updater bridge and its live state. Both are null on the web. */
function useUpdates() {
  const bridge = window.drawnDesktop?.updates
  const [state, setState] = useState<UpdateState | null>(null)

  useEffect(() => {
    if (!bridge) return
    let live = true
    void bridge.get().then((s) => live && setState(s))
    const off = bridge.onState((s) => live && setState(s))
    return () => {
      live = false
      off()
    }
  }, [bridge])

  return { bridge, state, setState }
}

type UpdatesHandle = ReturnType<typeof useUpdates>

/** Desktop only: asks whether to update when a new version is found. Renders nothing on the web. */
function UpdateBanner({
  updates: { bridge, state },
  dismissed,
  onDismiss: setDismissed,
}: {
  updates: UpdatesHandle
  dismissed: string | null
  onDismiss: (version: string) => void
}) {
  const [asked, setAsked] = useState(false)

  if (!bridge || !state?.version || dismissed === state.version) return null
  const { status, version, percent } = state
  // Downloading is only worth announcing when the user asked for it; automatic downloads stay quiet.
  const visible = status === 'available' || status === 'ready' || (status === 'downloading' && asked)
  if (!visible) return null

  const primary = 'rounded-full bg-accent px-3.5 py-1 text-sm font-medium text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent'
  return (
    <div
      role="status"
      className="absolute left-1/2 top-14 z-20 flex max-w-[calc(100%-2rem)] -translate-x-1/2 animate-rise items-center gap-3 rounded-full border border-rule bg-surface py-1.5 pl-4 pr-1.5 text-sm shadow-[0_16px_40px_-16px_rgb(0_0_0/0.5)] motion-reduce:animate-none"
    >
      <span>
        {status === 'available'
          ? `Version ${version} is available. Update now?`
          : status === 'ready'
            ? `Version ${version} is ready.`
            : `Downloading ${version}… ${Math.round(percent ?? 0)}%`}
      </span>
      {status === 'available' && (
        <>
          <button
            type="button"
            className={primary}
            onClick={() => {
              setAsked(true)
              void bridge.download()
            }}
          >
            Update
          </button>
          <button type="button" className="rounded-full px-2.5 py-1 text-muted hover:text-foreground" onClick={() => setDismissed(version)}>
            Later
          </button>
        </>
      )}
      {status === 'ready' && (
        <>
          <button type="button" className={primary} onClick={() => void bridge.install()}>
            Restart
          </button>
          <button type="button" className="rounded-full px-2.5 py-1 text-muted hover:text-foreground" onClick={() => setDismissed(version)}>
            Later
          </button>
        </>
      )}
    </div>
  )
}

/** Desktop only: choose between automatic updates and none, and check by hand. Renders nothing on the web. */
function UpdatesSection({ updates: { bridge, state, setState } }: { updates: UpdatesHandle }) {

  if (!bridge || !state) return null
  const { mode, status, current, version, percent } = state

  const line =
    status === 'checking' ? 'Checking for updates…'
    : status === 'available' ? `Version ${version ?? ''} is available`
    : status === 'downloading' ? `Downloading ${version ?? ''}… ${Math.round(percent ?? 0)}%`
    : status === 'ready' ? `Version ${version ?? ''} is ready to install`
    : status === 'error' ? 'Couldn’t check for updates'
    : status === 'dev' ? `Development build · v${current}`
    : status === 'uptodate' ? `You’re up to date · v${current}`
    : `Version ${current}`

  return (
    <div className="mt-4 border-t border-rule pt-4">
      <p className="text-xs uppercase tracking-[0.16em] text-muted">Updates</p>
      <div role="radiogroup" aria-label="Updates" className="mt-3 grid grid-cols-2 rounded-full border border-rule p-0.5 text-sm">
        {(
          [
            ['auto', 'Automatic'],
            ['off', 'Off'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            onClick={() => void bridge.setMode(value).then((s) => s && setState(s))}
            className={`rounded-full px-3 py-1 transition-colors focus-visible:outline-2 focus-visible:outline-accent ${
              mode === value ? 'bg-foreground text-background' : 'text-muted hover:text-foreground'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {status !== 'dev' && (
        <p className="mt-2 text-xs text-muted">
          {mode === 'auto' ? 'Updates download in the background and install when you quit.' : 'Drawn never checks on its own.'}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-sm" aria-live="polite">
          {line}
        </span>
        {status === 'available' ? (
          <button type="button" className={UPDATE_BTN} onClick={() => void bridge.download()}>
            Download
          </button>
        ) : status === 'ready' ? (
          <button type="button" className={UPDATE_BTN} onClick={() => void bridge.install()}>
            Restart
          </button>
        ) : status === 'checking' || status === 'downloading' || status === 'dev' ? null : (
          <button type="button" className={UPDATE_BTN} onClick={() => void bridge.check()}>
            Check now
          </button>
        )}
      </div>
    </div>
  )
}

function HelpIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-[1.125rem]" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden>
      <circle cx="10" cy="10" r="7.25" />
      <path d="M8 8a2 2 0 1 1 2.8 1.83c-.5.22-.8.7-.8 1.24V11.5" />
      <circle cx="10" cy="14" r=".4" fill="currentColor" />
    </svg>
  )
}
function ArrowIcon({ down }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 16 16" className={`size-4 ${down ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />
    </svg>
  )
}

function MinusIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
      <circle cx="8" cy="8" r="6.25" />
      <path d="M5 8h6" />
    </svg>
  )
}
function ExpandIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" />
    </svg>
  )
}
function CollapseIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M13.5 6.5h-4v-4M2.5 9.5h4v4M9.5 6.5 14 2M6.5 9.5 2 14" />
    </svg>
  )
}
function ListPlusIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden>
      <path d="M3 5h9M3 10h6M3 15h8M15 11v6M12 14h6" />
    </svg>
  )
}
