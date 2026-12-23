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
