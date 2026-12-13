import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, screen, userEvent, within } from 'storybook/test'
import { VoteOrResults } from './VoteOrResults.tsx'

const meta = {
  component: VoteOrResults,
  args: { eventName: 'Bake-off 2025', onVote: fn(), onSkipToResults: fn() },
} satisfies Meta<typeof VoteOrResults>

export default meta
type Story = StoryObj<typeof meta>

export const Landing: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: 'Vote' }))
    await expect(args.onVote).toHaveBeenCalled()
  },
}

export const WarnsBeforeResults: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Continue to results' }),
    )
    // The warning is a modal dialog, outside the canvas element.
    await expect(screen.getByText(/won’t be able to vote/)).toBeVisible()
    await expect(args.onSkipToResults).not.toHaveBeenCalled()
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Continue to results' }),
    )
    await expect(args.onSkipToResults).toHaveBeenCalled()
  },
}
