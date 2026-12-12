import { nextTag } from '@cookie-voting/shared'

export interface PlateTaggingInput {
  /** The event's roster, in chip order. */
  rosterIds: readonly string[]
  /** The event's categories, in order. */
  categoryIds: readonly string[]
  /** The cookies on this photo. */
  cookieIds: readonly string[]
  /** cookieId -> bakerId */
  bakers: Readonly<Record<string, string>>
  /** cookieId -> categoryId (the photo's `cookieCategories`) */
  categories: Readonly<Record<string, string>>
  /** Set when the whole photo is one baker's plate (on the roster), else null. */
  photoBaker: string | null
  /** Set when the whole photo is one category's plate (one of the event's), else null. */
  photoCategory: string | null
  /** A chip the admin tapped to go next, if any. */
  pickedBaker: string | null
  pickedCategory: string | null
}

export interface PlateTagging {
  /** Whether cookies on this photo are each tagged with a baker (it's not one baker's). */
  asksBaker: boolean
  /** Whether cookies on this photo are each put in a category (it's not one category's). */
  asksCategory: boolean
  /** What the next tapped cookie is tagged with; null when there's nothing left to suggest. */
  baker: string | null
  category: string | null
}

/**
 * What the next tap on a photo tags a cookie with (owner decision, 2026-12-12). What the
 * whole photo is stays fixed; otherwise the chip the admin tapped wins, then what this
 * photo has no cookie of yet: the next category on one baker's plate, and on any other
 * photo the next baker without a cookie in the category being tagged.
 */
export function plateTagging(input: PlateTaggingInput): PlateTagging {
  const asksBaker = input.photoBaker === null
  const asksCategory = input.photoCategory === null
  const picked = (id: string | null, ids: readonly string[]) =>
    id !== null && ids.includes(id) ? id : null

  const category =
    input.photoCategory ??
    picked(input.pickedCategory, input.categoryIds) ??
    nextTag(input.categoryIds, input.cookieIds, input.categories)
  const inCategory =
    asksCategory && category !== null
      ? input.cookieIds.filter((id) => input.categories[id] === category)
      : input.cookieIds
  const baker =
    input.photoBaker ??
    picked(input.pickedBaker, input.rosterIds) ??
    nextTag(input.rosterIds, inCategory, input.bakers)

  return { asksBaker, asksCategory, baker, category }
}
