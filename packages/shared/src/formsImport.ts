import type { EventPlate } from './plates.ts'
import type { BallotRankings } from './types.ts'

/**
 * A past year's contest from Google Forms, ready to become an event (owner, 2026-12-14: a
 * one-off for 2023–2025). Each form question was one photo of cookies with a label (1, 2…
 * or A, B…) drawn by each cookie, and each voter picked one favourite per photo. The files
 * were built in a session from each form and its responses; the admin Import page reads them.
 */
export interface PastEventImport {
  version: 1
  /** The form's title, e.g. "Cookie Decorating 2024". */
  name: string
  /** When the contest was held (ISO 8601), used as the event's created date. */
  heldAt: string
  categories: ImportedCategory[]
  /**
   * One entry per form response: the label picked on each category's photo, by index in
   * `categories`; null where that question was skipped.
   */
  responses: (string | null)[][]
}

export interface ImportedCategory {
  name: string
  /** The labels drawn on the photo, in the form's option order. */
  labels: string[]
  /** The photo as a `data:image/…;base64,` URL. */
  photo: string
}

/** Votes imported from a form, each keyed by plate id: which label was picked on it. */
export type ImportedResponse = Readonly<Record<string, string>>

const isStringArray = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

/**
 * Checks a parsed import file and returns it typed, or throws an Error saying what's
 * wrong, in words an admin can act on.
 */
export function parsePastEventImport(value: unknown): PastEventImport {
  const fail = (why: string): never => {
    throw new Error(`This isn't a past-year import file: ${why}.`)
  }
  if (typeof value !== 'object' || value === null) return fail('it has no contest in it')
  const file = value as Partial<Record<keyof PastEventImport, unknown>>
  if (file.version !== 1) fail('it was made for another version of the app')
  if (typeof file.name !== 'string' || file.name.trim() === '') fail('it has no name')
  if (typeof file.heldAt !== 'string' || Number.isNaN(Date.parse(file.heldAt))) {
    fail('it has no date')
  }
  if (!Array.isArray(file.categories) || file.categories.length === 0) fail('it has no photos')
  const categories = file.categories as unknown[]
  for (const [index, category] of categories.entries()) {
    const c = (category ?? {}) as Partial<Record<keyof ImportedCategory, unknown>>
    if (typeof c.name !== 'string' || !isStringArray(c.labels) || c.labels.length === 0) {
      fail(`question ${index + 1} has no name or no choices`)
    }
    if (typeof c.photo !== 'string' || !c.photo.startsWith('data:image/')) {
      fail(`question ${index + 1} has no photo`)
    }
  }
  if (!Array.isArray(file.responses)) fail('it has no responses')
  for (const response of file.responses as unknown[]) {
    const ok =
      Array.isArray(response) &&
      response.length === categories.length &&
      response.every((label) => label === null || typeof label === 'string')
    if (!ok) fail('a response doesn’t match the questions')
  }
  return value as PastEventImport
}

/**
 * Gives a cookie on an imported photo the label written by it there (owner, 2026-12-15:
 * picked from the cookie's menu, since the old photos' cookies weren't in any order). Two
 * cookies on a photo never share a label: one that already has it takes this cookie's old
 * label instead, or none.
 */
export function relabelCookie(
  cookieLabels: Readonly<Record<string, string>>,
  cookieId: string,
  label: string,
): Record<string, string> {
  const next = { ...cookieLabels }
  const old = next[cookieId]
  for (const [id, l] of Object.entries(cookieLabels)) {
    if (id === cookieId || l !== label) continue
    if (old === undefined) delete next[id]
    else next[id] = old
  }
  next[cookieId] = label
  return next
}

/** What the cookie menu asks on an imported photo: its number, or its letter. */
export function labelQuestion(formLabels: readonly string[]): string {
  return formLabels.every((label) => /^\d+$/.test(label)) ? 'Which number?' : 'Which letter?'
}

/**
 * The imported responses as ballots: each picked label becomes a 1st place for the cookie
 * boxed with that label on that photo, in the category the cookie is tagged with. A pick
 * whose cookie isn't boxed or tagged yet is left out, so the results fill in as the admin
 * tags. Every response stays a ballot, so the voter count is right from the start.
 */
export function importedBallots(
  responses: readonly ImportedResponse[],
  plates: readonly EventPlate[],
): BallotRankings[] {
  const cookieFor = new Map<string, { cookieId: string; categoryId: string }>()
  for (const plate of plates) {
    for (const cookie of plate.cookies) {
      const label = plate.cookieLabels?.[cookie.id]
      const categoryId = plate.cookieCategories[cookie.id]
      if (label !== undefined && categoryId !== undefined) {
        cookieFor.set(`${plate.id}/${label}`, { cookieId: cookie.id, categoryId })
      }
    }
  }
  return responses.map((response) => {
    const rankings: Record<string, string[]> = {}
    for (const [plateId, label] of Object.entries(response)) {
      const pick = cookieFor.get(`${plateId}/${label}`)
      if (pick) rankings[pick.categoryId] = [pick.cookieId]
    }
    return rankings
  })
}
