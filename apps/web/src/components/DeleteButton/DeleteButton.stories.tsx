import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { DeleteButton } from './DeleteButton.tsx'

const meta = {
  component: DeleteButton,
  args: { 'aria-label': 'Delete Bake-Off', onClick: fn() },
} satisfies Meta<typeof DeleteButton>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete Bake-Off' }))
    await expect(args.onClick).toHaveBeenCalled()
  },
}
