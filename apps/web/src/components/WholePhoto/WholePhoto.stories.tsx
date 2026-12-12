import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { WholePhoto } from './WholePhoto.tsx'

const options = (names: string[]) => names.map((name) => ({ id: name.toLowerCase(), name }))

const meta = {
  component: WholePhoto,
  parameters: { layout: 'padded' },
  args: {
    categories: options(['Trees', 'Stockings', 'Snowmen']),
    bakers: options(['Ann', 'Bob', 'Carmen']),
    category: null,
    baker: null,
    onCategoryChange: fn(),
    onBakerChange: fn(),
    onDelete: fn(),
  },
  decorators: [
    (Story) => (
      <div className="max-w-[375px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WholePhoto>

export default meta
type Story = StoryObj<typeof meta>

/** A table of everything: both mixed. */
export const Mixed: Story = {
  play: async ({ args, canvas }) => {
    const category = canvas.getByLabelText('Whole photo’s category')
    await expect(category).toHaveValue('')
    await userEvent.selectOptions(category, 'Trees')
    await expect(args.onCategoryChange).toHaveBeenCalledWith('trees')
  },
}

/** One category's plate: only bakers are left to tag. */
export const OneCategory: Story = {
  args: { category: 'trees' },
  play: async ({ args, canvas }) => {
    await userEvent.selectOptions(canvas.getByLabelText('Whole photo’s category'), 'Mixed')
    await expect(args.onCategoryChange).toHaveBeenCalledWith(null)
  },
}

/** One baker's plate: only categories are left to tag. */
export const OneBaker: Story = {
  args: { baker: 'ann' },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByLabelText('Whole photo’s baker')).toHaveValue('ann')
    await userEvent.click(canvas.getByRole('button', { name: 'Delete this photo' }))
    await expect(args.onDelete).toHaveBeenCalled()
  },
}
