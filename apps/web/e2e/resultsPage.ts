import { expect, type Locator, type Page } from '@playwright/test'

/** The results' last slide: every cookie of every category, in one list. */
export async function openAllResults(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: '📜 All results' }).click()
  return page.getByRole('region', { name: 'All results' })
}

/** One category's rows on the All results slide, best first. */
export function cookieRows(page: Page, category: string): Locator {
  return page
    .getByRole('region', { name: 'All results' })
    .getByRole('region', { name: category, exact: true })
    .getByRole('listitem')
}

/** The Bakers card's rows on the All results slide, best first. */
export function bakerRows(page: Page): Locator {
  return page
    .getByRole('region', { name: 'All results' })
    .getByRole('region', { name: 'Artists', exact: true })
    .getByRole('listitem')
}

/** The points a results row shows ("12 pts"). */
export async function pointsOf(row: Locator): Promise<number> {
  const match = /(\d+)\s+pts?\b/.exec(await row.innerText())
  if (!match) throw new Error(`No points in: ${await row.innerText()}`)
  return Number(match[1])
}

/** Waits until a row naming `who` shows exactly `points`. */
export async function expectPoints(rows: Locator, who: string, points: number) {
  await expect
    .poll(async () => pointsOf(rows.filter({ hasText: who }).first()), { timeout: 20_000 })
    .toBe(points)
}
