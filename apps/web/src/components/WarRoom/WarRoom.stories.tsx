import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { samplePins } from '../UsMap/samplePins.ts'
import { WarRoom, type WarRoomPin, type WarRoomViewer } from './WarRoom.tsx'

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

// People with the page open: two in Austin, one each in Phoenix and Boston, one unknown.
const viewers: WarRoomViewer[] = [
  { lat: 30.27, lon: -97.74, city: 'Austin', regionCode: 'TX', region: 'Texas' },
  { lat: 30.27, lon: -97.74, city: 'Austin', regionCode: 'TX', region: 'Texas' },
  { lat: 33.45, lon: -112.07, city: 'Phoenix', regionCode: 'AZ', region: 'Arizona' },
  { lat: 42.36, lon: -71.06, city: 'Boston', regionCode: 'MA', region: 'Massachusetts' },
].map(({ lat, lon, ...place }, i) => ({
  id: `viewer-${i}`,
  location: {
    ...place,
    countryCode: 'US',
    country: 'United States',
    latitude: lat,
    longitude: lon,
  },
}))
viewers.push({ id: 'viewer-unknown', location: null })

const meta = {
  component: WarRoom,
  parameters: { layout: 'padded' },
  args: { ballotCount: 14, viewers, pins, now },
} satisfies Meta<typeof WarRoom>

export default meta
type Story = StoryObj<typeof meta>

/** Mid-evening: ballots from across the country, one from Canada, one unknown. */
export const Live: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Ballots in').nextElementSibling).toHaveTextContent('14')
    await expect(canvas.getByText('Voting now').nextElementSibling).toHaveTextContent('5')
    // Austin, Phoenix and Boston glow; the unknown visitor counts but has no dot.
    await expect(canvas.getAllByTestId('map-here')).toHaveLength(3)
    await expect(
      canvas.getByRole('img', {
        name: 'Map of the US with 10 ballots from 7 places, and 4 people here now',
      }),
    ).toBeVisible()
    await expect(canvas.getByText('States').nextElementSibling).toHaveTextContent('7')
    await expect(canvas.getByText(/^Latest:/)).toHaveTextContent('Latest: Somewhere unknown')
    await expect(canvas.getAllByTestId('map-spot')).toHaveLength(7)
    await expect(canvas.getAllByText('Austin, TX')).toHaveLength(1)
    await expect(canvas.getByText('Toronto, Canada')).toBeVisible()
  },
}

/** Right after the link goes out: people are looking, nobody has sent a ballot yet. */
export const JustOpened: Story = {
  args: { ballotCount: 0, viewers: viewers.slice(0, 3), pins: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Waiting for the first ballot…')).toBeVisible()
    await expect(canvas.getByText('New ballots show up here as they come in.')).toBeVisible()
    await expect(canvas.getAllByTestId('map-here')).toHaveLength(2)
  },
}

/** Ballots sent before the war room existed count, but have no pins. */
export const OlderBallots: Story = {
  args: { ballotCount: 9, viewers: [], pins: pins.slice(-2) },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Ballots in').nextElementSibling).toHaveTextContent('9')
    await expect(canvas.getByText('State').nextElementSibling).toHaveTextContent('1')
  },
}

export const Loading: Story = {
  args: { ballotCount: null, viewers: null, pins: [] },
}
