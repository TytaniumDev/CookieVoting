import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { samplePins } from '../UsMap/samplePins.ts'
import { WarRoom, type WarRoomPin } from './WarRoom.tsx'

const now = new Date('2026-12-20T19:30:00Z')
const pins: WarRoomPin[] = [
  ...samplePins.map((location, i) => ({
    id: `pin-${i}`,
    location,
    // Oldest first, a couple of minutes apart; the newest just now.
    createdAt: new Date(now.getTime() - (samplePins.length - 1 - i) * 150_000),
  })),
  // A lookup that found nothing still counts.
  { id: 'pin-unknown', location: null, createdAt: new Date(now.getTime() - 10_000) },
]

const meta = {
  component: WarRoom,
  parameters: { layout: 'padded' },
  args: { ballotCount: 14, votingNow: 6, pins, now },
} satisfies Meta<typeof WarRoom>

export default meta
type Story = StoryObj<typeof meta>

/** Mid-evening: ballots from across the country, one from Canada, one unknown. */
export const Live: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Ballots in').nextElementSibling).toHaveTextContent('14')
    await expect(canvas.getByText('Voting now').nextElementSibling).toHaveTextContent('6')
    await expect(canvas.getByText('States').nextElementSibling).toHaveTextContent('7')
    await expect(canvas.getByText(/^Latest:/)).toHaveTextContent('Latest: Somewhere unknown')
    await expect(canvas.getAllByTestId('map-spot')).toHaveLength(7)
    await expect(canvas.getAllByText('Austin, TX')).toHaveLength(1)
    await expect(canvas.getByText('Toronto, Canada')).toBeVisible()
  },
}

/** Right after the link goes out: people are looking, nobody has sent a ballot yet. */
export const JustOpened: Story = {
  args: { ballotCount: 0, votingNow: 3, pins: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Waiting for the first ballot…')).toBeVisible()
    await expect(canvas.getByText('New ballots show up here as they come in.')).toBeVisible()
  },
}

/** Ballots sent before the war room existed count, but have no pins. */
export const OlderBallots: Story = {
  args: { ballotCount: 9, votingNow: 0, pins: pins.slice(-2) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Ballots in').nextElementSibling).toHaveTextContent('9')
    await expect(canvas.getByText('State').nextElementSibling).toHaveTextContent('1')
  },
}

export const Loading: Story = {
  args: { ballotCount: null, votingNow: null, pins: [] },
}
