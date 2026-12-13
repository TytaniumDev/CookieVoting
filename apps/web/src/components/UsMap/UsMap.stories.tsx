import { groupSpots } from '@cookie-voting/shared'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, userEvent, waitFor } from 'storybook/test'
import { samplePins } from './samplePins.ts'
import { UsMap } from './UsMap.tsx'

const spots = groupSpots(samplePins)

const meta = {
  component: UsMap,
  parameters: { layout: 'padded' },
  args: { spots, latestKey: spots.find((s) => s.name === 'Seattle, WA')?.key ?? null },
} satisfies Meta<typeof UsMap>

export default meta
type Story = StoryObj<typeof meta>

/** Dots across the country, Alaska and Hawaii included; Toronto isn't on this map. */
export const WithBallots: Story = {
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('img', { name: 'Map of the US with 10 ballots from 7 places' }),
    ).toBeVisible()
    const dots = canvas.getAllByTestId('map-spot')
    await expect(dots).toHaveLength(7)
    // The newest place is drawn last, on top.
    await expect(dots.at(-1)).toHaveAttribute('data-latest', 'true')
  },
}

export const Empty: Story = {
  args: { spots: [], latestKey: null },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole('img', { name: 'Map of the US with no ballots on it yet' }),
    ).toBeVisible()
  },
}

/** Fires a touch event with fingers at these points, as a fraction of the element's size. */
function touch(
  el: Element,
  type: 'touchstart' | 'touchmove' | 'touchend',
  fingers: readonly (readonly [number, number])[],
): TouchEvent {
  const rect = el.getBoundingClientRect()
  const touches = fingers.map(
    ([x, y], identifier) =>
      new Touch({
        identifier,
        target: el,
        clientX: rect.left + x * rect.width,
        clientY: rect.top + y * rect.height,
      }),
  )
  const event = new TouchEvent(type, {
    touches,
    targetTouches: touches,
    changedTouches: touches,
    bubbles: true,
    cancelable: true,
  })
  el.dispatchEvent(event)
  return event
}

/** The map's [x, y, scale] from its zoom layer's `translate(x y) scale(s)`. */
function zoomOf(el: Element): number[] {
  return (el.getAttribute('transform')?.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/g) ?? []).map(Number)
}

/**
 * Pinching zooms in on the spot between the fingers (keeping it, and the page, still),
 * one finger then drags the map around, and Zoom out goes back to the whole country.
 * While the map fits, one finger is left to scroll the page.
 */
export const PinchToZoom: Story = {
  play: async ({ canvas }) => {
    const map = canvas.getByRole('img', { name: /^Map of the US/ })
    const zoom = canvas.getByTestId('map-zoom')
    await expect(zoom).toHaveAttribute('transform', 'translate(0 0) scale(1)')
    await expect(touch(map, 'touchstart', [[0.5, 0.5]]).defaultPrevented).toBe(false)
    touch(map, 'touchend', [])

    // Two fingers spread to three times as far apart around the middle of the map.
    await expect(
      touch(map, 'touchstart', [
        [0.45, 0.5],
        [0.55, 0.5],
      ]).defaultPrevented,
    ).toBe(true)
    touch(map, 'touchmove', [
      [0.35, 0.5],
      [0.65, 0.5],
    ])
    touch(map, 'touchend', [])
    // Three times as big, with the middle of the map still in the middle.
    await waitFor(() => expect(zoomOf(zoom)[2]).toBeCloseTo(3))
    const [x, y] = zoomOf(zoom)
    await expect(x).toBeCloseTo(-975)
    await expect(y).toBeCloseTo(-610)
    const zoomedIn = zoom.getAttribute('transform')

    // Zoomed in, one finger drags the map instead of scrolling the page.
    await expect(touch(map, 'touchstart', [[0.5, 0.5]]).defaultPrevented).toBe(true)
    touch(map, 'touchmove', [[0.6, 0.5]])
    touch(map, 'touchend', [])
    await waitFor(() => expect(zoom.getAttribute('transform')).not.toBe(zoomedIn))

    await userEvent.click(canvas.getByRole('button', { name: 'Zoom out' }))
    await expect(zoom).toHaveAttribute('transform', 'translate(0 0) scale(1)')
    await expect(canvas.queryByRole('button', { name: 'Zoom out' })).toBeNull()
  },
}
