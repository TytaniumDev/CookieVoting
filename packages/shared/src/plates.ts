import { isBonus, type CategoryKey } from './categories.ts'
import type { CategoryDoc, PlateDoc, PlatePhoto, SetupDoc } from './documents.ts'
import type { Cookie } from './types.ts'

type Identified<T> = T & { id: string }

/** A plate photo with its cookies, from the `plates` collection or a legacy category. */
export interface EventPlate extends PlateDoc {
  id: string
  /**
   * Set for a legacy category's photo (see `CategoryDoc.photo`): the category it came
   * from, which every cookie on it is in.
   */
  legacyCategoryId?: string
}

/** A cookie together with the photo it's cut from, so it can be shown on its own. */
export interface PlacedCookie extends Cookie {
  plateId: string
  photo: PlatePhoto
}

/**
 * Every plate of an event in order: the `plates` collection, then any legacy category
 * photos (in category order) as plates whose cookies are all in that category.
 */
export function eventPlates(
  plates: readonly Identified<PlateDoc>[],
  categories: readonly Identified<CategoryDoc>[],
): EventPlate[] {
  const legacy = [...categories]
    .sort((a, b) => a.order - b.order)
    .flatMap((category): EventPlate[] => {
      if (!category.photo) return []
      const cookies = category.cookies ?? []
      return [
        {
          id: category.id,
          order: Number.MAX_SAFE_INTEGER,
          photo: category.photo,
          cookies,
          cookieCategories: Object.fromEntries(cookies.map((c) => [c.id, category.id])),
          legacyCategoryId: category.id,
        },
      ]
    })
  const current = [...plates]
    .sort((a, b) => a.order - b.order)
    .map((plate) => ({ ...plate, cookieCategories: plate.cookieCategories ?? {} }))
  return [...current, ...legacy]
}

/**
 * Each category's cookies, in plate order and then reading order on each plate. A normal
 * category has the cookies tagged with it; a bonus one has the cookies picked for it,
 * which are also in a normal category, or every cookie in a normal category when it's
 * set to `allCookies`. Cookies tagged with a category that no longer
 * exists, and picks of cookies that have since been deleted, are left out.
 */
export function cookiesByCategory(
  plates: readonly EventPlate[],
  categories: readonly CategoryKey[],
): Map<string, PlacedCookie[]> {
  const byCategory = new Map(categories.map((c) => [c.id, [] as PlacedCookie[]]))
  const normal = new Set(categories.filter((c) => !isBonus(c)).map((c) => c.id))
  const bonus = categories.flatMap((c) =>
    c.bonus
      ? [
          {
            cookies: byCategory.get(c.id)!,
            all: c.bonus.allCookies === true || c.bonus.fromFirstPlaces === true,
            picked: new Set(c.bonus.cookieIds),
          },
        ]
      : [],
  )
  for (const plate of plates) {
    for (const cookie of plate.cookies) {
      const placed = { ...cookie, plateId: plate.id, photo: plate.photo }
      const categoryId = plate.cookieCategories[cookie.id]
      const inNormal = categoryId !== undefined && normal.has(categoryId)
      if (inNormal) byCategory.get(categoryId)!.push(placed)
      for (const { cookies, all, picked } of bonus) {
        if (all ? inNormal : picked.has(cookie.id)) cookies.push(placed)
      }
    }
  }
  return byCategory
}

/** Every cookie on the event's plates, each with its photo, keyed by cookie id. */
export function placedCookies(plates: readonly EventPlate[]): Map<string, PlacedCookie> {
  return new Map(
    plates.flatMap((plate) =>
      plate.cookies.map((cookie) => [
        cookie.id,
        { ...cookie, plateId: plate.id, photo: plate.photo },
      ]),
    ),
  )
}

/** cookieId -> bakerId, including assignments kept the legacy way (by category). */
export function cookieBakers(setup: SetupDoc | null | undefined): Record<string, string> {
  const merged: Record<string, string> = {}
  for (const cookies of Object.values(setup?.assignments ?? {})) Object.assign(merged, cookies)
  return Object.assign(merged, setup?.cookieBakers ?? {})
}

/** Whether an event still keeps photos or assignments the legacy way. */
export function isLegacyEvent(
  categories: readonly CategoryDoc[],
  setup: SetupDoc | null | undefined,
): boolean {
  return (
    categories.some((c) => c.photo !== undefined || c.cookies !== undefined) ||
    setup?.assignments !== undefined
  )
}

export interface LegacyMigration {
  /** New `plates` documents, by id (a legacy plate keeps its category's id). */
  plates: Identified<PlateDoc>[]
  /** Categories whose `photo` and `cookies` fields are to be deleted. */
  categoryIds: string[]
  /** The setup's `cookieBakers` once legacy assignments are merged in. */
  cookieBakers: Record<string, string>
}

/**
 * What moving a legacy event to separate plates writes: each category's photo becomes a
 * plate after the existing ones, with its cookies tagged with that category, and
 * assignments by category become `cookieBakers`. Cookie ids stay, so ballots, results
 * and baker assignments still match.
 */
export function legacyMigration(
  categories: readonly Identified<CategoryDoc>[],
  setup: SetupDoc | null | undefined,
  existingPlates: readonly Identified<PlateDoc>[],
): LegacyMigration {
  let order = Math.max(-1, ...existingPlates.map((p) => p.order)) + 1
  const plates = eventPlates([], categories).map(
    ({ legacyCategoryId: _legacy, ...plate }): Identified<PlateDoc> => ({
      ...plate,
      order: order++,
    }),
  )
  return {
    plates,
    categoryIds: categories
      .filter((c) => c.photo !== undefined || c.cookies !== undefined)
      .map((c) => c.id),
    cookieBakers: cookieBakers(setup),
  }
}

/** "Photo 3": a plate's name, from its place among the event's plates (from 0). */
export function plateName(index: number): string {
  return `Photo ${index + 1}`
}
