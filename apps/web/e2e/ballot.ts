import { expect, type Page } from '@playwright/test'

export type Place = '1st' | '2nd' | '3rd'

/** Shows `cookie` (by its thumbnail) and gives it the medal for `place`. */
export async function giveMedal(page: Page, cookie: number, place: Place) {
  await page.getByRole('button', { name: new RegExp(`^Show cookie ${cookie}\\b`) }).click()
  await page
    .getByRole('group', { name: `Give cookie ${cookie} a medal` })
    .getByRole('button', { name: new RegExp(`^${place} place`) })
    .click()
}

/**
 * A bonus category on the ballot and the voter's one pick in it: a cookie number, `own`
 * for a cookie number in Best overall's "Choose your own" grid, or null to skip.
 */
export interface BonusVote {
  name: string
  pick: number | { own: number } | null
}

/** The gold page of a bonus category (`data-bonus`), as Safari's toolbars see it. */
export const GOLD = 'rgb(217, 171, 58)'

/**
 * From the voter link (the first category): gives the medals in `picks` (cookie numbers as
 * the voter sees them, 1st place first) in every category, then votes or skips in each
 * bonus category, on its gold page, and submits from the review.
 */
export async function voteEverywhere(
  page: Page,
  categories: readonly string[],
  picks: readonly [number, number, number],
  bonuses: readonly BonusVote[] = [],
) {
  for (const name of categories) {
    // The ballot's own heading: arriving from the results, theirs can still be on screen.
    await expect(page.locator('#category-heading')).toHaveText(name)
    const places: Place[] = ['1st', '2nd', '3rd']
    for (const [i, place] of places.entries()) await giveMedal(page, picks[i]!, place)
    await page.getByRole('button', { name: /next category|review my votes/i }).click()
  }
  for (const { name, pick } of bonuses) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await expect(page.locator('body')).toHaveCSS('background-color', GOLD)
    const next = page.getByRole('button', { name: /^(skip|next category →|review my votes)$/i })
    await expect(next).toHaveText('Skip')
    if (typeof pick === 'object' && pick !== null) {
      await page.getByRole('button', { name: /Choose your own/ }).click()
      const grid = page.getByRole('dialog', { name: 'Choose your own' })
      await grid.getByRole('button', { name: `Cookie ${pick.own}`, exact: true }).click()
      await expect(grid).toBeHidden()
      await expect(next).not.toHaveText('Skip')
    } else if (pick !== null) {
      await page.getByRole('button', { name: new RegExp(`^Show cookie ${pick}\\b`) }).click()
      await page
        .getByRole('group', { name: `Give cookie ${pick} a medal` })
        .getByRole('button', { name: /^My pick/ })
        .click()
      await expect(next).not.toHaveText('Skip')
    }
    await next.click()
  }
  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()
  await page.getByRole('button', { name: 'Submit my votes' }).click()
}

/** The voter's anonymous user id (their ballot's id), as Firebase Auth keeps it. */
export async function voterUid(page: Page): Promise<string> {
  // A string, because the E2E specs compile without the DOM types.
  const uid = await page.evaluate(`
    new Promise((resolve, reject) => {
      const open = indexedDB.open('firebaseLocalStorageDb')
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const request = open.result
          .transaction('firebaseLocalStorage')
          .objectStore('firebaseLocalStorage')
          .getAll()
        request.onerror = () => reject(request.error)
        request.onsuccess = () => resolve(request.result[0]?.value?.uid)
      }
    })
  `)
  if (typeof uid !== 'string') throw new Error('Not signed in')
  return uid
}
