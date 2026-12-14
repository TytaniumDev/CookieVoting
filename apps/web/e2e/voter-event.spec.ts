import { expect, test } from '@playwright/test'
import { giveMedal, voteEverywhere } from './ballot.ts'

// Data comes from firebase/scripts/seed.ts. Each test gets a fresh browser context, so
// a fresh anonymous voter.

test('a voter ranks every category and submits once', async ({ page }) => {
  // The link opens straight on the first category (no start page), with no Back button.
  await page.goto('/event/decorating-contest-2025')
  await expect(page.getByRole('banner')).toContainText('Christmas Cookie Decorating Contest 2025')
  await expect(page.getByText('Category 1 of 6')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeHidden()
  // Safari 26 tints its toolbars from the page background: cranberry on the ballot.
  const cranberry = 'rgb(159, 29, 43)'
  for (const root of ['html', 'body']) {
    await expect(page.locator(root)).toHaveCSS('background-color', cranberry)
  }

  const categories = ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
  for (const [i, name] of categories.entries()) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await expect(page.getByText(`Category ${i + 1} of ${categories.length}`)).toBeVisible()
    const next = page.getByRole('button', { name: /next category|review my votes|to go on/i })
    // Every category needs all three medals (owner decision Q3), in any order.
    await giveMedal(page, 1, '2nd')
    await giveMedal(page, 3, '1st')
    await expect(next).toBeDisabled()
    await expect(next).toHaveText('Give out 1 more medal to go on')
    await giveMedal(page, 2, '3rd')
    await expect(page.getByRole('button', { name: 'Show cookie 3, your 1st place' })).toBeVisible()
    await next.click()
  }

  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()
  await expect(page.getByRole('img', { name: '1st place' })).toHaveCount(categories.length)
  // Change one: back to Stars, move the 3rd place medal to cookie 4, straight back to the review.
  await page.getByRole('button', { name: 'Change Stars' }).click()
  await giveMedal(page, 4, '3rd')
  await expect(page.getByRole('button', { name: 'Show cookie 2', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Review my votes' }).click()
  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()

  // Sent from the bottom of the review, the waiting room still opens at the top.
  await page.evaluate('window.scrollTo({ top: document.body.scrollHeight })')
  await expect.poll(() => page.evaluate('window.scrollY')).toBeGreaterThan(0)
  // The app bar stays pinned to the top while scrolling.
  expect((await page.getByRole('banner').boundingBox())?.y).toBe(0)
  await page.getByRole('button', { name: 'Submit my votes' }).click()
  // The waiting room: one of three scenes at random, then the voter's picks.
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect.poll(() => page.evaluate('window.scrollY')).toBe(0)
  await expect(page.getByRole('img', { name: '1st place' })).toHaveCount(categories.length)

  // Same device later: still voted, no second ballot.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(page.getByText(/^Category \d+ of/)).toBeHidden()
})

test('picks survive a reload before the ballot is sent', async ({ page }) => {
  await page.goto('/event/decorating-contest-2025')
  await expect(page.getByRole('heading', { name: 'Gingerbread People' })).toBeVisible()
  await giveMedal(page, 1, '1st')
  await giveMedal(page, 2, '2nd')
  await giveMedal(page, 3, '3rd')
  await page.getByRole('button', { name: 'Next category →' }).click()
  await expect(page.getByRole('heading', { name: 'Stars' })).toBeVisible()
  await giveMedal(page, 4, '1st')

  // The phone drops the tab: the voter is back on the category they were on, picks kept.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Stars' })).toBeVisible()
  await expect(page.getByText('Category 2 of 6')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show cookie 4, your 1st place' })).toBeVisible()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Gingerbread People' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show cookie 2, your 2nd place' })).toBeVisible()
  await page.getByRole('button', { name: 'Next category →' }).click()

  const rest = ['Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
  for (const name of rest) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    // Stars already has cookie 4 in 1st; every plate has at least 4 cookies.
    if (name !== 'Stars') await giveMedal(page, 3, '1st')
    await giveMedal(page, 1, '2nd')
    await giveMedal(page, 2, '3rd')
    await page.getByRole('button', { name: /next category|review my votes/i }).click()
  }
  // A reload on the review stays on the review.
  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()
  await expect(page.getByRole('img', { name: '1st place' })).toHaveCount(6)
  await page.getByRole('button', { name: 'Submit my votes' }).click()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()

  // Once sent, the device keeps no draft.
  const drafts = await page.evaluate(
    'Object.keys(localStorage).filter((k) => k.startsWith("cookie-voting:ballot-draft:")).length',
  )
  expect(drafts).toBe(0)
})

test("the phone's Back steps back through the ballot, and a change from the review returns to it", async ({
  page,
}) => {
  await page.goto('/event/decorating-contest-2025')
  const categories = ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
  for (const name of categories.slice(0, 2)) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await giveMedal(page, 1, '1st')
    await giveMedal(page, 2, '2nd')
    await giveMedal(page, 3, '3rd')
    await page.getByRole('button', { name: 'Next category →' }).click()
  }
  // Back (the browser's, as on a phone) steps through the categories, picks kept…
  await expect(page.getByRole('heading', { name: 'Candy Canes' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { name: 'Stars' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show cookie 1, your 1st place' })).toBeVisible()
  await page.goBack()
  // …to the first category, where the ballot starts.
  await expect(page.getByRole('heading', { name: 'Gingerbread People' })).toBeVisible()
  await expect(page).toHaveURL(/\/event\/decorating-contest-2025$/)
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Stars' })).toBeVisible()
  await page.getByRole('button', { name: 'Next category →' }).click()

  for (const name of categories.slice(2)) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await giveMedal(page, 1, '1st')
    await giveMedal(page, 2, '2nd')
    await giveMedal(page, 3, '3rd')
    await page.getByRole('button', { name: /next category|review my votes/i }).click()
  }
  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()

  // Changing a category from the review goes back to the review, not on to the next one.
  await page.getByRole('button', { name: 'Change Stars' }).click()
  await expect(page.getByRole('heading', { name: 'Stars' })).toBeVisible()
  await giveMedal(page, 4, '3rd')
  await page.getByRole('button', { name: 'Review my votes' }).click()
  await expect(page.getByRole('heading', { name: 'Check your votes' })).toBeVisible()

  // Once sent, Back leaves the event rather than reopening each sent category.
  await page.getByRole('button', { name: 'Submit my votes' }).click()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(page).toHaveURL(/\/event\/decorating-contest-2025$/)
})

test('a voter changes a category from the waiting room', async ({ page }) => {
  await page.goto('/event/decorating-contest-2025')
  const categories = ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
  for (const name of categories) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await giveMedal(page, 1, '1st')
    await giveMedal(page, 2, '2nd')
    await giveMedal(page, 3, '3rd')
    await page.getByRole('button', { name: /next category|review my votes/i }).click()
  }
  await page.getByRole('button', { name: 'Submit my votes' }).click()
  // The review screen has a "Change Stars" too; wait for the waiting room.
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()

  const stars = page.getByRole('button', { name: 'Change Stars' })
  await expect(stars.getByRole('img', { name: 'Cookie 4' })).toBeHidden()
  await stars.click()
  await expect(page.getByText('Change your picks')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Stars' })).toBeVisible()
  // The sent picks are there to change: move 3rd place to cookie 4.
  await expect(page.getByRole('button', { name: 'Show cookie 3, your 3rd place' })).toBeVisible()
  await giveMedal(page, 4, '3rd')
  // Saving goes straight back to the waiting room: the ballot never flashes up while the
  // change is on its way to the server.
  await page.evaluate(`
    new MutationObserver(() => {
      if (document.body.textContent.includes('Category 1 of')) {
        document.body.dataset.flashedBallot = 'true'
      }
    }).observe(document.body, { childList: true, subtree: true })
  `)
  await page.getByRole('button', { name: 'Save my picks' }).click()

  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(page.locator('body')).not.toHaveAttribute('data-flashed-ballot', 'true')
  await expect(
    page.getByRole('button', { name: 'Change Stars' }).getByRole('img', { name: 'Cookie 4' }),
  ).toBeVisible()
  // Saved on the server, not just on screen.
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Change Stars' }).getByRole('img', { name: 'Cookie 4' }),
  ).toBeVisible()

  // Back leaves a category unchanged.
  await page.getByRole('button', { name: 'Change Trees' }).click()
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
})

test('seeing who made what locks the picks first', async ({ page }) => {
  await page.goto('/event/decorating-contest-2025')
  await voteEverywhere(
    page,
    ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats'],
    [1, 2, 3],
  )
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()

  // A warning first; Not yet leaves the picks open to change.
  await page.getByRole('button', { name: 'See who made what' }).click()
  await expect(page.getByRole('heading', { name: 'Lock in your picks?' })).toBeVisible()
  await page.getByRole('button', { name: 'Not yet' }).click()
  await expect(page.getByRole('button', { name: 'Change Stars' })).toBeVisible()

  await page.getByRole('button', { name: 'See who made what' }).click()
  await page.getByRole('button', { name: 'Lock my picks' }).click()
  await expect(page.getByRole('heading', { name: 'Who made what' })).toBeVisible()
  const bakers = page.getByRole('region', { name: 'Artists' })
  await expect(bakers.getByText('Ann', { exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Stars' })).toBeVisible()
  // No votes or points before results open.
  await expect(page.getByText(/\d+ pts?\b/)).toBeHidden()

  // Back to the waiting room: the picks are locked in, even after a reload.
  await page.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await page.reload()
  await expect(page.getByText(/Locked in/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Change Stars' })).toBeHidden()
  // Looking again doesn't ask again.
  await page.getByRole('button', { name: 'See who made what' }).click()
  await expect(page.getByRole('heading', { name: 'Who made what' })).toBeVisible()
})

test('results open: choose to vote or go to the results', async ({ page }) => {
  // Bake-off 2024 has results open: someone who hasn't voted picks between voting and the
  // results (owner, 2026-12-13). Going to the results warns that voting is then off.
  await page.goto('/event/decorating-contest-2024')
  await page.getByRole('button', { name: 'Vote', exact: true }).click()
  await expect(page.getByText('Category 1 of 2')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Give out all 3 medals to go on' })).toBeDisabled()
})

test('results open: continuing to the results locks voting on this device', async ({ page }) => {
  await page.goto('/event/decorating-contest-2024')
  await page.getByRole('button', { name: 'Continue to results' }).click()
  await expect(page.getByText(/won’t be able to vote/)).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Continue to results' }).click()
  await expect(page).toHaveURL(/\/event\/decorating-contest-2024\/results/)
  await expect(page.getByRole('link', { name: /Vote now/ })).toBeHidden()
  // The vote link now goes straight to the results.
  await page.goto('/event/decorating-contest-2024')
  await expect(page).toHaveURL(/\/results/)
})

test('scrolling the photo moves between cookies', async ({ page }) => {
  await page.goto('/event/decorating-contest-2025')
  await expect(page.getByRole('group', { name: 'Give cookie 1 a medal' })).toBeVisible()
  // The photos are a snapping row that scrolls sideways (a swipe on phones); the
  // thumbnails and medal buttons follow it. Arrow keys scroll it the same way.
  await page.getByRole('region', { name: 'Cookies' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('group', { name: 'Give cookie 2 a medal' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show cookie 2' })).toHaveAttribute(
    'aria-current',
    'true',
  )
  await page.getByRole('button', { name: 'Next cookie' }).click()
  await expect(page.getByRole('group', { name: 'Give cookie 3 a medal' })).toBeVisible()
  await page.getByRole('button', { name: 'Previous cookie' }).click()
  await expect(page.getByRole('group', { name: 'Give cookie 2 a medal' })).toBeVisible()
})

test('voting not open yet', async ({ page }) => {
  await page.goto('/event/holiday-party-2026')
  await expect(page.getByText(/voting isn't open yet/i)).toBeVisible()
})

test('unknown events say so', async ({ page }) => {
  await page.goto('/event/no-such-event')
  await expect(page.getByRole('status').filter({ hasText: 'Event not found' })).toBeVisible()
})

test('a voter gets to the waiting room even when live updates stall', async ({ page, context }) => {
  await page.goto('/event/decorating-contest-2025')
  const categories = ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
  for (const name of categories) {
    await expect(page.getByRole('heading', { name })).toBeVisible()
    await giveMedal(page, 1, '1st')
    await giveMedal(page, 2, '2nd')
    await giveMedal(page, 3, '3rd')
    await page.getByRole('button', { name: /next category|review my votes/i }).click()
  }
  // What phones reported: the live-update connection drops and its reconnects never get
  // an answer, while writes still go through. Hold every new listen request, then make
  // Firestore reconnect by dropping the network for a moment.
  await page.route('**/google.firestore.v1.Firestore/Listen/**', () => {})
  await context.setOffline(true)
  await context.setOffline(false)

  await page.getByRole('button', { name: 'Submit my votes' }).click()
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(page.getByRole('img', { name: '1st place' })).toHaveCount(categories.length)

  // A change saves and shows straight away too.
  await page.getByRole('button', { name: 'Change Stars' }).click()
  await giveMedal(page, 4, '3rd')
  await page.getByRole('button', { name: 'Save my picks' }).click()
  await expect(
    page.getByRole('button', { name: 'Change Stars' }).getByRole('img', { name: 'Cookie 4' }),
  ).toBeVisible()

  // Both reached the server.
  await page.unrouteAll({ behavior: 'ignoreErrors' })
  await page.reload()
  await expect(
    page.getByRole('button', { name: 'Change Stars' }).getByRole('img', { name: 'Cookie 4' }),
  ).toBeVisible()
})
