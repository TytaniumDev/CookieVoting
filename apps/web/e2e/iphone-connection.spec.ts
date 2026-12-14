import { expect, test, type Request } from '@playwright/test'
import { voteEverywhere } from './ballot.ts'

// Recent Safari holds back the end of a streamed answer, so iPhones stalled on the voter
// page (Sentry COOKIE-VOTING-B, 2026-12-12). On WebKit the app asks Firestore for long
// polling instead (`lib/firebase.ts`). This runs the voter page with an iPhone's user agent
// to check that path still loads and votes.
const iPhoneChrome =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.8154.0 Mobile/15E148 Safari/604.1'

test.use({ userAgent: iPhoneChrome })

/** Firestore's listen answers: `CI=1` is long polling, `CI=0` a streamed answer. */
function isListenAnswer(request: Request) {
  const url = new URL(request.url())
  return url.pathname.endsWith('/Listen/channel') && url.searchParams.get('TYPE') === 'xmlhttp'
}

test('an iPhone loads the event over long polling and votes', async ({ page }) => {
  const answers: string[] = []
  page.on('request', (request) => {
    if (isListenAnswer(request)) answers.push(new URL(request.url()).searchParams.get('CI')!)
  })

  await page.goto('/event/decorating-contest-2025')
  const categories = ['Gingerbread People', 'Stars', 'Candy Canes', 'Stockings', 'Trees', 'Cats']
  await voteEverywhere(page, categories, [1, 2, 3])
  await expect(page.getByRole('heading', { name: 'Your picks' })).toBeVisible()

  expect(answers.length).toBeGreaterThan(0)
  expect(answers.every((ci) => ci === '1')).toBe(true)
})
