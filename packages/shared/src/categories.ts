const normalise = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase()
const PLATE_NAME = /^plate (\d+)$/

/**
 * Category name suggestions from past events (PRD §6.3): names used before, most used
 * first, skipping names this event already has and keeping only those matching `query`.
 * Names are compared case-insensitively; the most common spelling is shown. Placeholder
 * "Plate N" names that older events got from bulk uploads are never suggested.
 */
export function suggestCategoryNames(
  pastNames: readonly string[],
  existingNames: readonly string[],
  query: string,
  limit = 6,
): string[] {
  const taken = new Set(existingNames.map(normalise))
  const wanted = normalise(query)
  const byKey = new Map<string, { count: number; spellings: Map<string, number> }>()

  for (const name of pastNames) {
    const key = normalise(name)
    if (!key || taken.has(key) || !key.includes(wanted) || PLATE_NAME.test(key)) continue
    const entry = byKey.get(key) ?? { count: 0, spellings: new Map() }
    const spelling = name.trim().replace(/\s+/g, ' ')
    entry.count++
    entry.spellings.set(spelling, (entry.spellings.get(spelling) ?? 0) + 1)
    byKey.set(key, entry)
  }

  return [...byKey.values()]
    .map(({ count, spellings }) => ({
      count,
      name: [...spellings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]![0],
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit)
    .map((entry) => entry.name)
}

/** What the category helpers need from a category document. */
export interface CategoryKey {
  id: string
  /** Set on a bonus category (see `CategoryDoc.bonus`). */
  bonus?: {
    cookieIds: readonly string[]
    inTotal?: boolean
    allCookies?: boolean
    fromFirstPlaces?: boolean
  } | null
}

/** Whether a category is a bonus one: an extra prize picked from already-tagged cookies. */
export function isBonus(category: Pick<CategoryKey, 'bonus'>): boolean {
  return category.bonus !== undefined && category.bonus !== null
}

/** Whether voters pick from their own 1st places in it, as in Best overall (`BonusDetails`). */
export function isFromFirstPlaces(category: Pick<CategoryKey, 'bonus'>): boolean {
  return category.bonus?.fromFirstPlaces === true
}

/** Normal categories 0, bonus ones 1, then "from 1st places" ones 2: always the last vote. */
function group(category: Pick<CategoryKey, 'bonus'>): number {
  return isFromFirstPlaces(category) ? 2 : Number(isBonus(category))
}

/**
 * Categories as voters and admins see them: the normal ones by `order`, then the bonus
 * ones, with any "from 1st places" one (Best overall) last.
 */
export function inDisplayOrder<T extends Pick<CategoryKey, 'bonus'> & { order: number }>(
  categories: readonly T[],
): T[] {
  return [...categories].sort((a, b) => group(a) - group(b) || a.order - b.order)
}

/** The bonus category that picks from each voter's 1st places by default. */
export const BEST_OVERALL = 'Best overall'

/** Names offered for a new bonus category, in this order. */
export const BONUS_NAME_IDEAS = [
  BEST_OVERALL,
  'Most festive',
  'Best decorated',
  'Most creative',
  'Best tasting',
] as const

/**
 * A new bonus category's details: no cookies yet, and Best overall picks from each
 * voter's 1st places (owner, 2026-12-13). Admins can change either afterwards.
 */
export function newBonusDetails(name: string): {
  cookieIds: string[]
  fromFirstPlaces?: true
} {
  return {
    cookieIds: [],
    ...(normalise(name) === normalise(BEST_OVERALL) && { fromFirstPlaces: true as const }),
  }
}

/**
 * The name a new bonus category starts with: the first idea this event doesn't use yet,
 * or "Bonus N" once they're all taken. Admins rename it straight away if they like.
 */
export function newBonusName(existingNames: readonly string[]): string {
  const taken = new Set(existingNames.map(normalise))
  const idea = BONUS_NAME_IDEAS.find((name) => !taken.has(normalise(name)))
  if (idea) return idea
  let n = 1
  while (taken.has(normalise(`Bonus ${n}`))) n++
  return `Bonus ${n}`
}
