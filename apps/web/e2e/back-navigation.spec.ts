import { expect, test } from '@playwright/test'
import { voteEverywhere } from './ballot.ts'
import { openAllResults } from './resultsPage.ts'
import { signInAs } from './signIn.ts'

// The browser's Back and Forward, as on a phone (Android's button, the iPhone's swipe from
// the edge). The ballot's own screens are covered in voter-event.spec.ts.

test('Back closes the results pop-ups one at a time, without leaving the results', async ({
  page,
}) => {
  // Arrive the way a voter does: the event page links to the results.
  await page.goto('/event/bake-off-2024')
  await page.getByRole('link', { name: 'See the results' }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const all = await openAllResults(page)
  const dialogs = page.locator('dialog[open]')

  // A cookie's votes.
  await all
    .getByRole('button', { name: /See its votes/ })
    .first()
    .click()
  await expect(dialogs).toHaveCount(1)
  await page.goBack()
  await expect(dialogs).toHaveCount(0)
  await expect(page).toHaveURL(/\/results$/)
  // Forward doesn't land on a dead entry: the next Back leaves the results.
  await page.goForward()
  await expect(dialogs).toHaveCount(0)

  // A baker's cookies, with a cookie's votes on top: Back closes the top one only.
  await all
    .getByRole('region', { name: 'Bakers', exact: true })
    .getByRole('button', { name: /See their cookies/ })
    .first()
    .click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /See its votes/ })
    .first()
    .click()
  await expect(dialogs).toHaveCount(2)
  await page.goBack()
  await expect(dialogs).toHaveCount(1)
  // Closed with ✕ instead, its entry goes too: Back then leaves the results.
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(dialogs).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(/\/event\/bake-off-2024$/)
})

test('after a reload with a pop-up open, Back leaves the results', async ({ page }) => {
  await page.goto('/event/bake-off-2024')
  await page.getByRole('link', { name: 'See the results' }).click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const all = await openAllResults(page)
  await all
    .getByRole('button', { name: /See its votes/ })
    .first()
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: /\d+ votes?$/ })).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/event\/bake-off-2024$/)
})

test('a late voter goes from the results to vote and back, and Back then leaves', async ({
  page,
}) => {
  // Whatever the voter was on before the results link: Back from the results goes there.
  await page.goto('/page-before')
  await page.goto('/event/bake-off-2024/results')
  await page.getByRole('link', { name: /Vote now/ }).click()
  await voteEverywhere(page, ['Gingerbread', 'Mixed Shapes'], [1, 2, 3])
  await page.getByRole('link', { name: 'View results' }).click()
  await expect(page.getByRole('heading', { name: /\d+ votes?$/ })).toBeVisible()
  // Not the event page, which would only send them on to the results again.
  await page.goBack()
  await expect(page).toHaveURL(/\/page-before$/)
})

test('once votes are sent, Forward does not reopen the ballot', async ({ page }) => {
  await page.goto('/event/bake-off-2025')
  await voteEverywhere(
    page,
    ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats'],
    [1, 2, 3],
  )
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(page).toHaveURL(/\/event\/bake-off-2025$/)
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(page).toHaveURL(/\/event\/bake-off-2025$/)
})

test('admin Back: past a new event to the events, and through setup steps, plates and pop-ups', async ({
  page,
}, testInfo) => {
  await signInAs(page, 'admin@example.com')
  await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()

  // Creating an event replaces its form, so Back goes to the events, not an empty form.
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(`E2E Back ${testInfo.project.name} ${Date.now()}`)
  await page.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByRole('button', { name: /^bakers/i })).toHaveAttribute(
    'aria-current',
    'step',
  )
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()

  // Each step and plate is a history entry (owner decision 2026-12-08).
  await page.goto('/admin/events/bake-off-2025')
  const step = (name: string) => page.getByRole('button', { name: new RegExp(`^.?${name}`) })
  await step('Categories').click()
  await step('Cookies').click()
  await expect(step('Cookies')).toHaveAttribute('aria-current', 'step')
  await page.getByRole('button', { name: /^Next plate: Stars/ }).click()
  await expect(page).toHaveURL(/category=/)
  await page.goBack()
  await expect(page).not.toHaveURL(/category=/)
  await expect(step('Cookies')).toHaveAttribute('aria-current', 'step')
  await page.goBack()
  await expect(step('Categories')).toHaveAttribute('aria-current', 'step')

  // Back closes a photo or a question rather than leaving the step.
  await page
    .getByRole('button', { name: /^Enlarge photo of/ })
    .first()
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page
    .getByRole('button', { name: /^Delete / })
    .first()
    .click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(step('Categories')).toHaveAttribute('aria-current', 'step')
  await expect(page.getByRole('button', { name: /^Delete Gingerbread People/ })).toBeVisible()
})
