import { groupSpots } from '@cookie-voting/shared'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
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
