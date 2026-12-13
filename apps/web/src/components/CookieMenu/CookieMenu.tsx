import { useEffect, useId, useRef } from 'react'

export interface CookieMenuOption {
  id: string
  name: string
}

export interface CookieMenuChoice {
  /** The question this list answers, e.g. "Who baked it?"; shown when there are two. */
  question: string
  options: readonly CookieMenuOption[]
  /** The cookie's current pick, marked in the list, or null when it has none. */
  value: string | null
  onChange: (id: string) => void
  /** Shown instead of an empty list, e.g. "Add bakers to the event first." */
  empty: string
  /** Bakers are cranberry like their chips; categories are pine like theirs. */
  tone: 'baker' | 'category'
}

export interface CookieMenuProps {
  /** Names the cookie, e.g. "This cookie". */
  title: string
  /** The menu's heading and name: what it asks, e.g. "Who baked this cookie?". */
  heading: string
  /** One list per thing to pick: its baker, its category, or both on a mixed photo. */
  choices: readonly CookieMenuChoice[]
  onDelete: () => void
  /** Escape, or a press anywhere outside the menu. */
  onClose: () => void
  className?: string
}

const marked = {
  baker: 'bg-primary-subtle text-on-primary-subtle',
  category: 'bg-secondary-subtle text-on-secondary-subtle',
}

/**
 * A cookie's menu on the plate: who baked it and which category it's in (whichever the
 * photo still asks for), each with the current pick marked, and Delete. Picking retags
 * the cookie. Focus starts on the first list's current pick (or its first option) so
 * keyboard users can pick straight away.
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

  useEffect(() => {
    const el = panel.current
    const first =
      el?.querySelector<HTMLElement>('ul [aria-pressed="true"]') ?? el?.querySelector('button')
    first?.focus({ preventScroll: true })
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
        {choices.map((choice, index) => (
          <div
            key={choice.question}
            role="group"
            aria-label={choice.question}
            className={index > 0 ? 'mt-1 border-t border-border pt-1' : ''}
          >
            {choices.length > 1 && (
              <p className="px-3 pt-1 text-xs font-extrabold text-ink-muted">{choice.question}</p>
            )}
            {choice.options.length === 0 ? (
              <p className="px-3 py-2 text-ink-muted">{choice.empty}</p>
            ) : (
              <ul>
                {choice.options.map((option) => {
                  const current = option.id === choice.value
                  return (
                    <li key={option.id}>
                      <button
                        type="button"
                        aria-pressed={current}
                        onClick={() => choice.onChange(option.id)}
                        className={`flex min-h-11 w-full items-center justify-between px-3 text-left font-bold ${
                          current ? marked[choice.tone] : 'hover:bg-surface-muted'
                        }`}
                      >
                        {option.name}
                        {current && <span aria-hidden="true">✓</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        ))}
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
