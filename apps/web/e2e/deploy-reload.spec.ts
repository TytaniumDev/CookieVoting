import { expect, test, type Page } from '@playwright/test'

/**
 * A tab opened before a deploy asks for page code that Hosting no longer has. Hosting's
 * catch-all rewrite answers with index.html, so the browser refuses it as a module.
 */
async function deployRemoves(page: Page, chunk: string) {
  await page.route(
    new RegExp(`/assets/${chunk}-[\\w-]+\\.js$`),
    (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }),
    { times: 1 },
  )
}

/** Records whether the error card ever showed, even for a moment before a reload. */
async function watchForErrorCard(page: Page) {
  const seen: string[] = []
  await page.exposeFunction('errorCardShown', (url: string) => seen.push(url))
  // A string, because the E2E specs compile without the DOM types.
  await page.addInitScript(`
    new MutationObserver(() => {
      if (document.body?.textContent.includes('Oh, crumbs!')) window.errorCardShown(location.href)
    }).observe(document, { childList: true, subtree: true, characterData: true })
  `)
  return seen
}

test('a link to a page removed by a deploy reloads into the new build, with no error', async ({
  page,
}) => {
  const errorCards = await watchForErrorCard(page)
  await page.goto('/definitely-not-a-page')
  await expect(page.getByRole('heading', { name: 'Crumbs!' })).toBeVisible()

  await deployRemoves(page, 'AdminGate')
  await page.getByRole('link', { name: 'Go home' }).click()

  // The reload lands where the link was heading, not back on the page it was tapped from.
  await expect(page.getByRole('button', { name: /sign in with google/i })).toBeVisible()
  await expect(page).toHaveURL('/')
  expect(errorCards).toEqual([])
})

test('opening a page removed by a deploy reloads into the new build, with no error', async ({
  page,
}) => {
  const errorCards = await watchForErrorCard(page)
  await deployRemoves(page, 'AdminGate')
  await page.goto('/')

  await expect(page.getByRole('button', { name: /sign in with google/i })).toBeVisible()
  expect(errorCards).toEqual([])
})
