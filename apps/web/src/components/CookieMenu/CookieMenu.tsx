import { useEffect, useId, useRef, useState } from 'react'

export interface CookieMenuOption {
  id: string
  name: string
  /**
   * How many other cookies already have this pick, e.g. the categories the chosen baker
   * already has a cookie in. Shown as a tick (and ×N past one), like the chips.
   */
  count?: number
}

export interface CookieMenuChoice {
  /** The question this list answers, e.g. "Who made it?"; shown when there are two. */
  question: string
  options: readonly CookieMenuOption[]
  /** The cookie's current pick, marked in the list, or null when it has none. */
  value: string | null
  onChange: (id: string) => void
  /** Shown instead of an empty list, e.g. "Add artists to the event first." */
  empty: string
  /**
   * Artists are cranberry like their chips; categories are pine like theirs; an imported
   * photo's labels (which number or letter is written by the cookie) are gold.
   */
  tone: 'baker' | 'category' | 'label'
  /** Explains the ticks under the question, e.g. "✓ Aaron has one already". */
  caption?: string
}

export interface CookieMenuProps {
  /** Names the cookie, e.g. "This cookie". */
  title: string
  /** The menu's heading and name: what it asks, e.g. "Who made this cookie?". */
  heading: string
  /**
   * One list per thing to pick: its baker, its category, or both on a mixed photo. With
   * two, they're asked one after the other: the first without a pick (else the last) is
   * open, and the ones answered before it fold into a row with Change.
   */
  choices: readonly CookieMenuChoice[]
  onDelete: () => void
  /** Escape, or a press anywhere outside the menu. */
  onClose: () => void
  className?: string
}

const marked = {
  baker: 'bg-primary-subtle text-on-primary-subtle',
  category: 'bg-secondary-subtle text-on-secondary-subtle',
  label: 'bg-accent-subtle text-ink',
}

/**
 * A cookie's menu on the plate: who made it and which category it's in (whichever the
 * photo still asks for), each with the current pick marked, and Delete. Picking retags
 * the cookie. With both, it asks one at a time, baker first (owner decision, 2026-12-13).
 * Focus starts on the open list's current pick (or its first option) so keyboard users
 * can pick straight away.
 */
export function CookieMenu({
  title,
  heading,
  choices,
  onDelete,
  onClose,
  className = '',
}: CookieMenuProps) {
  const id = useId()
  const panel = useRef<HTMLDivElement>(null)
  const latestClose = useRef(onClose)
  useEffect(() => {
    latestClose.current = onClose
  })
  // The list the admin chose to change, until they pick from it.
  const [changing, setChanging] = useState<number | null>(null)
  const unanswered = choices.findIndex((c) => c.value === null)
  const open = changing ?? (unanswered === -1 ? choices.length - 1 : unanswered)

  useEffect(() => {
    const el = panel.current
    const first =
      el?.querySelector<HTMLElement>('ul [aria-pressed="true"]') ?? el?.querySelector('ul button')
    first?.focus({ preventScroll: true })
  }, [open])

  useEffect(() => {
    const el = panel.current
    const onPointerDown = (e: PointerEvent) => {
      if (el && !el.contains(e.target as Node)) latestClose.current()
    }
    // Capture, so a press that starts a drag on the plate still closes the menu first.
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  return (
    <div
      ref={panel}
      role="dialog"
      aria-labelledby={`${id}-title`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      className={`w-56 rounded-control border border-border bg-surface py-1 shadow-raised ${className}`}
    >
      <p id={`${id}-title`} className="px-3 pt-1 pb-1 text-sm font-bold text-ink-muted">
        {heading}
      </p>
      <div className="max-h-72 overflow-y-auto">
        {choices.map((choice, index) => {
          const divider = index > 0 ? 'mt-1 border-t border-border pt-1' : ''
          if (index !== open) {
            const pick = choice.options.find((o) => o.id === choice.value)
            // Not reached yet: asked once the one before is answered.
            if (!pick) return null
            return (
              <div
                key={choice.question}
                className={`flex items-center justify-between gap-2 pl-3 ${divider}`}
              >
                <p className="min-w-0 text-sm">
                  <span className="block text-xs font-extrabold text-ink-muted">
                    {choice.question}
                  </span>
                  <span className="font-bold">{pick.name}</span>
                </p>
                <button
                  type="button"
                  aria-label={`Change: ${choice.question} (${pick.name})`}
                  onClick={() => setChanging(index)}
                  className="min-h-11 shrink-0 px-3 font-bold text-ink-muted underline hover:text-ink"
                >
                  Change
                </button>
              </div>
            )
          }
          return (
            <div
              key={choice.question}
              role="group"
              aria-label={choice.question}
              className={divider}
            >
              {choices.length > 1 && (
                <p className="px-3 pt-1 text-xs font-extrabold text-ink-muted">{choice.question}</p>
              )}
              {choice.caption && choice.options.some((o) => (o.count ?? 0) > 0) && (
                <p className="px-3 text-xs text-ink-muted">{choice.caption}</p>
              )}
              {choice.options.length === 0 ? (
                <p className="px-3 py-2 text-ink-muted">{choice.empty}</p>
              ) : (
                <ul>
                  {choice.options.map((option) => {
                    const current = option.id === choice.value
                    const count = option.count ?? 0
                    return (
                      <li key={option.id}>
                        <button
                          type="button"
                          aria-pressed={current}
                          onClick={() => {
                            setChanging(null)
                            choice.onChange(option.id)
                          }}
                          className={`flex min-h-11 w-full items-center gap-1.5 px-3 text-left font-bold ${
                            current ? marked[choice.tone] : 'hover:bg-surface-muted'
                          }`}
                        >
                          {count > 0 && (
                            <span aria-hidden="true" className="text-success">
                              ✓
                            </span>
                          )}
                          {option.name}
                          {count > 1 && (
                            <span
                              aria-hidden="true"
                              className="rounded-full bg-success-subtle px-1.5 text-sm text-on-success-subtle"
                            >
                              ×{count}
                            </span>
                          )}
                          {count > 0 && <span className="sr-only">({count} already)</span>}
                          {current && (
                            <span aria-hidden="true" className="ml-auto">
                              ✓
                            </span>
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          )
        })}
      </div>
      <div className="mt-1 border-t border-border pt-1">
        <button
          type="button"
          onClick={onDelete}
          className="flex min-h-11 w-full items-center px-3 text-left font-bold text-danger hover:bg-danger-subtle"
        >
          Delete {title.toLowerCase()}
        </button>
      </div>
    </div>
  )
}
