import { stableShuffle } from '@cookie-voting/shared'
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'
import { voteEverywhere, voterUid, type BonusVote } from './ballot.ts'
import { addCategory, setWholePhotoCategory, uploadPhotos } from './categories.ts'
import { expectedResults, readEvent, type StoredEvent } from './emulatorData.ts'
import { bakerRows, cookieRows, expectPoints, openAllResults } from './resultsPage.ts'
import { signInAs } from './signIn.ts'
import { slideStage } from './stage.ts'

// A whole event, start to finish, the way it runs on the day: an admin builds it from
// nothing, a crowd votes on their own phones (some at the same moment), the admin opens
// results, a straggler votes late, and the admin hides results and closes voting again.
// The results on screen are checked against a tally worked out here from the ballots
// the app stored, so a scoring or display bug can't hide behind the app's own numbers.

const BAKERS = ['Ann', 'Bob', 'Carmen']
const CATEGORIES = [
  // The category's name, its plate photo and the cookies to tap (as fractions of it).
  {
    name: 'Stars',
    photo: '4-cookies_stars.jpg',
    taps: [
      [0.36, 0.27],
      [0.72, 0.25],
      [0.38, 0.74],
    ],
  },
  {
    name: 'Sugar Trio',
    photo: '3-cookies_PXL_20251215_000325176.jpg',
    taps: [
      [0.2, 0.56],
      [0.49, 0.54],
      [0.79, 0.61],
    ],
  },
] as const
const NAMES = CATEGORIES.map((c) => c.name)
/** The bonus category: voters pick one of their own 1st places, choose their own, or skip it. */
const BEST = 'Best overall'
const best = (pick: BonusVote['pick']): BonusVote[] => [{ name: BEST, pick }]

/** A voter's medals: cookie numbers as that voter sees them, 1st place first. */
type Picks = [number, number, number]

async function newVoter(browser: Browser, testInfo: TestInfo): Promise<Page> {
  // Each context is its own phone: its own anonymous sign-in, so its own ballot.
  return (await browser.newContext(testInfo.project.use)).newPage()
}

async function tapOn(page: Page, plateName: string, [x, y]: readonly [number, number]) {
  const plate = page.getByRole('group', { name: `${plateName} plate` })
  await expect(plate).toBeVisible()
  await expect(plate.locator('img')).toHaveJSProperty('complete', true)
  await plate.scrollIntoViewIfNeeded()
  const box = (await plate.boundingBox())!
  await page.mouse.click(box.x + x * box.width, box.y + y * box.height)
}

