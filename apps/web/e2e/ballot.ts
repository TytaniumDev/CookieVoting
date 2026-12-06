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
 * From the ballot's start page: gives the medals in `picks` (cookie numbers as the voter
 * sees them, 1st place first) in every category, then submits from the review.
 */
export async function voteEverywhere(
  page: Page,
  categories: readonly string[],
  picks: readonly [number, number, number],
) {
  await page.getByRole('button', { name: 'Start voting' }).click()
  for (const name of categories) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    const places: Place[] = ['1st', '2nd', '3rd']
    for (const [i, place] of places.entries()) await giveMedal(page, picks[i]!, place)
    await page.getByRole('button', { name: /next category|review my votes/i }).click()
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
