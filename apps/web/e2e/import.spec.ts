import type { PastEventImport } from '@cookie-voting/shared'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { bakerRows, expectPoints, openAllResults } from './resultsPage.ts'
import { signInAs } from './signIn.ts'

/** Taps a plate photo at a point given as fractions of its size. */
async function tapOn(page: Page, plate: Locator, [x, y]: [number, number]) {
  const box = await plate.boundingBox()
  if (!box) throw new Error('Plate not visible')
  await page.mouse.click(box.x + x * box.width, box.y + y * box.height)
}

test('an admin imports a past year from a Google Form and tags its cookies', async ({
  page,
}, testInfo) => {
  const name = `E2E Import ${testInfo.project.name} ${Date.now()}`
  const photo = await readFile(
    new URL('../../../fixtures/plates/4-cookies_stars.jpg', import.meta.url),
  )
  const file: PastEventImport = {
    version: 1,
    name,
    heldAt: '2024-12-21T20:00:00.000Z',
    categories: [
      {
        name: 'Stars',
        labels: ['A', 'B'],
        photo: `data:image/jpeg;base64,${photo.toString('base64')}`,
      },
    ],
    responses: [['B'], ['B'], ['A']],
  }

  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'Import a past year' }).click()
  await page.getByLabel('Choose import file').setInputFiles({
    name: 'past-year.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(file)),
  })
  await expect(page.getByText('3 votes')).toBeVisible()
  await page.getByRole('button', { name: `Import ${name}` }).click()
  // It opens on the new event, as closed, ready for its bakers.
  await expect(page).toHaveURL(/\/admin\/events\/[^/?]+/, { timeout: 30_000 })
  const eventId = page.url().match(/events\/([^/?]+)/)?.[1]
  await expect(page.getByRole('heading', { name })).toBeVisible()

  for (const baker of ['ann', 'bob']) {
    await page.getByLabel('Name', { exact: true }).fill(baker)
    await page.getByRole('button', { name: new RegExp(`^add ${baker}$`, 'i') }).click()
  }

  // Boxed in the order of the labels on the photo, each cookie takes the next one.
  await page.getByRole('button', { name: /^cookies/i }).click()
  await expect(page.getByText('Tap Ann’s cookie A')).toBeVisible()
  const plate = page.getByRole('group', { name: 'Photo 1 plate' })
  await expect(plate.locator('img')).toHaveJSProperty('complete', true)
  await plate.scrollIntoViewIfNeeded()
  await tapOn(page, plate, [0.23, 0.28])
  await expect(plate.getByRole('button', { name: 'Cookie 1, A · Ann' })).toBeVisible()
  await expect(page.getByText('Tap Bob’s cookie B')).toBeVisible()
  await tapOn(page, plate, [0.71, 0.73])
  await expect(plate.getByRole('button', { name: 'Cookie 2, B · Bob' })).toBeVisible()

  // The imported event is closed, so its results are public: Bob's cookie B won 2 votes.
  await page.goto(`/event/${eventId}/results`)
  await openAllResults(page)
  await expectPoints(bakerRows(page), 'Bob', 6)
  await expectPoints(bakerRows(page), 'Ann', 3)
})
