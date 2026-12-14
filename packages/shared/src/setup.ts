import { isBonus, type CategoryKey } from './categories.ts'
import type { SetupDoc } from './documents.ts'
import { cookieBakers, cookiesByCategory, type EventPlate } from './plates.ts'
import { areResultsOpen } from './status.ts'
import type { EventStatus } from './types.ts'

/**
 * The admin flow's steps (PRD §6), in order. Every step is reachable at any time. Boxing
 * cookies and tagging each with its artist are one step (owner decision, 2026-10-14). Bonus
 * categories, picked from cookies already tagged, are an optional step of their own
 * (owner, 2026-12-12).
 */
export const SETUP_STEPS = [
  'bakers',
  'categories',
  'cookies',
  'bonus',
  'voting',
  'results',
] as const
export type SetupStep = (typeof SETUP_STEPS)[number]

export const SETUP_STEP_LABELS: Record<SetupStep, string> = {
  bakers: 'Artists',
  categories: 'Categories',
  cookies: 'Cookies',
  bonus: 'Bonus',
  voting: 'Voting',
  results: 'Results',
}

export interface SetupProgressInput {
  status: EventStatus
  setup: SetupDoc | null
  /** The event's categories, normal and bonus. */
  categories: readonly CategoryKey[]
  /** The event's plates (`eventPlates`). */
  plates: readonly EventPlate[]
}

export interface SetupProgress {
  done: Record<SetupStep, boolean>
  /** The first step that isn't done, or null when everything is. */
  current: SetupStep | null
  /**
   * Open Voting needs bakers, categories, every cookie boxed and tagged, and a cookie in
   * every bonus category.
   */
  readyToVote: boolean
  /** There are plates, and every one has at least one cookie boxed. */
  boxed: boolean
  /** Cookies without a baker from the event roster. */
  unassignedCookies: number
  /** Cookies without one of the event's categories. */
  uncategorisedCookies: number
  /**
   * Normal categories no cookie is in yet: voters would have nothing to pick (owner
   * decision Q3).
   */
  emptyCategoryIds: string[]
  /** Bonus categories with no cookies picked yet, which block voting for the same reason. */
  emptyBonusIds: string[]
}

/**
 * Derives the setup stepper's state from the event's data, so nothing extra is stored.
 * A cookie counts as assigned only if its baker is still on the roster: removing a
 * baker unassigns their cookies (owner decision Q4).
 */
export function setupProgress(input: SetupProgressInput): SetupProgress {
  const roster = new Set(input.setup?.bakerIds ?? [])
  const bakers = cookieBakers(input.setup)
  const normalIds = input.categories.filter((c) => !isBonus(c)).map((c) => c.id)
  const categories = new Set(normalIds)
  const used = new Set<string>()

  let unassignedCookies = 0
  let uncategorisedCookies = 0
  for (const plate of input.plates) {
    for (const cookie of plate.cookies) {
      if (!roster.has(bakers[cookie.id] ?? '')) unassignedCookies++
      const categoryId = plate.cookieCategories[cookie.id] ?? ''
      if (categories.has(categoryId)) used.add(categoryId)
      else uncategorisedCookies++
    }
  }

  const boxed = input.plates.length > 0 && input.plates.every((p) => p.cookies.length > 0)
  const emptyCategoryIds = normalIds.filter((id) => !used.has(id))
  const bonus = input.categories.filter(isBonus)
  // All of them: an every-cookie bonus category needs to know the normal ones.
  const byCategory = cookiesByCategory(input.plates, input.categories)
  const emptyBonusIds = bonus
    .filter((c) => (byCategory.get(c.id)?.length ?? 0) === 0)
    .map((c) => c.id)
  const done: Record<SetupStep, boolean> = {
    bakers: roster.size > 0,
    categories: normalIds.length > 0,
    cookies:
      boxed &&
      unassignedCookies === 0 &&
      uncategorisedCookies === 0 &&
      emptyCategoryIds.length === 0,
    // Optional: done with none, or once each one has a cookie.
    bonus: emptyBonusIds.length === 0,
    // Voting has been opened (it may since have closed for good).
    voting: input.status !== 'setup',
    results: areResultsOpen(input.status),
  }
  const readyToVote = done.bakers && done.categories && done.cookies && done.bonus

  return {
    done,
    current: SETUP_STEPS.find((step) => !done[step]) ?? null,
    readyToVote,
    boxed,
    unassignedCookies,
    uncategorisedCookies,
    emptyCategoryIds,
    emptyBonusIds,
  }
}

/**
 * Takes a baker off an event's roster and clears every cookie assigned to them, so
 * Open Voting stays blocked until those cookies are reassigned (owner decision Q4).
 */
export function removeBakerFromSetup(setup: SetupDoc, bakerId: string): SetupDoc {
  const keep = (cookies: Record<string, string>) =>
    Object.fromEntries(Object.entries(cookies).filter(([, assigned]) => assigned !== bakerId))
  return {
    ...setup,
    bakerIds: setup.bakerIds.filter((id) => id !== bakerId),
    cookieBakers: keep(setup.cookieBakers ?? {}),
    ...(setup.plateBakers && { plateBakers: keep(setup.plateBakers) }),
    ...(setup.assignments && {
      assignments: Object.fromEntries(
        Object.entries(setup.assignments).map(([categoryId, cookies]) => [
          categoryId,
          keep(cookies),
        ]),
      ),
    }),
  }
}

/**
 * What a plate asks for next: the first of `ids` (bakers on the roster, or categories,
 * in order) that none of the plate's cookies is tagged with yet, or null once each one
 * is. Derived from the saved data, so a retag that leaves someone without a cookie brings
 * them back, and every admin's screen agrees.
 */
export function nextTag(
  ids: readonly string[],
  cookieIds: readonly string[],
  tags: Readonly<Record<string, string>>,
): string | null {
  const tagged = new Set(cookieIds.map((id) => tags[id]))
  return ids.find((id) => !tagged.has(id)) ?? null
}
