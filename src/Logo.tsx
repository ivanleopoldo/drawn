// The Drawn mark: a lowercase "d" whose bowl is a wheel (hub included) and whose stem is the
// pointer's post — one slice lit in the accent colour, the entry that got drawn.
// Paired with "rawn" it reads as one word.
export function LogoMark({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="4 4 52 56" className={className} aria-hidden>
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M46 38A20 20 0 1 1 6 38A20 20 0 1 1 46 38ZM31 38A5 5 0 1 0 21 38A5 5 0 1 0 31 38Z"
      />
      <rect fill="currentColor" x="44" y="6" width="10" height="52" rx="5" />
      <path fill="var(--color-accent)" d="M26 18A20 20 0 0 1 43.32 28L30.33 35.5A5 5 0 0 0 26 33Z" />
    </svg>
  )
}

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Drawn"
      className={`inline-flex items-baseline text-[1.375rem] font-[350] leading-none tracking-[-0.035em] ${className}`}
    >
      <LogoMark className="mr-[0.06em] h-[0.76em] w-auto translate-y-[0.03em] self-baseline" />
      <span aria-hidden>rawn</span>
    </span>
  )
}
