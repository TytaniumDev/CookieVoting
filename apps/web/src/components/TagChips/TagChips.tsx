import { useEffect, useRef } from 'react'

export interface TagChip {
  id: string
  name: string
  /** How many cookies on the current plate are tagged with this artist or category. */
  count: number
}

export interface TagChipsProps {
  /** Names the row for screen readers: "Artists" or "Categories". */
  label: string
  /**
   * Bakers are round cranberry chips; categories are rounded-square pine ones, so the two
   * rows never look alike.
   */
  tone: 'baker' | 'category'
  chips: readonly TagChip[]
  /** What the next tap on the plate is tagged with, or null when nothing is next. */
  active: string | null
  /** Tapping a chip makes it next, e.g. to skip a baker who didn't enter. */
  onSelect: (id: string) => void
  className?: string
}

const tones = {
  baker: {
    shape: 'rounded-full px-4',
    active: 'border-primary bg-primary text-on-primary ring-4 ring-primary-subtle',
  },
  category: {
    shape: 'rounded-control px-3.5',
    active: 'border-secondary bg-secondary text-on-secondary ring-4 ring-secondary-subtle',
  },
}

/**
 * The event's bakers, or its categories, as one row of chips over the plate: the
 * highlighted chip is what the admin's next tap on a cookie is tagged with, and a tick
 * (with a count past one) shows what's already on this plate. Like `Stepper`, the row
 * never wraps: it scrolls sideways, edge to edge, only when it doesn't fit, keeping the
 * highlighted chip in view.
 */
export function TagChips({ label, tone, chips, active, onSelect, className = '' }: TagChipsProps) {
  const row = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = row.current
    const current = el?.querySelector<HTMLElement>('[data-active]')
    if (!el || !current) return
    const start = current.offsetLeft - el.scrollLeft
    const end = start + current.offsetWidth
    const gutter = parseFloat(getComputedStyle(el).paddingLeft)
    if (start < gutter || end > el.clientWidth - gutter) {
      el.scrollTo({ left: current.offsetLeft - gutter, behavior: 'smooth' })
    }
  }, [active])

  return (
    <div
      ref={row}
      role="group"
      aria-label={label}
      className={`relative -mx-(--gutter) overflow-x-auto overflow-y-hidden px-(--gutter) py-1 ${className}`}
    >
      <ul className="flex w-max gap-2">
        {chips.map((chip) => {
          const isActive = chip.id === active
          return (
            <li key={chip.id}>
              <button
                type="button"
                aria-pressed={isActive}
                data-active={isActive || undefined}
                onClick={() => onSelect(chip.id)}
                className={`flex min-h-11 items-center gap-1.5 border-2 font-bold transition-colors ${tones[tone].shape} ${
                  isActive
                    ? tones[tone].active
                    : chip.count > 0
                      ? 'border-success bg-surface text-ink hover:bg-surface-muted'
                      : 'border-border bg-surface text-ink-muted hover:bg-surface-muted'
                }`}
              >
                {chip.count > 0 && <span aria-hidden="true">✓</span>}
                {chip.name}
                {chip.count > 1 && (
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-success-subtle px-1.5 text-sm text-on-success-subtle"
                  >
                    ×{chip.count}
                  </span>
                )}
                <span className="sr-only">
                  {chip.count === 0
                    ? '(no cookie yet)'
                    : `(${chip.count} ${chip.count === 1 ? 'cookie' : 'cookies'})`}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
