import { devices, expect, test } from '@playwright/test'
import { addCategory, expectCategoryNames, nameCategory, uploadPhotos } from './categories.ts'
import { signInAs } from './signIn.ts'

// Owner requirement (2026-10-13): start an event on a phone, carry on from a laptop
// or another admin's device, with every screen kept in sync.
test('two admins on a phone and a laptop set up one event together', async ({
  page: phone,
  browser,
}, testInfo) => {
  // This test brings its own laptop, so one project is enough.
  test.skip(testInfo.project.name !== 'mobile', 'Covers both devices itself')
  test.slow()
  const laptopContext = await browser.newContext({
    ...devices['Desktop Chrome'],
    baseURL: testInfo.project.use.baseURL,
  })
  const laptop = await laptopContext.newPage()

  // Phone: create the event, add a category and upload every plate photo at once.
  await signInAs(phone, 'admin@example.com')
  await phone.getByRole('link', { name: 'New event' }).click()
  await phone.getByLabel('Event name').fill(`E2E Handoff ${Date.now()}`)
  await phone.getByRole('button', { name: 'Create event' }).click()
  await phone.getByRole('button', { name: /^categories/i }).click()
  await addCategory(phone, 'Plates')

  // Laptop: a co-admin opens the same link and renames the category.
  await signInAs(laptop, 'elf@example.com')
  await laptop.goto(phone.url())
  await expectCategoryNames(laptop, ['Plates'])
  await nameCategory(laptop, 0, 'Stars')
  await expectCategoryNames(phone, ['Stars'])

  await phone.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(phone, ['4-cookies_stars.jpg', '5-cookies_candy-canes.jpg'])

  // Both box cookies on the same photo: both are kept, and both screens agree. (Merging
  // edits that truly race is unit tested in packages/shared/src/cookies.test.ts.)
  for (const page of [phone, laptop]) {
    await page.getByRole('button', { name: /^cookies/i }).click()
    await page
      .getByRole('navigation', { name: 'Photos' })
      .getByRole('button', { name: /^photo 1/i })
      .click()
  }
  // The laptop says the whole photo is Stars; the phone stops asking for categories.
  await laptop.getByLabel('Whole photo’s category').selectOption({ label: 'Stars' })
  await expect(phone.getByLabel('Whole photo’s category')).toHaveValue(/.+/)
  const phonePlate = phone.getByRole('group', { name: 'Photo 1 plate' })
  const laptopPlate = laptop.getByRole('group', { name: 'Photo 1 plate' })
  await expect(laptopPlate.locator('img')).toHaveJSProperty('complete', true)
  const cookies = /^cookie \d/i
  // Add cookie is the keyboard way in: it shows when focused.
  await Promise.all(
    [phone, laptop].map(async (page) => {
      await page.getByRole('button', { name: 'Add cookie' }).focus()
      await page.keyboard.press('Enter')
    }),
  )
  await expect(phonePlate.getByRole('button', { name: cookies })).toHaveCount(2)
  await expect(laptopPlate.getByRole('button', { name: cookies })).toHaveCount(2)

  // A delete on the laptop shows up on the phone without a reload.
  await laptopPlate.getByRole('button', { name: cookies }).first().focus()
  await laptop.keyboard.press('Delete')
  await expect(phonePlate.getByRole('button', { name: cookies })).toHaveCount(1)

  // The laptop adds a baker; the phone's Cookies step asks for her cookie straight away.
  await laptop.getByRole('button', { name: /^bakers/i }).click()
  await laptop.getByLabel('Name', { exact: true }).fill('ann')
  await laptop.getByRole('button', { name: /^add ann$/i }).click()
  await expect(phone.getByText('Tap Ann’s cookie')).toBeVisible()

  // The phone tags the cookie; the laptop sees who baked it.
  await phonePlate.getByRole('button', { name: cookies }).click()
  await phone
    .getByRole('dialog', { name: /who baked/i })
    .getByRole('button', { name: 'Ann' })
    .click()
  await laptop.getByRole('button', { name: /^cookies/i }).click()
  await laptop
    .getByRole('navigation', { name: 'Photos' })
    .getByRole('button', { name: /^photo 1/i })
    .click()
  await expect(laptopPlate.getByRole('button', { name: /^cookie \d, ann$/i })).toBeVisible()

  // The laptop finishes the second photo; the phone opens voting and the laptop follows.
  await laptop
    .getByRole('navigation', { name: 'Photos' })
    .getByRole('button', { name: /^photo 2/i })
    .click()
  await laptop.getByLabel('Whole photo’s category').selectOption({ label: 'Stars' })
  const laptopPlate2 = laptop.getByRole('group', { name: 'Photo 2 plate' })
  await expect(laptopPlate2.locator('img')).toHaveJSProperty('complete', true)
  await laptop.getByRole('button', { name: 'Add cookie' }).focus()
  await laptop.keyboard.press('Enter')
  // Ann already has a Stars cookie, so nobody is suggested: the menu asks.
  await laptop
    .getByRole('dialog', { name: /who baked/i })
    .getByRole('button', { name: 'Ann' })
    .click()
  await expect(laptopPlate2.getByRole('button', { name: /^cookie \d, ann$/i })).toBeVisible()
  await phone.getByRole('button', { name: /^voting/i }).click()
  await phone.getByRole('button', { name: 'Open voting' }).click()
  // The laptop stays on its step (no yanking mid-task), but its stepper and Voting step update.
  await expect(laptop.getByRole('button', { name: /^voting.*\(done\)/i })).toBeVisible()
  await laptop.getByRole('button', { name: /^voting/i }).click()
  await expect(laptop.getByRole('heading', { name: 'Voting is open' })).toBeVisible()

  await laptopContext.close()
})
