import { nextTag } from '@cookie-voting/shared'

export interface PlateTaggingInput {
  /** The event's roster, in chip order. */
  rosterIds: readonly string[]
  /** The event's categories, in order. */
  categoryIds: readonly string[]
  /** Every cookie on every photo of the event. */
  cookieIds: readonly string[]
  /** cookieId -> bakerId, event-wide */
  bakers: Readonly<Record<string, string>>
  /** cookieId -> categoryId, event-wide (every photo's `cookieCategories`) */
  categories: Readonly<Record<string, string>>
  /** Set when the whole photo is one artist's plate (on the roster), else null. */
  photoBaker: string | null
  /** Set when the whole photo is one category's plate (one of the event's), else null. */
  photoCategory: string | null
  /** A chip the admin tapped to go next, if any. */
  pickedBaker: string | null
  pickedCategory: string | null
}

export interface PlateTagging {
  /** Whether cookies on this photo are each tagged with a baker (it's not one artist's). */
  asksBaker: boolean
  /** Whether cookies on this photo are each put in a category (it's not one category's). */
  asksCategory: boolean
  /**
   * Whether each cookie is tagged from its menu instead of chips: on a photo that's
   * neither one artist's nor one category's (owner decision, 2026-12-13).
   */
  picksFromMenu: boolean
  /** What the next tapped cookie is tagged with; null when there's nothing to suggest. */
  baker: string | null
  category: string | null
}

/**
 * What the next tap on a photo tags a cookie with. What the whole photo is stays fixed.
 * On one artist's plate the next category is the chip the admin tapped, else the first
 * that baker has no cookie in anywhere in the event; on one category's plate, likewise
 * the next baker without a cookie in it. A mixed photo suggests nothing: tapping a
 * cookie opens its menu to pick the baker, then the category (owner decision, 2026-12-13).
 */
export function plateTagging(input: PlateTaggingInput): PlateTagging {
  const asksBaker = input.photoBaker === null
  const asksCategory = input.photoCategory === null
  const picksFromMenu = asksBaker && asksCategory
  const picked = (id: string | null, ids: readonly string[]) =>
    id !== null && ids.includes(id) ? id : null

  let baker = input.photoBaker
  let category = input.photoCategory
  if (!picksFromMenu && asksBaker) {
    const inCategory = cookiesTagged(input.cookieIds, input.categories, input.photoCategory)
    baker =
      picked(input.pickedBaker, input.rosterIds) ??
      nextTag(input.rosterIds, inCategory, input.bakers)
  }
  if (!picksFromMenu && asksCategory) {
    const theirs = cookiesTagged(input.cookieIds, input.bakers, input.photoBaker)
    category =
      picked(input.pickedCategory, input.categoryIds) ??
      nextTag(input.categoryIds, theirs, input.categories)
  }
  return { asksBaker, asksCategory, picksFromMenu, baker, category }
}

/** The cookies tagged `tag`. */
export function cookiesTagged(
  cookieIds: readonly string[],
  tags: Readonly<Record<string, string>>,
  tag: string | null,
): string[] {
  return cookieIds.filter((id) => tags[id] === tag)
}

/** How many of the cookies carry each tag. */
export function countTags(
  cookieIds: readonly string[],
  tags: Readonly<Record<string, string>>,
): Map<string, number> {
  const counts = new Map<string, number>()
  for (const id of cookieIds) {
    const tag = tags[id]
    if (tag !== undefined) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return counts
}
