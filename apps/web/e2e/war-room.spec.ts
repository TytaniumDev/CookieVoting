import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'
import { voteEverywhere, voterUid } from './ballot.ts'
import { signInAs } from './signIn.ts'

// Data comes from firebase/scripts/seed.ts: decorating-contest-2025 is open for voting with 12
// ballots, each with a pin on the war room map (the last one with no location).

const EVENT = 'decorating-contest-2025'
const CATEGORIES = ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
const emulator =
  'http://127.0.0.1:8080/v1/projects/demo-cookie-voting/databases/(default)/documents'

/** A stat tile's number, e.g. "Ballots in". */
async function stat(page: Page, label: string): Promise<number> {
  const value = page.getByText(label, { exact: true }).locator('xpath=following-sibling::p[1]')
  return Number(await value.textContent())
}

async function newVoter(browser: Browser, testInfo: TestInfo): Promise<Page> {
  return (await browser.newContext(testInfo.project.use)).newPage()
}

test('the war room shows ballots, places and voters on the site live', async ({
  page,
  browser,
}, testInfo) => {
  // One project is enough: a ballot changes the shared seed event.
  test.skip(testInfo.project.name !== 'desktop', 'Changes shared seed data')
  await signInAs(page, 'admin@example.com')
  // From the dashboard's live event card.
  await page
    .locator('div', {
      has: page.getByRole('heading', { name: 'Christmas Cookie Decorating Contest 2025' }),
    })
    .getByRole('link', { name: 'War room' })
    .last()
    .click()
  await expect(page.getByRole('heading', { name: 'War room' })).toBeVisible()
  await expect(page).toHaveURL(new RegExp(`/admin/events/${EVENT}/war-room$`))

  await expect.poll(() => stat(page, 'Ballots in')).toBeGreaterThanOrEqual(12)
  // Seattle, Austin, Chicago, Denver, Brooklyn, Portland, Atlanta, Honolulu: 8 states.
  await expect.poll(() => stat(page, 'States')).toBeGreaterThanOrEqual(8)
  await expect(
    page.getByRole('img', {
      name: /^Map of the US with \d+ ballots from \d+ places(, and \d+ (person|people) here now)?$/,
    }),
  ).toBeVisible()
  await expect(page.getByTestId('map-spot')).not.toHaveCount(0)
  await expect(page.getByText('Somewhere unknown').first()).toBeVisible()
  const ballotsBefore = await stat(page, 'Ballots in')

  // A voter opens the link: they're on the site now.
  const voter = await newVoter(browser, testInfo)
  await voter.goto(`/event/${EVENT}`)
  await expect(voter.locator('#category-heading')).toHaveText(CATEGORIES[0]!)
  await expect.poll(() => stat(page, 'Voting now')).toBeGreaterThanOrEqual(1)
  // Their visit has a random id of its own (not their uid), kept for the tab.
  const visitId = () => voter.evaluate(`sessionStorage.getItem('warRoomVisit/${EVENT}')`)
  await expect.poll(visitId).toMatch(/^\w{20}$/)
  const visit = String(await visitId())
  const stored = await fetch(`${emulator}/events/${EVENT}/viewers/${visit}`, {
    headers: { Authorization: 'Bearer owner' },
  })
  expect(stored.status).toBe(200)
  expect(JSON.stringify(await stored.json())).not.toContain(await voterUid(voter))

  // They vote: the count goes up, and their ballot gets one pin. The emulators see a local
  // address, which has no location, so it isn't on the map.
  await voteEverywhere(voter, CATEGORIES, [1, 2, 3])
  await expect(voter.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect.poll(() => stat(page, 'Ballots in')).toBeGreaterThan(ballotsBefore)
  const uid = await voterUid(voter)
  await expect
    .poll(
      async () =>
        (
          await fetch(`${emulator}/events/${EVENT}/votePinMarkers/${uid}`, {
            headers: { Authorization: 'Bearer owner' },
          })
        ).status,
    )
    .toBe(200)
})

test('on a phone, pinching zooms the war room map and not the page', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Pinching is a touch gesture')
  await signInAs(page, 'admin@example.com')
  await page.goto(`/admin/events/${EVENT}/war-room`)
  const map = page.getByRole('img', { name: /^Map of the US/ })
  await expect(map).toBeVisible()
  await map.scrollIntoViewIfNeeded()
  const box = await map.boundingBox()
  if (!box) throw new Error('The map has no size')
  const before = await page.getByTestId('map-zoom').boundingBox()

  // Real touches, through Chromium's input pipeline: two fingers spread apart.
  const cdp = await page.context().newCDPSession(page)
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const fingers = (gap: number) => [
    { x: cx - gap, y: cy, id: 0 },
    { x: cx + gap, y: cy, id: 1 },
  ]
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers(15) })
  for (const gap of [30, 45, 60]) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: fingers(gap) })
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeVisible()
  // The map grew inside its frame; the page itself didn't zoom.
  const after = await page.getByTestId('map-zoom').boundingBox()
  expect(after!.width).toBeGreaterThan(before!.width * 2)
  expect(await page.evaluate('window.visualViewport?.scale ?? 1')).toBe(1)

  await page.getByRole('button', { name: 'Zoom out' }).click()
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeHidden()
})