/** The admin's whole setup, from the dashboard to voting open. Returns the event id. */
async function setUpEvent(admin: Page, eventName: string): Promise<string> {
  await signInAs(admin, 'admin@example.com')
  await admin.getByRole('link', { name: 'New event' }).click()
  await admin.getByLabel('Event name').fill(eventName)
  await admin.getByRole('button', { name: 'Create event' }).click()
  await expect(admin.getByRole('heading', { name: eventName })).toBeVisible()
  await expect(admin.getByRole('heading', { name: /bakers in this event/i })).toBeVisible()

  for (const name of BAKERS) {
    await admin.getByLabel('Name', { exact: true }).fill(name)
    await admin.getByRole('button', { name: `Add ${name}`, exact: true }).click()
    await expect(admin.getByRole('button', { name: `Remove ${name}` })).toBeVisible()
  }

  await admin.getByRole('button', { name: /^categories/i }).click()
  for (const { name } of CATEGORIES) await addCategory(admin, name)

  // Every plate photo goes up at once. Each is one category's plate: say which, then
  // tapping a cookie boxes it and tags it with the highlighted baker.
  await admin.getByRole('button', { name: /^cookies/i }).click()
  await uploadPhotos(
    admin,
    CATEGORIES.map((c) => c.photo),
  )
  for (const [plateIndex, { name, taps }] of CATEGORIES.entries()) {
    const photo = `Photo ${plateIndex + 1}`
    await admin
      .getByRole('navigation', { name: 'Photos' })
      .getByRole('button', { name: new RegExp(`^${photo}`) })
      .click()
    await setWholePhotoCategory(admin, name)
    const plate = admin.getByRole('group', { name: `${photo} plate` })
    for (const [i, tap] of taps.entries()) {
      await expect(admin.getByText(`Tap ${BAKERS[i]}’s cookie`)).toBeVisible()
      await tapOn(admin, photo, tap)
      await expect(
        plate.getByRole('button', { name: `Cookie ${i + 1}, ${BAKERS[i]}` }),
      ).toBeVisible({ timeout: 15_000 })
    }
    await expect(admin.getByText(new RegExp(`everyone has a ${name} cookie`, 'i'))).toBeVisible()
  }
  await admin.getByRole('button', { name: 'Next: Bonus →' }).click()
  // Best overall picks from each voter's 1st places by itself; nothing to choose.
  await admin.getByRole('button', { name: '+ Add a bonus category' }).click()
  await expect(admin.getByRole('textbox', { name: 'Name' })).toHaveValue(BEST)
  await expect(admin.getByRole('checkbox', { name: /1st places/ })).toBeChecked()
  await admin.getByRole('button', { name: 'Next: Voting →' }).click()

  await admin.getByRole('button', { name: 'Open voting' }).click()
  await expect(admin.getByRole('heading', { name: 'Voting is open' })).toBeVisible()
  await expect(admin.getByText(/0\s*ballots so far/)).toBeVisible()
  return admin.url().match(/events\/([^/?]+)/)![1]!
}

/**
 * Each voter's cookies come in their own shuffled order, and their ballot records it.
 * Best overall holds one of the voter's own 1st places, the cookie they chose themselves, or
 * nothing if they skipped it.
 */
function expectShuffledPicks(
  event: StoredEvent,
  uid: string,
  picks: Picks,
  bestPick: BonusVote['pick'],
) {
  const ballot = event.ballots[uid]!
  const firsts = new Set<string>()
  for (const category of event.categories) {
    if (category.bonus) continue
    const seen = stableShuffle(category.cookieIds, `${uid}:${category.id}`, (id) => id)
    expect(ballot[category.id]).toEqual(picks.map((n) => seen[n - 1]))
    firsts.add(seen[picks[0] - 1]!)
  }
  const overall = event.categories.find((c) => c.fromFirstPlaces)!
  const pick = ballot[overall.id] ?? []
  expect(pick).toHaveLength(bestPick === null ? 0 : 1)
  if (typeof bestPick === 'number') expect(firsts).toContain(pick[0])
  // "Choose your own" shows every cookie, in this voter's own order.
  if (typeof bestPick === 'object' && bestPick !== null) {
    const seen = stableShuffle(overall.cookieIds, `${uid}:${overall.id}`, (id) => id)
    expect(pick).toEqual([seen[bestPick.own - 1]])
  }
}

/** Every number on All results matches a tally of the stored ballots. */
async function expectResultsMatch(page: Page, eventId: string, ballots: number) {
  let event = await readEvent(eventId)
  await expect
    .poll(async () => Object.keys((event = await readEvent(eventId)).ballots).length)
    .toBe(ballots)
  const expected = expectedResults(event)

  await expect(page.getByRole('heading', { name: `${ballots} votes` }).first()).toBeVisible({
    timeout: 20_000,
  })
  await openAllResults(page)
  for (const category of expected.categories) {
    await expect(cookieRows(page, category.name)).toHaveCount(category.standings.length)
    if (category.bonus) {
      // One vote, 3 points, from each voter who didn't skip it; bakers' totals leave it out.
      const voted = Object.values(event.ballots).filter((b) => b[category.categoryId]?.length)
      expect(category.standings.reduce((sum, s) => sum + s.points, 0)).toBe(3 * voted.length)
      continue
    }
    for (const standing of category.standings) {
      await expectPoints(cookieRows(page, category.name), standing.bakerName!, standing.points)
    }
    // Every ballot hands out 3 + 2 + 1 points in each category.
    expect(category.standings.reduce((sum, s) => sum + s.points, 0)).toBe(6 * ballots)
  }
  await expect(bakerRows(page)).toHaveCount(BAKERS.length)
  for (const baker of expected.bakers) await expectPoints(bakerRows(page), baker.name, baker.points)
  // The winner is listed first.
  await expect(bakerRows(page).first()).toContainText(expected.bakers[0]!.name)
}

