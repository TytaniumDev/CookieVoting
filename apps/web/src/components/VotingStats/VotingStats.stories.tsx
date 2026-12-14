import type { Meta, StoryObj } from '@storybook/react-vite'
import type { VoterStatsSummary } from '@cookie-voting/shared'
import { expect } from 'storybook/test'
import { VotingStats } from './VotingStats.tsx'

const summary: VoterStatsSummary = {
  started: 48,
  sent: 41,
  choseResults: 3,
  medianActiveMs: 200_000,
  medianElapsedMs: 410_000,
  medianLoadMs: 2_400,
  medianSendMs: 800,
  funnel: [
    { id: 'chocolate', label: 'Chocolate', reached: 48, stopped: 3, medianMs: 55_000 },
    { id: 'sugar', label: 'Sugar cookie', reached: 45, stopped: 1, medianMs: 40_000 },
    { id: 'creative', label: 'Most creative', reached: 44, stopped: 0, medianMs: 38_000 },
    { id: 'review', label: 'Review', reached: 44, stopped: 3, medianMs: 17_500 },
    { id: 'sent', label: 'Sent', reached: 41, stopped: 0, medianMs: null },
  ],
  devices: {
    kind: [
      { label: 'phone', count: 39 },
      { label: 'computer', count: 6 },
      { label: 'tablet', count: 3 },
    ],
    os: [
      { label: 'iOS', count: 30 },
      { label: 'Android', count: 9 },
      { label: 'macOS', count: 4 },
      { label: 'Windows', count: 2 },
      { label: 'iPadOS', count: 3 },
    ],
    browser: [
      { label: 'Safari', count: 28 },
      { label: 'Chrome', count: 12 },
      { label: 'In-app', count: 6 },
      { label: 'Samsung Internet', count: 2 },
    ],
  },
  installed: 2,
  cameBack: 9,
  editedFromReview: 7,
  sendFailed: 1,
  skippedBonus: 12,
  choseOwn: 5,
  changedAfterSending: 4,
}

const meta = {
  component: VotingStats,
  parameters: { layout: 'padded' },
  args: { summary },
} satisfies Meta<typeof VotingStats>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Started voting')).toBeVisible()
    await expect(canvas.getByText('85%')).toBeVisible()
    await expect(canvas.getByText('3 min 20 s')).toBeVisible()
    await expect(canvas.getByText('2.4 s')).toBeVisible()
    await expect(canvas.getByRole('heading', { name: 'Where voters stopped' })).toBeVisible()
    await expect(canvas.getAllByText('3 stopped here')).toHaveLength(2)
    await expect(canvas.getByText('Phone')).toBeVisible()
    await expect(canvas.getByText('In-app')).toBeVisible()
  },
}

export const FewVoters: Story = {
  args: {
    summary: {
      ...summary,
      started: 2,
      sent: 1,
      choseResults: 0,
      medianActiveMs: 25_000,
      medianElapsedMs: 25_000,
      medianLoadMs: null,
      medianSendMs: 600,
      funnel: [
        { id: 'chocolate', label: 'Chocolate', reached: 2, stopped: 1, medianMs: 25_000 },
        { id: 'review', label: 'Review', reached: 1, stopped: 0, medianMs: null },
        { id: 'sent', label: 'Sent', reached: 1, stopped: 0, medianMs: null },
      ],
      devices: {
        kind: [{ label: 'phone', count: 2 }],
        os: [{ label: 'iOS', count: 2 }],
        browser: [{ label: 'Safari', count: 2 }],
      },
      installed: 0,
      cameBack: 0,
      editedFromReview: 0,
      sendFailed: 0,
      skippedBonus: 0,
      choseOwn: 0,
      changedAfterSending: 0,
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getAllByText('25 s')).toHaveLength(3)
    await expect(canvas.getByText('1 stopped here')).toBeVisible()
    await expect(canvas.getByText('—')).toBeVisible()
  },
}

export const Empty: Story = {
  args: {
    summary: {
      ...summary,
      started: 0,
      sent: 0,
      choseResults: 0,
      funnel: [],
      devices: { kind: [], os: [], browser: [] },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText(/No voting stats yet/)).toBeVisible()
  },
}
