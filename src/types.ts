import type { CancelSignal } from './lib'

export type Mode = 'wheel' | 'vertical' | 'horizontal'

export interface SpinOptions {
  reduced: boolean
  signal: CancelSignal
}

/** Imperative handle shared by the wheel and both carousels. Resolves `true` when the spin finished. */
export interface StageHandle {
  spin: (winner: number, opts: SpinOptions) => Promise<boolean>
}

export interface WinnerRecord {
  name: string
  index: number
  total: number
  at: number
  draw: number
}

export type Swipe = 'up' | 'down' | 'left' | 'right'

/** Desktop (Electron) auto-update state. The bridge only exists in the desktop app; see electron/preload.cjs. */
export type UpdateMode = 'auto' | 'off'
export type UpdateStatus = 'idle' | 'checking' | 'uptodate' | 'available' | 'downloading' | 'ready' | 'error' | 'dev'

export interface UpdateState {
  mode: UpdateMode
  status: UpdateStatus
  /** Installed version. */
  current: string
  /** Version that is available, downloading or ready. */
  version?: string
  /** Download progress, 0 to 100. */
  percent?: number
}

export interface DesktopBridge {
  updates: {
    /** Status `dev` in an unpackaged run: the choice can be made but nothing is ever checked. */
    get: () => Promise<UpdateState | null>
    setMode: (mode: UpdateMode) => Promise<UpdateState | null>
    check: () => Promise<void>
    download: () => Promise<void>
    install: () => Promise<void>
    onState: (cb: (state: UpdateState) => void) => () => void
  }
}

declare global {
  interface Window {
    drawnDesktop?: DesktopBridge
  }
}
