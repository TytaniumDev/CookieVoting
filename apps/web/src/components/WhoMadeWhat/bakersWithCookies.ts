import type { WhoMadeWhat } from '@cookie-voting/shared'
import type { PhotoCookie } from '../CookieImage/CookieImage.tsx'

/** A category as voters see it: its cookies in the voter's order. */
export interface WhoMadeWhatCategory {
  id: string
  name: string
  cookies: readonly PhotoCookie[]
  /** A bonus category: its cookies are also in a normal one. */
  bonus?: boolean
}

export interface BakerWithCookies {
  bakerId: string
  name: string
  /** Each of their cookies with its (normal) category, in category order. */
  cookies: { cookie: PhotoCookie; category: string }[]
}

/**
 * The bakers who made at least one of these cookies, by name, each with their cookies.
 * Bonus categories are left out: their cookies are already listed under a normal one.
 */
export function bakersWithCookies(
  categories: readonly WhoMadeWhatCategory[],
  { bakers, cookieBakers }: WhoMadeWhat,
): BakerWithCookies[] {
  const byBaker = new Map<string, BakerWithCookies>()
  for (const category of categories) {
    if (category.bonus) continue
    for (const cookie of category.cookies) {
      const bakerId = cookieBakers[cookie.id]
      const name = bakerId === undefined ? undefined : bakers[bakerId]
      if (bakerId === undefined || name === undefined) continue
      const entry = byBaker.get(bakerId) ?? { bakerId, name, cookies: [] }
      entry.cookies.push({ cookie, category: category.name })
      byBaker.set(bakerId, entry)
    }
  }
  return [...byBaker.values()].sort((a, b) => a.name.localeCompare(b.name))
}
