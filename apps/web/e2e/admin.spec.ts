import { iou, type Box } from '@cookie-voting/shared'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import {
  addCategory,
  expectCategoryNames,
  nameCategory,
  setWholePhotoCategory,
  uploadPhotos,
} from './categories.ts'
import { reloadWhenSaved } from './reload.ts'
import { signInAs } from './signIn.ts'
import { slideStage } from './stage.ts'

test('people who are not admins are turned away', async ({ page }) => {
  await signInAs(page, 'grinch@example.com')
  await expect(page.getByText('Not on the admin list')).toBeVisible()
  await page.getByRole('button', { name: /sign out/i }).click()
  await expect(page.getByRole('button', { name: /sign in with google/i })).toBeVisible()
})

test('an admin creates an event and manages its bakers', async ({ page }, testInfo) => {
  const eventName = `E2E Decorating Contest ${testInfo.project.name} ${Date.now()}`
  const newBaker = `Zed ${testInfo.project.name} ${Date.now()}`

  await signInAs(page, 'admin@example.com')
  await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()
  await expect(
    page.getByRole('link', { name: /christmas cookie decorating contest 2025/i }),
  ).toBeVisible()

  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()

  await expect(page.getByRole('heading', { name: eventName })).toBeVisible()
  await expect(page.getByRole('button', { name: /^artists/i })).toHaveAttribute(
    'aria-current',
    'step',
  )

  // Add an existing baker from the global list.
  await page.getByLabel('Name', { exact: true }).fill('ann')
  await page.getByRole('button', { name: 'Add Ann' }).click()
  await expect(page.getByRole('button', { name: 'Remove Ann' })).toBeVisible()

  // Create a brand-new baker.
  await page.getByLabel('Name', { exact: true }).fill(newBaker)
  await page.getByRole('button', { name: `Create “${newBaker}”` }).click()
  await expect(page.getByRole('button', { name: `Remove ${newBaker}` })).toBeVisible()

  // Remove one from the event.
  await page.getByRole('button', { name: 'Remove Ann' }).click()
  await expect(page.getByRole('button', { name: 'Remove Ann' })).toBeHidden()

  // The dashboard shows the next step.
  await page.getByRole('link', { name: 'Cookie Voting' }).click()
  await expect(page.getByRole('link', { name: new RegExp(eventName) })).toContainText(
    'Next: Categories',
  )
})

test('an admin renames an event from the dashboard and from its page', async ({
  page,
}, testInfo) => {
  const eventName = `E2E Rename ${testInfo.project.name} ${Date.now()}`
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByRole('heading', { name: eventName })).toBeVisible()

  // Inside the event: the pencil beside the name in the app bar.
  const insideName = `${eventName} inside`
  await page.getByRole('button', { name: `Rename ${eventName}` }).click()
  await page.getByRole('dialog', { name: 'Rename event' }).getByLabel('Event name').fill(insideName)
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByRole('heading', { name: insideName })).toBeVisible()

  // On the dashboard: the pencil on the event's card; Enter saves.
  const dashboardName = `${eventName} dashboard`
  await page.getByRole('link', { name: 'Cookie Voting' }).click()
  await page.getByRole('button', { name: `Rename ${insideName}` }).click()
  await page.getByLabel('Event name').fill(dashboardName)
  await page.getByLabel('Event name').press('Enter')
  await expect(page.getByRole('link', { name: new RegExp(dashboardName) })).toBeVisible()
  await reloadWhenSaved(page)
  await expect(page.getByRole('link', { name: new RegExp(dashboardName) })).toBeVisible()
})

