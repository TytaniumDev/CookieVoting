import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, screen, userEvent } from 'storybook/test'
import { starsOnPhoto, treesOnPhoto } from '../CategoryBallot/fixtures.ts'
import { CookieChooser } from './CookieChooser.tsx'

const meta = {
  component: CookieChooser,
  args: {
    open: true,
    onClose: fn(),
    onChoose: fn(),
    title: 'Choose your own',
    subtitle: 'Any cookie can be your Best overall.',
    cookies: [...treesOnPhoto, ...starsOnPhoto],
    chosen: null,
  },
} satisfies Meta<typeof CookieChooser>

export default meta
type Story = StoryObj<typeof meta>

/** Every cookie in a big grid; a tap chooses one. */
export const NoneChosen: Story = {
  play: async ({ args }) => {
    // A modal dialog renders in the top layer, outside the story's canvas element.
    await expect(screen.getByRole('dialog', { name: 'Choose your own' })).toBeVisible()
    await expect(screen.getAllByRole('button', { name: /^Cookie \d+$/ })).toHaveLength(10)
    await userEvent.click(screen.getByRole('button', { name: 'Cookie 8' }))
    await expect(args.onChoose).toHaveBeenCalledWith('s2')
  },
}

/** The cookie chosen now has a tick. */
export const OneChosen: Story = {
  args: { chosen: 's2' },
  play: async ({ args }) => {
    await expect(screen.getByRole('button', { name: 'Cookie 8' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await expect(args.onClose).toHaveBeenCalled()
  },
}

export const Closed: Story = {
  args: { open: false },
  play: async () => {
    await expect(screen.queryByRole('dialog')).toBeNull()
  },
}
