import type { PlatePhoto } from '@cookie-voting/shared'
import { useEffect, useRef, type ReactNode } from 'react'
import { TrashIcon } from '../WholePhoto/WholePhoto.tsx'

export interface PlateTab {
  id: string
  name: string
  photo: Pick<PlatePhoto, 'url'> | null
  /** Every cookie on the plate is boxed and tagged. */
  done: boolean
}

export interface PlateTabsProps {
  plates: readonly PlateTab[]
  selected: string
  onSelect: (id: string) => void
  /** Last in the row, e.g. the button that adds photos. */
  trailing?: ReactNode
  /**
   * On wide screens, a column of photos down the side, without names, that fills its
   * container's height and scrolls up and down, with `trailing` pinned at its foot (owner
   * decision, 2026-12-13). The container must be `relative` and give it a width.
   */
  rail?: boolean
  /** Puts a delete button on the selected plate (the page asks before deleting). */
  onDelete?: (id: string) => void
  className?: string
}

/**
 * The plates of the Cookies step, each a small photo of itself with its name, so they
 * read as plates rather than steps or bakers. A tick on the photo marks a finished
 * plate. Like `Stepper`, one row that scrolls sideways, edge to edge, only when it
 * doesn't fit, keeping the selected plate in view. As a `rail`, wide screens get a
 * column of bigger photos instead.
 */
export function PlateTabs({
  plates,
  selected,
  onSelect,
  trailing,
  rail = false,
  onDelete,
  className = '',
}: PlateTabsProps) {
  const nav = useRef<HTMLElement>(null)

  useEffect(() => {
    const row = nav.current
    const current = row?.querySelector<HTMLElement>('[aria-current]')
    if (!row || !current) return
    if (row.scrollHeight > row.clientHeight) {
      // The rail: keep the selected photo in view up and down.
      const top = current.offsetTop - row.scrollTop
      if (top < 0 || top + current.offsetHeight > row.clientHeight) {
        row.scrollTo({ top: current.offsetTop - row.clientHeight / 3, behavior: 'smooth' })
      }
      return
    }
    const start = current.offsetLeft - row.scrollLeft
    const end = start + current.offsetWidth
    const gutter = parseFloat(getComputedStyle(row).paddingLeft)
    if (start < gutter || end > row.clientWidth - gutter) {
      row.scrollTo({ left: current.offsetLeft - gutter, behavior: 'smooth' })
    }
  }, [selected])

  return (
    <nav
      ref={nav}
      aria-label="Photos"
      className={`relative -mx-(--gutter) overflow-x-auto overflow-y-hidden px-(--gutter) py-1 ${
        rail
          ? 'lg:absolute lg:inset-0 lg:mx-0 lg:overflow-x-hidden lg:overflow-y-auto lg:px-1 lg:pb-0'
          : ''
      } ${className}`}
    >
      <ul className={`flex w-max gap-2 ${rail ? 'lg:w-auto lg:flex-col' : ''}`}>
        {plates.map((plate) => {
          const isSelected = plate.id === selected
          return (
            <li key={plate.id} className="relative">
              <button
                type="button"
                aria-current={isSelected ? 'page' : undefined}
                onClick={() => onSelect(plate.id)}
                className={`flex h-13 items-center gap-2 rounded-control border-2 bg-surface py-1 pr-3 pl-1 font-bold transition-colors ${
                  rail ? 'lg:h-auto lg:w-full lg:p-1' : ''
                } ${
                  isSelected
                    ? 'border-primary text-ink ring-3 ring-primary-subtle'
                    : 'border-border text-ink-muted hover:bg-surface-muted'
                }`}
              >
                <span
                  className={`relative h-10.5 w-14 shrink-0 overflow-hidden rounded-[0.5rem] bg-surface-muted ${
                    rail ? 'lg:aspect-4/3 lg:h-auto lg:w-full' : ''
                  }`}
                >
                  {plate.photo && (
                    <img
                      src={plate.photo.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="size-full object-cover"
                    />
                  )}
                  {plate.done && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0.5 bottom-0.5 grid size-4 place-items-center rounded-full bg-success text-[0.6875rem] text-on-success"
                    >
                      ✓
                    </span>
                  )}
                </span>
                <span className={rail ? 'lg:sr-only' : ''}>{plate.name}</span>
                <span className="sr-only">{plate.done ? '(done)' : '(to do)'}</span>
              </button>
              {isSelected && onDelete && (
                // A 44 px target around a smaller round badge, so it covers less photo.
                <button
                  type="button"
                  aria-label={`Delete ${plate.name}`}
                  onClick={() => onDelete(plate.id)}
                  className="group absolute top-0 right-0 grid size-11 place-items-center"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-surface text-ink-muted shadow-raised group-hover:bg-danger-subtle group-hover:text-danger">
                    <TrashIcon className="size-5" />
                  </span>
                </button>
              )}
            </li>
          )
        })}
        {trailing && (
          <li
            className={
              // The add button wraps to the rail's width and stays in view at its foot
              // while the photos scroll (owner decision, 2026-12-13).
              rail
                ? 'lg:sticky lg:bottom-0 lg:bg-background lg:pt-1 lg:pb-1 lg:*:h-auto lg:*:min-h-13 lg:*:justify-center lg:*:bg-surface lg:*:py-1 lg:*:text-center lg:*:whitespace-normal'
                : ''
            }
          >
            {trailing}
          </li>
        )}
      </ul>
    </nav>
  )
}
