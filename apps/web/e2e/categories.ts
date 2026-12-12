import { expect, type Page } from '@playwright/test'

const nameFields = (page: Page) =>
  page.getByRole('list', { name: 'Categories' }).getByLabel('Category name')

/** Waits until the Categories step lists exactly these names, in order. */
export async function expectCategoryNames(page: Page, names: string[]) {
  await expect
    .poll(
      // One read of every field: reading them one by one waits forever on a field that a
      // delete removes between the count and the read.
      () =>
        nameFields(page).evaluateAll((fields) =>
          fields.map((f) => (f as unknown as { value: string }).value),
        ),
      { timeout: 30_000 },
    )
    .toEqual(names)
}

/** Types a category's name into its field and waits for it to save. */
export async function nameCategory(page: Page, index: number, name: string) {
  await nameFields(page).nth(index).fill(name)
  await nameFields(page).nth(index).press('Enter')
  await expect(page.getByRole('button', { name: `Reorder ${name}` })).toBeAttached()
}

/** On the Categories step: adds a category by name and waits for it to save. */
export async function addCategory(page: Page, name: string) {
  const before = await nameFields(page).count()
  await page.getByLabel('New category').fill(name)
  await page.getByLabel('New category').press('Enter')
  await expect(nameFields(page)).toHaveCount(before + 1)
  await expect(page.getByRole('button', { name: `Reorder ${name}` })).toBeAttached()
}

/** On the Cookies step: uploads plate photos from `fixtures/plates` and waits for them. */
export async function uploadPhotos(page: Page, photos: string[]) {
  const tabs = page
    .getByRole('navigation', { name: 'Photos' })
    .getByRole('button', { name: /^Photo \d+/ })
  const before = await tabs.count()
  await page
    .getByLabel(/^(Upload plate photos|Add photos)$/)
    .setInputFiles(photos.map((photo) => `../../fixtures/plates/${photo}`))
  await expect(tabs).toHaveCount(before + photos.length, { timeout: 30_000 })
  // Wait for the last upload to finish, so the button is back for the next one.
  await expect(page.getByLabel('Add photos')).toBeAttached({ timeout: 30_000 })
}

/** On the Cookies step: says which category the whole photo on screen is. */
export async function setWholePhotoCategory(page: Page, name: string) {
  await page.getByLabel('Whole photo’s category').selectOption({ label: name })
  await expect(page.getByLabel('Whole photo’s category')).toHaveValue(/.+/)
}
