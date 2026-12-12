import { Button } from '../Button/Button.tsx'
import type { PhotoCookie } from '../CookieImage/CookieImage.tsx'
import { CookieThumb } from '../CookieThumb/CookieThumb.tsx'

export interface BonusPickerCookie extends PhotoCookie {
  /** Names the cookie for screen readers, e.g. "Sugar cookies 2, by Ann". */
  label: string
}

/** A normal category and its cookies, which a bonus category picks from. */
export interface BonusPickerGroup {
  id: string
  name: string
  cookies: readonly BonusPickerCookie[]
}

export interface BonusPickerProps {
  groups: readonly BonusPickerGroup[]
  /** The cookies in the bonus category. */
  picked: ReadonlySet<string>
  /** Puts these cookies in the bonus category (`picked`) or takes them out. */
  onChange: (cookieIds: string[], picked: boolean) => void
}

const ids = (cookies: readonly BonusPickerCookie[]) => cookies.map((c) => c.id)

/**
 * Picks a bonus category's cookies from the ones already in normal categories: Select
 * all, a whole normal category at a time, or one cookie at a time. Each cookie is a
 * toggle button showing its photo, with a tick when it's in.
 */
export function BonusPicker({ groups, picked, onChange }: BonusPickerProps) {
  const all = groups.flatMap((g) => ids(g.cookies))
  const pickedCount = all.filter((id) => picked.has(id)).length
  const allPicked = all.length > 0 && pickedCount === all.length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-bold text-ink-muted" aria-live="polite">
          {pickedCount} of {all.length} {all.length === 1 ? 'cookie' : 'cookies'} in
        </p>
        <Button
          variant={allPicked ? 'ghost' : 'secondary'}
          disabled={all.length === 0}
          onClick={() =>
            onChange(allPicked ? all : all.filter((id) => !picked.has(id)), !allPicked)
          }
        >
          {allPicked ? 'Clear all' : 'Select all'}
        </Button>
      </div>

      {groups.map((group) => {
        const groupIds = ids(group.cookies)
        const groupPicked = groupIds.length > 0 && groupIds.every((id) => picked.has(id))
        const headingId = `bonus-group-${group.id}`
        return (
          <section key={group.id} aria-labelledby={headingId} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h3 id={headingId} className="text-lg">
                {group.name}{' '}
                <span className="font-sans text-base font-normal text-ink-muted">
                  ({groupIds.filter((id) => picked.has(id)).length}/{groupIds.length})
                </span>
              </h3>
              <Button
                variant="ghost"
                className="-me-4"
                aria-label={`${groupPicked ? 'Take out' : 'Add'} all ${group.name}`}
                onClick={() =>
                  onChange(
                    groupPicked ? groupIds : groupIds.filter((id) => !picked.has(id)),
                    !groupPicked,
                  )
                }
              >
                {groupPicked ? 'Take all out' : 'Add all'}
              </Button>
            </div>
            <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
              {group.cookies.map((cookie) => {
                const isPicked = picked.has(cookie.id)
                return (
                  <li key={cookie.id}>
                    <button
                      type="button"
                      aria-pressed={isPicked}
                      aria-label={cookie.label}
                      onClick={() => onChange([cookie.id], !isPicked)}
                      className={`relative block w-full rounded-control transition-opacity ${
                        isPicked ? 'ring-3 ring-primary' : 'opacity-60 hover:opacity-100'
                      }`}
                    >
                      <CookieThumb photo={cookie.photo} cookie={cookie} alt="" />
                      <span
                        aria-hidden="true"
                        className={`absolute top-1 right-1 grid size-6 place-items-center rounded-full text-sm font-bold ${
                          isPicked
                            ? 'bg-primary text-on-primary'
                            : 'border-2 border-surface bg-ink/30'
                        }`}
                      >
                        {isPicked && '✓'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
