import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { RenameButton } from './RenameButton.tsx'

const meta = {
  component: RenameButton,
  args: { 'aria-label': 'Rename Bake-Off', onClick: fn() },
} satisfies Meta<typeof RenameButton>

export default meta
type Story = StoryObj<typeof meta>

export const OnSurface: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Rename Bake-Off' }))
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** In the red app bar, beside the event's name. */
export const InAppBar: Story = {
  args: { tone: 'bar' },
  decorators: [
    (Story) => (
      <div className="flex items-center gap-2 bg-primary p-3 font-bold text-on-primary">
        Bake-Off <Story />
      </div>
    ),
  ],
}
