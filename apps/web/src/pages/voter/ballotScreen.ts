import { maxPicksFor, type CategoryPlaces, type Cookie } from '@cookie-voting/shared'
import { REVIEW } from '../../lib/ballotDraft.ts'

/**
 * History state on the ballot's own entries. `depth` counts them since the voter started
 * (so sending can step back past them all); `fromReview` marks a category opened from the
 * review, which goes back to it when done.
 */
export interface BallotHistoryState {
  depth: number
  fromReview?: boolean
}

/** The ballot's start page, before the first category. */
export const LANDING = -1

/** Medals given so far, by category id. */
export type Medals = Readonly<Record<string, CategoryPlaces>>

interface BallotCategory {
  id: string
  cookies: readonly Pick<Cookie, 'id'>[]
}

/** A category's medals, minus cookies an admin has removed since they were given. */
export function placesIn(medals: Medals, category: BallotCategory): CategoryPlaces {
  return Array.from({ length: maxPicksFor(category.cookies.length) }, (_, i) => {
    const id = medals[category.id]?.[i] ?? null
    return category.cookies.some((c) => c.id === id) ? id : null
  })
}

/**
 * Where the voter is on the ballot, as kept in the URL (`?category=<id>` or `?step=review`),
 * so the phone's back button steps back through the ballot instead of leaving it.
 * A category id, `REVIEW`, or null for the start page; the same values as `BallotDraft.at`.
 */
export function atFromParams(params: URLSearchParams): string | null {
  if (params.get('step') === 'review') return REVIEW
  return params.get('category') || null
}

/** The search params for a place on the ballot (see `atFromParams`). */
export function paramsFor(at: string | null): Record<string, string> {
  if (at === null) return {}
  return at === REVIEW ? { step: 'review' } : { category: at }
}

/**
 * The screen to show for a place on the ballot: LANDING, a category's index, or
 * `categories.length` for the review. The review only once every category is complete
 * (an admin may have added a category or removed a picked cookie since), else the first
 * one that isn't. A category that's gone, deleted by an admin, does the same, so the
 * voter carries on rather than starting over.
 */
export function screenFor(
  at: string | null,
  categories: readonly BallotCategory[],
  medals: Medals,
): number {
  if (at === null) return LANDING
  const index = at === REVIEW ? -1 : categories.findIndex((c) => c.id === at)
  if (index !== -1) return index
  const incomplete = categories.findIndex((c) => placesIn(medals, c).some((id) => id === null))
  return incomplete === -1 ? categories.length : incomplete
}
