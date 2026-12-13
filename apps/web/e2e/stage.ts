import { expect, type Locator, type Page } from '@playwright/test'

const STAGES = ['Voting open', 'Results open', 'Voting closed'] as const

/**
 * Drags the event stage slider inside `scope` to `stage`, the way an admin does with a
 * finger, then confirms the pop-up with `confirm`.
 */
export async function slideStage(
  page: Page,
  scope: Locator | Page,
  stage: (typeof STAGES)[number],
  confirm: string,
) {
  const handle = scope.getByRole('slider', { name: 'Event stage' })
  await handle.scrollIntoViewIfNeeded()
  const track = await handle.locator('..').boundingBox()
  const start = await handle.boundingBox()
  if (!track || !start) throw new Error('The stage slider is not on screen')
  const y = start.y + start.height / 2
  await page.mouse.move(start.x + start.width / 2, y)
  await page.mouse.down()
  const x = track.x + ((STAGES.indexOf(stage) + 0.5) / STAGES.length) * track.width
  await page.mouse.move(x, y, { steps: 8 })
  await page.mouse.up()
  await page.getByRole('dialog').getByRole('button', { name: confirm }).click()
  await expect(handle).toHaveAttribute('aria-valuetext', stage)
}
