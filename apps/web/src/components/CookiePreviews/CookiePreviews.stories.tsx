import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect } from 'storybook/test'
import { trees, treesPhoto } from '../CategoryBallot/fixtures.ts'
import { CookiePreviews } from './CookiePreviews.tsx'

const captions = {
  t1: 'Ann · Trees',
  t2: 'Bob · Trees',
  t3: 'Carmen · Trees',
  t4: 'Dee · Trees',
  t5: 'Eli · Trees',
  t6: 'Fran · Trees',
}

const meta = {
  component: CookiePreviews,
  parameters: { layout: 'padded' },
  args: { photo: treesPhoto, cookies: trees, captions },
  decorators: [
    (Story) => (
      <div className="max-w-[375px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CookiePreviews>

export default meta
type Story = StoryObj<typeof meta>

/** A phone: one row under the photo that scrolls sideways. */
export const Row: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('region', { name: 'Cookies as voters see them' })).toBeVisible()
    await expect(canvas.getAllByRole('img')).toHaveLength(6)
    await expect(canvas.getByRole('img', { name: 'Cookie 1' })).toBeVisible()
    await expect(canvas.getByText('Ann · Trees')).toBeVisible()
  },
}

/** On a wide screen (1024 px and up), a column as tall as the photo beside it. */
export const BesidePhoto: Story = {
  decorators: [
    (Story) => (
      <div className="flex h-80 gap-4">
        <div className="flex-1 rounded-card bg-surface-muted" />
        <Story />
      </div>
    ),
  ],
  args: { className: 'w-28' },
}

/** Whatever the whole photo is goes without saying, so there may be no captions. */
export const NoCaptions: Story = { args: { captions: undefined, cookies: trees.slice(0, 3) } }

/** Nothing shows before the first cookie is boxed. */
export const Empty: Story = {
  args: { cookies: [] },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole('region')).toBeNull()
  },
}
