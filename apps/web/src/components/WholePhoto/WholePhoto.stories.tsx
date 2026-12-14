import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { WholePhoto, WholePhotoChip } from './WholePhoto.tsx'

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
    await expect(canvas.getByLabelText('Whole photo’s artist')).toHaveValue('ann')
    await userEvent.click(canvas.getByRole('button', { name: 'Delete this photo' }))
    await expect(args.onDelete).toHaveBeenCalled()
  },
}

/** Wide screens: one setting as the dashed chip that starts the baker or category row. */
export const Chip: Story = {
  render: (args) => (
    <div className="flex gap-2">
      <WholePhotoChip
        kind="baker"
        options={args.bakers}
        value={args.baker}
        onChange={args.onBakerChange}
      />
      <WholePhotoChip
        kind="category"
        options={args.categories}
        value="trees"
        onChange={args.onCategoryChange}
      />
    </div>
  ),
  play: async ({ args, canvas }) => {
    await expect(canvas.getByText('Mixed ▾')).toBeVisible()
    await expect(canvas.getByText('Trees ▾')).toBeVisible()
    await userEvent.selectOptions(canvas.getByLabelText('Whole photo’s artist'), 'Bob')
    await expect(args.onBakerChange).toHaveBeenCalledWith('bob')
  },
}
