import { expect, test } from '@playwright/test'

// See playwright.live.config.ts: only what any visitor could load, nothing written.

test('the site serves the production Firebase config', async ({ request }) => {
  const response = await request.get('/__/firebase/init.json')
  expect(response.ok()).toBe(true)
  expect(await response.json()).toMatchObject({
    projectId: 'cookie-voting',
    authDomain: expect.any(String),
    storageBucket: expect.any(String),
  })
})

test('the admin home loads with Google sign-in, App Check and no errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const recaptcha = page.waitForRequest(/recaptcha\/enterprise/, { timeout: 30_000 })
  await page.goto('/')
  await expect(page.getByRole('button', { name: /sign in with google/i })).toBeVisible()
  // App Check (bot protection on Firestore) loads reCAPTCHA Enterprise on start-up;
  // without it, every vote would be refused.
  await recaptcha
  expect(errors).toEqual([])
})

test('unknown pages show the 404 page', async ({ page }) => {
  await page.goto('/definitely-not-a-page')
  await expect(page.getByRole('heading', { name: /crumbs/i })).toBeVisible()
})

test('the web app manifest is served, for Add to Home Screen', async ({ page, request }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = (await (await request.get(href ?? '')).json()) as Record<string, unknown>
  expect(manifest).toMatchObject({ name: 'Cookie Voting', display: 'standalone' })
})

test('link previews have their image', async ({ page, request }) => {
  await page.goto('/')
  const image = await page.locator('meta[property="og:image"]').getAttribute('content')
  expect(image).toBeTruthy()
  const response = await request.get(image!)
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toMatch(/^image\//)
})
