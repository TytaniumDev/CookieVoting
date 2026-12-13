import { firstPlaces, maxPicksFor, type CategoryPlaces, type Cookie } from '@cookie-voting/shared'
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

/** Medals given so far, by category id. */
export type Medals = Readonly<Record<string, CategoryPlaces>>

export interface BallotCategory {
  id: string
  cookies: readonly Pick<Cookie, 'id'>[]
  /** One vote, and voters may skip it (owner, 2026-12-13). */
  bonus?: boolean
  /** Voters are offered their own 1st places, as in Best overall. */
  fromFirstPlaces?: boolean
  /**
   * Set by `withFirstPlaces` on Best overall: every cookie in it, for "Choose your own",
   * while `cookies` holds the voter's 1st places and their pick.
   */
  choices?: readonly Pick<Cookie, 'id'>[]
}

/**
 * A category's medals, minus cookies an admin has removed since they were given. Takes
 * medals or sent rankings.
 */
export function placesIn(medals: Medals, category: BallotCategory): CategoryPlaces {
  return Array.from({ length: maxPicksFor(category.cookies.length, category.bonus) }, (_, i) => {
    const id = medals[category.id]?.[i] ?? null
    return category.cookies.some((c) => c.id === id) ? id : null
  })
}

/** Whether the voter can move on: every medal given, or any bonus category (skippable). */
export function isComplete(medals: Medals, category: BallotCategory): boolean {
  return category.bonus === true || placesIn(medals, category).every((id) => id !== null)
}

/**
 * The categories as this voter sees them: a "from 1st places" one (Best overall) offers
 * the cookies they've put 1st in the other categories so far, then the one they chose
 * there if they chose their own; every cookie in it moves to `choices`, for "Choose your
 * own" (owner, 2026-12-13). Others are unchanged. It's always last, so a voter gets there
 * with a 1st place in every normal category.
 */
export function withFirstPlaces<T extends BallotCategory>(
  categories: readonly T[],
  medals: Medals,
): T[] {
  return categories.map((category) => {
    if (!category.fromFirstPlaces) return category
    const firsts = firstPlaces(medals, category.id)
    const chosen = new Set(medals[category.id]?.filter((id) => id !== null && !firsts.has(id)))
    return {
      ...category,
      // Their own choice goes last, so the others don't move when it comes or goes.
      cookies: [
        ...category.cookies.filter((c) => firsts.has(c.id)),
        ...category.cookies.filter((c) => chosen.has(c.id)),
      ],
      choices: category.cookies,
    }
  })
}

/**
 * Where the voter is on the ballot, as kept in the URL (`?category=<id>` or `?step=review`),
 * so the phone's back button steps back through the ballot instead of leaving it.
 * A category id, `REVIEW`, or null for the first category (the voter link itself); the same
 * values as `BallotDraft.at`.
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
 * The screen to show for a place on the ballot: a category's index (the first for null), or
 * `categories.length` for the review. The review only once every category is complete
 * (`isComplete`; bonus categories can be skipped)
 * (an admin may have added a category or removed a picked cookie since), else the first
 * one that isn't. A category that's gone, deleted by an admin, does the same, so the
 * voter carries on rather than starting over.
 */
export function screenFor(
  at: string | null,
  categories: readonly BallotCategory[],
  medals: Medals,
): number {
  if (at === null) return 0
  const index = at === REVIEW ? -1 : categories.findIndex((c) => c.id === at)
  if (index !== -1) return index
  const incomplete = categories.findIndex((c) => !isComplete(medals, c))
  return incomplete === -1 ? categories.length : incomplete
}