test('a whole event day, from an empty dashboard to late voters', async ({
  page: admin,
  browser,
}, testInfo) => {
  test.slow()
  const eventId = await setUpEvent(admin, `E2E Event Day ${testInfo.project.name} ${Date.now()}`)
  const link = `/event/${eventId}`

  // Before anyone votes, the results page says they aren't out yet.
  const early = await newVoter(browser, testInfo)
  await early.goto(`${link}/results`)
  await expect(early.getByRole('heading', { name: "The results aren't out yet" })).toBeVisible()

  // The first voter submits and waits in the waiting room; the admin's count goes up live.
  const first = await newVoter(browser, testInfo)
  const firstPicks: Picks = [1, 2, 3]
  await first.goto(link)
  await voteEverywhere(first, NAMES, firstPicks, best(1))
  await expect(first.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(admin.getByText(/1\s*ballot so far/)).toBeVisible()

  // Two more vote at the same moment, as a crowd at a table would.
  const crowd: { page: Page; picks: Picks; bestPick: BonusVote['pick'] }[] = [
    // Chooses their own Best overall from every cookie.
    { page: early, picks: [3, 1, 2], bestPick: { own: 5 } },
    { page: await newVoter(browser, testInfo), picks: [2, 3, 1], bestPick: null },
  ]
  await Promise.all(
    crowd.map(async ({ page, picks, bestPick }) => {
      await page.goto(link)
      await voteEverywhere(page, NAMES, picks, best(bestPick))
      await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()
    }),
  )
  await expect(admin.getByText(/3\s*ballots so far/)).toBeVisible()

  // One ballot per phone: coming back to the link shows the picks, not a new ballot.
  await first.reload()
  await expect(first.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await expect(first.getByText(/^Category \d+ of/)).toBeHidden()

  // Each voter saw the cookies in their own order, and the ballots say which cookie
  // each medal went to.
  const stored = await readEvent(eventId)
  const uids = Object.keys(stored.ballots)
  expect(uids).toHaveLength(3)
  const picksByUid = new Map<string, Picks>()
  for (const { page, picks, bestPick } of [
    { page: first, picks: firstPicks, bestPick: 1 },
    ...crowd,
  ]) {
    const uid = await voterUid(page)
    picksByUid.set(uid, picks)
    expectShuffledPicks(stored, uid, picks, bestPick)
  }
  expect(new Set(picksByUid.keys())).toEqual(new Set(uids))

  // The admin opens results: the voter still in the waiting room moves to them by
  // themselves, and every number adds up.
  await admin.getByRole('button', { name: /^results/i }).click()
  await expect(admin.getByText('Results are hidden')).toBeVisible()
  await slideStage(admin, admin, 'Results open', 'Open results')
  await expect(admin.getByText('Results are open')).toBeVisible()
  await expect(first).toHaveURL(new RegExp(`${link}/results$`), { timeout: 20_000 })
  await expectResultsMatch(first, eventId, 3)

  // A straggler arrives after results are out: they can still vote, see their own
  // picks first, then the results, which now count their ballot too.
  const late = await newVoter(browser, testInfo)
  await late.goto(`${link}/results`)
  await late.getByRole('link', { name: /Haven’t voted yet\? Vote now/ }).click()
  await voteEverywhere(late, NAMES, [3, 2, 1], best(2))
  await expect(late.getByRole('heading', { name: 'Thanks for voting!' })).toBeVisible()
  await expect(late.getByRole('heading', { name: 'Your picks' })).toBeVisible()
  await late.getByRole('link', { name: 'View results' }).click()
  await expect(late).toHaveURL(new RegExp(`${link}/results$`))
  await expectResultsMatch(late, eventId, 4)
  await expect(late.getByRole('link', { name: /Vote now/ })).toBeHidden()
  // The first voter's screen caught up without a reload.
  await expect(first.getByRole('heading', { name: '4 votes' }).first()).toBeVisible({
    timeout: 20_000,
  })

  // A cookie was tagged with the wrong baker: the admin swaps Ann's and Bob's cookies on
  // one plate mid-event, and the results follow straight away.
  await admin.getByRole('button', { name: /^cookies/i }).click()
  await admin
    .getByRole('navigation', { name: 'Photos' })
    .getByRole('button', { name: /^photo 2/i })
    .click()
  const trio = admin.getByRole('group', { name: 'Photo 2 plate' })
  await trio.getByRole('button', { name: 'Cookie 1, Ann' }).click()
  await admin
    .getByRole('dialog', { name: 'Who baked this cookie?' })
    .getByRole('button', { name: 'Bob' })
    .click()
  await trio.getByRole('button', { name: 'Cookie 2, Bob' }).click()
  await admin
    .getByRole('dialog', { name: 'Who baked this cookie?' })
    .getByRole('button', { name: 'Ann' })
    .click()
  await expect(trio.getByRole('button', { name: 'Cookie 1, Bob' })).toBeVisible()
  await expect(trio.getByRole('button', { name: 'Cookie 2, Ann' })).toBeVisible()
  await expect
    .poll(async () => (await readEvent(eventId)).cookieBakers)
    .not.toEqual(stored.cookieBakers)
  await late.reload()
  await expectResultsMatch(late, eventId, 4)
  await admin.getByRole('button', { name: /^results/i }).click()
  await expect(admin.getByText('Results are open')).toBeVisible()

  // The admin hides results again: voters on the results page are told they're not out.
  await slideStage(admin, admin, 'Voting open', 'Hide results')
  await expect(first.getByRole('heading', { name: "The results aren't out yet" })).toBeVisible({
    timeout: 20_000,
  })

  // The admin pauses voting: someone new can't vote yet, and the ballots are all kept.
  await admin.getByRole('button', { name: /^voting/i }).click()
  await admin.getByRole('button', { name: 'Pause voting' }).click()
  await admin.getByRole('dialog').getByRole('button', { name: 'Pause voting' }).click()
  const tooLate = await newVoter(browser, testInfo)
  await tooLate.goto(link)
  await expect(tooLate.getByText(/voting isn't open yet/i)).toBeVisible()
  expect(Object.keys((await readEvent(eventId)).ballots)).toHaveLength(4)

  // Then reopens it and closes it for good: results open by themselves, the voting link
  // goes straight to them with no Vote now, and results can't be hidden any more.
  await admin.getByRole('button', { name: 'Open voting' }).click()
  await expect(admin.getByRole('heading', { name: 'Voting is open' })).toBeVisible()
  await slideStage(admin, admin, 'Voting closed', 'Close voting')
  await expect(admin.getByRole('heading', { name: 'Voting is closed' })).toBeVisible()
  await expect(tooLate).toHaveURL(new RegExp(`${link}/results$`), { timeout: 20_000 })
  await expectResultsMatch(tooLate, eventId, 4)
  await expect(tooLate.getByRole('link', { name: /Vote now/ })).toBeHidden()
  await expect(first.getByRole('heading', { name: '4 votes' }).first()).toBeVisible({
    timeout: 20_000,
  })
  await admin.getByRole('button', { name: /^results/i }).click()
  await expect(admin.getByText(/reopen voting first/i)).toBeVisible()
  // The slider can't go back to Voting open from here.
  const stage = admin.getByRole('slider', { name: 'Event stage' })
  await stage.focus()
  await stage.press('Home')
  await expect(admin.getByRole('dialog')).toBeHidden()
  await expect(stage).toHaveAttribute('aria-valuetext', 'Voting closed')

  for (const page of [early, first, late, tooLate, crowd[1]!.page]) await page.context().close()
})