test('an admin deletes an event after confirming', async ({ page }, testInfo) => {
  const eventName = `E2E Delete ${testInfo.project.name} ${Date.now()}`
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()
  await expect(page.getByRole('heading', { name: eventName })).toBeVisible()
  await page.getByRole('link', { name: 'Cookie Voting' }).click()

  // Cancelling keeps it.
  await page.getByRole('button', { name: `Delete ${eventName}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByRole('link', { name: new RegExp(eventName) })).toBeVisible()

  // Confirming removes it.
  await page.getByRole('button', { name: `Delete ${eventName}` }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete event' }).click()
  await expect(page.getByRole('link', { name: new RegExp(eventName) })).toBeHidden()
})

test('removing a baker whose cookies are tagged asks first', async ({ page }) => {
  await signInAs(page, 'admin@example.com')
  // The address admins might type lands on their events.
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Your events' })).toBeVisible()

  await page.goto('/admin/events/decorating-contest-2025?step=bakers')
  await page.getByRole('button', { name: 'Remove Ann' }).click()
  const dialog = page.getByRole('dialog', { name: 'Remove Ann?' })
  await expect(dialog.getByText(/cookies? lose/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Remove Ann' })).toBeVisible()
})

test('an admin adds, renames, reorders and deletes categories', async ({ page }, testInfo) => {
  const eventName = `E2E Categories ${testInfo.project.name} ${Date.now()}`
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()
  await page.getByRole('button', { name: /^categories/i }).click()
  // The steps stay in one row that fits, phones included (they show only the current
  // step's name), without the page itself scrolling.
  const stepper = page.getByRole('navigation', { name: 'Setup steps' })
  const first = (await stepper.getByRole('button').first().boundingBox())!
  const last = (await stepper.getByRole('button').last().boundingBox())!
  const row = (await stepper.boundingBox())!
  expect(last.y).toBe(first.y)
  expect(last.x + last.width).toBeLessThanOrEqual(row.x + row.width)
  expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  )

  // Categories are just names now (owner decision 2026-12-12): photos come in Cookies.
  await addCategory(page, 'Thumbprints')
  await addCategory(page, 'Candy')
  // Renaming saves itself, and survives a reload.
  await nameCategory(page, 1, 'Candy Canes')
  await reloadWhenSaved(page)
  await expectCategoryNames(page, ['Thumbprints', 'Candy Canes'])

  // Reorder with the keyboard: lift Candy Canes, move it up, drop.
  // dnd-kit announces each step in a live region; wait for it so keys aren't dropped.
  const announcer = page.locator('[id^="DndLiveRegion"]')
  await page.getByRole('button', { name: 'Reorder Candy Canes' }).focus()
  await page.keyboard.press('Space')
  await expect(announcer).toContainText('Candy Canes moved to position 2')
  // Phones show one column of rows; wider screens put them side by side.
  await page.keyboard.press(testInfo.project.name === 'mobile' ? 'ArrowUp' : 'ArrowLeft')
  await expect(announcer).toContainText('Candy Canes moved to position 1')
  await page.keyboard.press('Space')
  await expect(announcer).toContainText('Candy Canes dropped at position 1')
  await expectCategoryNames(page, ['Candy Canes', 'Thumbprints'])
  await reloadWhenSaved(page)
  await expectCategoryNames(page, ['Candy Canes', 'Thumbprints'])

  // Delete asks first.
  await page.getByRole('button', { name: 'Delete Candy Canes' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expectCategoryNames(page, ['Thumbprints'])
})

type Point = [number, number]

/** Taps a plate photo at a point given as fractions of its size. */
async function tapOn(page: Page, plate: Locator, [x, y]: Point) {
  const box = await plate.boundingBox()
  if (!box) throw new Error('Plate not visible')
  await page.mouse.click(box.x + x * box.width, box.y + y * box.height)
}

/** Drags from the middle of an element by (dx, dy) pixels. */
async function dragBy(page: Page, target: Locator, dx: number, dy: number) {
  const box = await target.boundingBox()
  if (!box) throw new Error('Not visible')
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + dx, y + dy, { steps: 5 })
  await page.mouse.up()
}

test('an admin adds a bonus category before any photos', async ({ page }, testInfo) => {
  const eventName = `E2E Early bonus ${testInfo.project.name} ${Date.now()}`
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()
  await page.getByRole('button', { name: /^bonus/i }).click()

  await page.getByRole('button', { name: '+ Add a bonus category' }).click()
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Best overall')
  // Best overall picks from each voter's 1st places; untick it to choose its cookies.
  const firstPlaces = page.getByRole('checkbox', { name: /1st places/ })
  await expect(firstPlaces).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /every cookie/i })).toBeHidden()
  await firstPlaces.click()
  await expect(firstPlaces).not.toBeChecked()
  await expect(page.getByText('No cookies to pick yet')).toBeVisible()
  // Every cookie: cookies tagged later join it by themselves.
  await page.getByRole('checkbox', { name: /every cookie/i }).click()
  await expect(page.getByRole('checkbox', { name: /every cookie/i })).toBeChecked()
  await expect(page.getByText('No cookies are in a category yet.', { exact: false })).toBeVisible()
  // Voting waits until it has cookies.
  await page.getByRole('button', { name: 'Next: Voting →' }).click()
  await expect(
    page.getByText(/Pick cookies for every bonus category \(Best overall has none\)/),
  ).toBeVisible()
})

test('an admin uploads an iPhone HEIC photo', async ({ page }, testInfo) => {
  // Chromium can't open HEIC itself, so this goes through the libheif fallback.
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(`E2E HEIC ${testInfo.project.name} ${Date.now()}`)
  await page.getByRole('button', { name: 'Create event' }).click()
  await page.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(page, ['4-cookies_stars.heic'])
  const photo = page.getByRole('group', { name: 'Photo 1 plate' }).locator('img')
  await expect(photo).toHaveJSProperty('complete', true)
  // Stored as an 800 × 600 JPEG, the same shape as the original.
  await expect(photo).toHaveJSProperty('naturalWidth', 800)
  await expect(photo).toHaveJSProperty('naturalHeight', 600)
})

test('an admin boxes the cookies on a plate', async ({ page }, testInfo) => {
  const eventName = `E2E Cookies ${testInfo.project.name} ${Date.now()}`
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()
  // Upload two real 12 MP phone photos; each is shrunk, stored and becomes a photo tab.
  await page.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(page, ['5-cookies_PXL_20251215_000827596.jpg', '4-cookies_stars.jpg'])
  await page
    .getByRole('navigation', { name: 'Photos' })
    .getByRole('button', { name: /^photo 2/i })
    .click()
  const plate = page.getByRole('group', { name: 'Photo 2 plate' })
  await expect(plate.locator('img')).toHaveJSProperty('complete', true)
  await plate.scrollIntoViewIfNeeded()
  const boxes = plate.getByRole('button', { name: /^cookie \d$/i })

  // Tap two cookies: each gets a box, whether or not tap-to-select has loaded.
  await tapOn(page, plate, [0.23, 0.28])
  await expect(boxes).toHaveCount(1, { timeout: 15_000 })
  // Each boxed cookie shows beside the photo as voters will see it. The first preview
  // narrows the photo, so wait for it before aiming the next tap.
  const previews = page.getByRole('region', { name: 'Cookies as voters see them' })
  await expect(previews.getByRole('img')).toHaveCount(1)
  await tapOn(page, plate, [0.71, 0.73])
  await expect(boxes).toHaveCount(2, { timeout: 15_000 })
  await expect(previews.getByRole('img')).toHaveCount(2)
  await expect(previews.getByRole('img', { name: 'Cookie 2' })).toBeVisible()

  // Grow the new box (selected) from its bottom-right corner.
  const second = plate.getByRole('button', { name: 'Cookie 2' })
  const before = (await second.boundingBox())?.width ?? 0
  await dragBy(page, plate.locator('[data-corner="se"]'), 40, 30)
  await expect.poll(async () => (await second.boundingBox())?.width).toBeGreaterThan(before + 20)

  // Saved: still there after a reload.
  await reloadWhenSaved(page)
  await expect(boxes).toHaveCount(2)

  // Delete one from the keyboard (with bakers, the box's menu has Delete too).
  await plate.getByRole('button', { name: 'Cookie 1' }).focus()
  await page.keyboard.press('Delete')
  await expect(boxes).toHaveCount(1)
  expect(await page.evaluate('document.documentElement.scrollWidth')).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  )
})

test('tapping each cookie boxes it', async ({ page }, testInfo) => {
  test.slow() // Downloads and runs the segmentation model.
  const photo = '5-cookies_candy-canes'
  const truth = JSON.parse(
    await readFile(new URL(`../../../fixtures/plates/${photo}.json`, import.meta.url), 'utf8'),
  ) as { cookies: { box: Box }[] }

  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(`E2E Tap ${testInfo.project.name} ${Date.now()}`)
  await page.getByRole('button', { name: 'Create event' }).click()
  await page.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(page, [`${photo}.jpg`])
  const plate = page.getByRole('group', { name: 'Photo 1 plate' })
  await expect(plate).toHaveAttribute('data-tap-to-select', 'ready', { timeout: 60_000 })
  await expect(plate.locator('img')).toHaveJSProperty('complete', true)
  await plate.scrollIntoViewIfNeeded()

  // Tap the middle of each cookie, as an admin would.
  for (const [i, { box }] of truth.cookies.entries()) {
    const rect = (await plate.boundingBox())!
    await page.mouse.click(
      rect.x + (box.x + box.width / 2) * rect.width,
      rect.y + (box.y + box.height / 2) * rect.height,
    )
    await expect(plate.getByRole('button', { name: /^cookie \d$/i })).toHaveCount(i + 1, {
      timeout: 15_000,
    })
  }

  // Each found box matches the hand-labelled one (ARCHITECTURE.md → Tap-to-select).
  const rect = (await plate.boundingBox())!
  const found = await Promise.all(
    (await plate.getByRole('button', { name: /^cookie \d$/i }).all()).map(async (b) => {
      const r = (await b.boundingBox())!
      return {
        x: (r.x - rect.x) / rect.width,
        y: (r.y - rect.y) / rect.height,
        width: r.width / rect.width,
        height: r.height / rect.height,
      }
    }),
  )
  // Found boxes carry 12 px of padding on every side, so compare against the label grown the same way.
  const pad = { x: 12 / rect.width, y: 12 / rect.height }
  for (const { box } of truth.cookies) {
    const padded = {
      x: box.x - pad.x,
      y: box.y - pad.y,
      width: box.width + 2 * pad.x,
      height: box.height + 2 * pad.y,
    }
    expect(Math.max(...found.map((f) => iou(f, padded)))).toBeGreaterThanOrEqual(0.8)
  }
})

test('an admin tags cookies with bakers, opens voting and then results', async ({
  page,
}, testInfo) => {
  const eventName = `E2E Voting ${testInfo.project.name} ${Date.now()}`
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(eventName)
  await page.getByRole('button', { name: 'Create event' }).click()

  // Voting is gated until everything is ready.
  await page.getByRole('button', { name: /^voting/i }).click()
  await expect(page.getByRole('button', { name: 'Open voting' })).toBeDisabled()
  await page.getByRole('link', { name: 'Add the artists' }).click()
  for (const name of ['ann', 'bob']) {
    await page.getByLabel('Name', { exact: true }).fill(name)
    await page.getByRole('button', { name: new RegExp(`^add ${name}$`, 'i') }).click()
  }
  await page.getByRole('button', { name: /^categories/i }).click()
  await addCategory(page, 'Stars')
  // Cookies: the whole photo is Stars, so each new box only needs an artist: it gets the
  // highlighted one, who then moves on.
  await page.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(page, ['4-cookies_stars.jpg'])
  await setWholePhotoCategory(page, 'Stars')
  await expect(page.getByText('Tap Ann’s cookie')).toBeVisible()
  const plate = page.getByRole('group', { name: 'Photo 1 plate' })
  await expect(plate.locator('img')).toHaveJSProperty('complete', true)
  await plate.scrollIntoViewIfNeeded()
  await tapOn(page, plate, [0.23, 0.28])
  await expect(plate.getByRole('button', { name: 'Cookie 1, Ann' })).toBeVisible()
  await expect(page.getByText('Tap Bob’s cookie')).toBeVisible()
  await tapOn(page, plate, [0.71, 0.73])
  await expect(plate.getByRole('button', { name: 'Cookie 2, Bob' })).toBeVisible()
  await expect(page.getByText('Everyone has a Stars cookie')).toBeVisible()
  await expect(page.getByRole('button', { name: /^cookies.*\(done\)/i })).toBeVisible()

  // Reassigning: tap a box, pick another baker; Ann is next again until she's tagged.
  await plate.getByRole('button', { name: 'Cookie 1, Ann' }).click()
  const menu = page.getByRole('dialog', { name: 'Who made this cookie?' })
  await expect(menu.getByRole('button', { name: 'Ann' })).toHaveAttribute('aria-pressed', 'true')
  await menu.getByRole('button', { name: 'Bob' }).click()
  await expect(plate.getByRole('button', { name: 'Cookie 1, Bob' })).toBeVisible()
  await expect(page.getByText('Tap Ann’s cookie')).toBeVisible()
  await plate.getByRole('button', { name: 'Cookie 2, Bob' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Ann' }).click()
  await expect(plate.getByRole('button', { name: 'Cookie 2, Ann' })).toBeVisible()

  // The last photo moves on to Bonus: a bonus category reuses the tagged cookies.
  await page.getByRole('button', { name: 'Next: Bonus →' }).click()
  await page.getByRole('button', { name: '+ Add a bonus category' }).click()
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Best overall')
  await expect(page.getByText('nothing to pick here', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '+ Add another' }).click()
  await expect(page.getByRole('textbox', { name: 'Name' })).toHaveValue('Most festive')
  await page.getByRole('button', { name: 'Select all' }).click()
  await expect(page.getByRole('button', { name: 'Clear all' })).toBeVisible()
  // Saved to Firestore first, then shown ticked.
  await page.getByRole('checkbox', { name: /include in total vote results/i }).click()
  await expect(page.getByRole('checkbox', { name: /include in total vote results/i })).toBeChecked()
  await page.getByRole('button', { name: 'Next: Voting →' }).click()

  // Open voting: the voter link and a live count.
  await page.getByRole('button', { name: 'Open voting' }).click()
  await expect(page.getByRole('heading', { name: 'Voting is open' })).toBeVisible()
  const eventId = page.url().match(/events\/([^/?]+)/)?.[1]
  await expect(page.getByText(`/event/${eventId}`)).toBeVisible()
  await expect(page.getByRole('img', { name: /qr code/i })).toBeVisible()
  await expect(page.getByText(/0\s*ballots so far/)).toBeVisible()

  // The dashboard shows the live event with the stage slider: tapping a stage does
  // nothing, dragging the handle opens results, then closes voting.
  await page.getByRole('link', { name: 'Cookie Voting' }).click()
  const row = page.getByRole('listitem').filter({ hasText: eventName })
  await expect(row.getByText('Voting open').first()).toBeVisible()
  await expect(row.getByText(`/event/${eventId}`)).toBeVisible()
  await expect(row.getByRole('button', { name: /open results|close voting/i })).toHaveCount(0)
  await row.getByText('Results open').click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await slideStage(page, row, 'Results open', 'Open results')
  await slideStage(page, row, 'Voting closed', 'Close voting')
  await expect(row.getByText(/ballots in all/)).toBeVisible()
})

test("one artist's photo asks for each cookie's category", async ({ page }, testInfo) => {
  await signInAs(page, 'admin@example.com')
  await page.getByRole('link', { name: 'New event' }).click()
  await page.getByLabel('Event name').fill(`E2E Baker photo ${testInfo.project.name} ${Date.now()}`)
  await page.getByRole('button', { name: 'Create event' }).click()
  await page.getByLabel('Name', { exact: true }).fill('ann')
  await page.getByRole('button', { name: /^add ann$/i }).click()
  await page.getByRole('button', { name: /^categories/i }).click()
  await addCategory(page, 'Trees')
  await addCategory(page, 'Stars')

  // A mixed photo has no chips to tag with: tap a cookie, then pick its baker, then its
  // category (owner decision 2026-12-13). Wide screens still show how far tagging has got:
  // every baker's cookie count, and the categories of the selected baker.
  const wide = testInfo.project.name === 'desktop'
  await page.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(page, ['4-cookies_stars.jpg'])
  await expect(page.getByText('Tap a cookie to tag it')).toBeVisible()
  const bakers = page.getByRole('group', { name: 'Artists' })
  if (wide) {
    await expect(bakers.getByRole('button', { name: 'Ann (0 cookies)' })).toBeVisible()
    await expect(page.getByRole('group', { name: 'Ann’s categories' })).toBeVisible()
  } else {
    await expect(bakers).toBeHidden()
    await expect(page.getByRole('group', { name: 'Categories' })).toBeHidden()
  }

  const plate = page.getByRole('group', { name: 'Photo 1 plate' })
  await expect(plate.locator('img')).toHaveJSProperty('complete', true)
  await plate.scrollIntoViewIfNeeded()
  await tapOn(page, plate, [0.23, 0.28])
  const menu = page.getByRole('dialog', { name: 'This cookie' })
  await expect(menu.getByRole('group', { name: 'Which category?' })).toBeHidden()
  await menu.getByRole('button', { name: 'Ann', exact: true }).click()
  await menu
    .getByRole('group', { name: 'Which category?' })
    .getByRole('button', { name: 'Trees' })
    .click()
  await expect(menu).toBeHidden()
  await expect(plate.getByRole('button', { name: 'Cookie 1, Ann · Trees' })).toBeVisible()
  if (wide) await expect(bakers.getByRole('button', { name: 'Ann (1 cookie)' })).toBeVisible()

  // Saying it's all Ann's leaves only the categories, ticking the ones she already has.
  await page.getByLabel('Whole photo’s artist').selectOption({ label: 'Ann' })
  if (!wide) await expect(bakers).toBeHidden()
  await expect(
    page
      .getByRole('group', { name: wide ? 'Ann’s categories' : 'Categories' })
      .getByRole('button', { name: /Trees \(1 cookie\)/ }),
  ).toBeVisible()
  await expect(page.getByText('Tap Ann’s Stars cookie')).toBeVisible()
  await tapOn(page, plate, [0.71, 0.73])
  await expect(plate.getByRole('button', { name: /^Cookie \d, Stars$/ })).toBeVisible()
  await expect(page.getByText('Ann has a cookie in every category')).toBeVisible()

  // Moving a cookie to another category is its menu.
  await plate.getByRole('button', { name: 'Cookie 1, Trees' }).click()
  await page
    .getByRole('dialog', { name: 'Which category is this cookie?' })
    .getByRole('button', { name: 'Stars' })
    .click()
  await expect(plate.getByRole('button', { name: 'Cookie 1, Stars' })).toBeVisible()
  await expect(page.getByText('Tap Ann’s Trees cookie')).toBeVisible()
  await page.getByRole('button', { name: /^voting/i }).click()
  await expect(
    page.getByRole('link', { name: /Give every category a cookie \(Trees has none\)/ }),
  ).toBeVisible()
})
