import type { ReactNode } from 'react'

export interface TallyChip {
  id: string
  name: string
  /** Bakers: their cookies in the whole event. Categories: the selected baker's in it. */
  count: number
}

export interface TaggingProgressProps {
  bakers: readonly TallyChip[]
  categories: readonly TallyChip[]
  /** The baker whose categories the second row shows, or null for nobody yet. */
  baker: string | null
  onSelectBaker: (id: string) => void
  /** The category the next tapped cookie goes in, when the photo suggests one. */
  nextCategory?: string | null
  /**
   * Makes the categories buttons that pick the next category; leave it out where the
   * photo doesn't tag categories from chips (they are then just a read-out).
   */
  onSelectCategory?: (id: string) => void
  /** First in the bakers row, set apart: e.g. what the whole photo's baker is. */
  bakerLead?: ReactNode
  /** First in the categories row, set apart: e.g. what the whole photo's category is. */
  categoryLead?: ReactNode
  className?: string
}

const chipClasses = 'flex min-h-11 items-center gap-1.5 border-2 font-bold transition-colors'

/**
 * One row of the two-column grid in `TaggingProgress`. The lead stays put in the first
 * column, lined up with the other row's; past that, only the chips scroll sideways, out
 * to the edge (owner decision, 2026-12-13).
 */
function Row({
  label,
  lead,
  readOnly = false,
  children,
}: {
  label: string
  lead: ReactNode
  /** Chips that aren't buttons: the row itself takes focus, so keys can scroll it. */
  readOnly?: boolean
  children: ReactNode
}) {
  return (
    <div role="group" aria-label={label} className="col-span-full grid grid-cols-subgrid">
      {lead && (
        <div className="flex items-center gap-2 py-1 pr-2">
          <div className="min-w-0 flex-1 *:w-full">{lead}</div>
          <span aria-hidden="true" className="mx-1 h-8 w-0.5 shrink-0 rounded-full bg-border" />
        </div>
      )}
      <div
        tabIndex={readOnly ? 0 : undefined}
        className={`-mr-(--gutter) focus-visible:outline-2 focus-visible:outline-focus overflow-x-auto overflow-y-hidden py-1 pr-(--gutter) ${
          lead ? '' : 'col-span-full -ml-(--gutter) pl-(--gutter)'
        }`}
      >
        <ul className="flex w-max gap-2">{children}</ul>
      </div>
    </div>
  )
}

const cookies = (n: number) => `${n} ${n === 1 ? 'cookie' : 'cookies'}`

/**
 * How far tagging has got across the whole event, over the Cookies step on wide screens
 * (owner decision, 2026-12-13): every baker with how many cookies they have, then every
 * category, filled in for the ones the selected baker has a cookie in. A baker with none
 * is gold, and a gap in the second row is a cookie still to find. Each row can start
 * with something set apart, such as what the whole photo is.
 */
export function TaggingProgress({
  bakers,
  categories,
  baker,
  onSelectBaker,
  nextCategory = null,
  onSelectCategory,
  bakerLead,
  categoryLead,
  className = '',
}: TaggingProgressProps) {
  const selected = bakers.find((b) => b.id === baker)
  return (
    // Centred while it fits; the leads share one column so the rows line up.
    <div
      className={`grid justify-center ${
        bakerLead || categoryLead
          ? 'grid-cols-[auto_minmax(0,max-content)]'
          : 'grid-cols-[minmax(0,max-content)]'
      } ${className}`}
    >
      <Row label="Artists" lead={bakerLead}>
        {bakers.map((chip) => {
          const isSelected = chip.id === baker
          return (
            <li key={chip.id}>
              <button
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectBaker(chip.id)}
                className={`${chipClasses} rounded-full px-4 ${
                  isSelected
                    ? 'border-primary bg-primary text-on-primary ring-4 ring-primary-subtle'
                    : chip.count === 0
                      ? 'border-warning bg-warning-subtle text-on-warning-subtle hover:bg-surface-muted'
                      : 'border-border bg-surface text-ink hover:bg-surface-muted'
                }`}
              >
                {chip.name}
                <span aria-hidden="true" className={isSelected ? '' : 'text-ink-muted'}>
                  – {chip.count}
                </span>
                <span className="sr-only">({cookies(chip.count)})</span>
              </button>
            </li>
          )
        })}
      </Row>
      <Row
        label={selected ? `${selected.name}’s categories` : 'Categories'}
        lead={categoryLead}
        readOnly={!onSelectCategory}
      >
        {categories.map((chip) => {
          const has = chip.count > 0
          const isNext = chip.id === nextCategory
          const look = `${chipClasses} rounded-control px-3.5 ${
            has
              ? 'border-secondary bg-secondary text-on-secondary'
              : isNext
                ? 'border-dashed border-secondary bg-secondary-subtle text-on-secondary-subtle'
                : 'border-border bg-surface text-ink-muted'
          }`
          const content = (
            <>
              {has && <span aria-hidden="true">✓</span>}
              {chip.name}
              {chip.count > 1 && <span aria-hidden="true">×{chip.count}</span>}
              {selected && (
                <span className="sr-only">
                  ({chip.count === 0 ? 'none yet' : cookies(chip.count)})
                </span>
              )}
            </>
          )
          return (
            <li key={chip.id}>
              {onSelectCategory ? (
                <button
                  type="button"
                  aria-pressed={isNext}
                  onClick={() => onSelectCategory(chip.id)}
                  className={`${look} hover:brightness-95`}
                >
                  {content}
                </button>
              ) : (
                <span className={look}>{content}</span>
              )}
            </li>
          )
        })}
      </Row>
    </div>
  )
}
