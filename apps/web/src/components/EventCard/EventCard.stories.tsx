import type { Meta, StoryObj } from '@storybook/react-vite'
import { MemoryRouter } from 'react-router'
import { expect, fn, userEvent } from 'storybook/test'
import { EventCard } from './EventCard.tsx'

const meta = {
  component: EventCard,
  parameters: { layout: 'padded' },
  args: {
    name: 'Christmas Cookie Bake-Off 2025',
    status: 'setup',
    createdAt: new Date(2025, 11, 1),
    to: '/admin/events/demo',
    currentStep: 'Categories',
  },
  decorators: [
    (Story) => (
      <MemoryRouter>
        <div className="max-w-sm">
          <Story />
        </div>
      </MemoryRouter>
    ),
  ],
} satisfies Meta<typeof EventCard>

export default meta
type Story = StoryObj<typeof meta>

export const SettingUp: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('link', { name: /bake-off 2025/i })).toHaveAttribute(
      'href',
      '/admin/events/demo',
    )
    await expect(canvas.getByText(/next: categories/i)).toBeVisible()
  },
}

export const VotingOpen: Story = { args: { status: 'voting' } }

/** The dashboard passes live controls for events that are voting. */
export const WithLiveControls: Story = {
  args: {
    status: 'voting',
    children: <p className="font-bold">12 ballots so far</p>,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('12 ballots so far')).toBeVisible()
    await expect(canvas.getByRole('link')).not.toHaveTextContent('12 ballots')
  },
}

export const ResultsOpen: Story = { args: { status: 'results' } }

export const VotingClosed: Story = { args: { status: 'closed' } }

export const AllStepsDone: Story = { args: { currentStep: null } }

/** The dashboard passes `onRename`; the pencil sits beside the link, not inside it. */
export const Renameable: Story = {
  args: { onRename: fn() },
  play: async ({ canvas, args }) => {
    const pencil = canvas.getByRole('button', {
      name: 'Rename Christmas Cookie Bake-Off 2025',
    })
    await expect(canvas.getByRole('link')).not.toContainElement(pencil)
    await userEvent.click(pencil)
    await expect(args.onRename).toHaveBeenCalled()
  },
}

/** The pencil and trash can sit side by side; the trash can asks to delete. */
export const WithRenameAndDelete: Story = {
  args: { onRename: fn(), onDelete: fn() },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^delete /i }))
    await expect(args.onDelete).toHaveBeenCalled()
    await expect(canvas.getByRole('button', { name: /^rename /i })).toBeVisible()
  },
}
