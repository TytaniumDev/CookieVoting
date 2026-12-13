import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent, within } from 'storybook/test'
import { CookieMenu, type CookieMenuChoice } from './CookieMenu.tsx'

const bakers = ['Alice', 'Ben', 'Carmen', 'Dev', 'Ellie'].map((name) => ({
  id: name.toLowerCase(),
  name,
}))
const categories = ['Stars', 'Trees', 'Stockings'].map((name) => ({
  id: name.toLowerCase(),
  name,
}))

const bakerChoice = (value: string | null, onChange = fn()): CookieMenuChoice => ({
  question: 'Who baked it?',
  options: bakers,
  value,
  onChange,
  empty: 'Add bakers to the event first.',
  tone: 'baker',
})
const categoryChoice = (value: string | null, onChange = fn()): CookieMenuChoice => ({
  question: 'Which category?',
  options: categories,
  value,
  onChange,
  empty: 'Add categories first.',
  tone: 'category',
})

const meta = {
  component: CookieMenu,
  parameters: { layout: 'padded' },
  args: {
    title: 'Cookie 2',
    heading: 'Who baked cookie 2?',
    choices: [bakerChoice('ben')],
    onDelete: fn(),
    onClose: fn(),
  },
} satisfies Meta<typeof CookieMenu>

export default meta
type Story = StoryObj<typeof meta>

/** Reassigning on a one-category photo: the current baker is marked and focused. */
export const Tagged: Story = {
  play: async ({ args, canvas }) => {
    const current = canvas.getByRole('button', { name: 'Ben' })
    await expect(current).toHaveAttribute('aria-pressed', 'true')
    await expect(current).toHaveFocus()
    await userEvent.click(canvas.getByRole('button', { name: 'Dev' }))
    await expect(args.choices[0]!.onChange).toHaveBeenCalledWith('dev')
  },
}

/** A new cookie with nobody left to highlight: nobody is marked. */
export const NeedsABaker: Story = {
  args: { title: 'Cookie 6', heading: 'Who baked cookie 6?', choices: [bakerChoice(null)] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('dialog', { name: 'Who baked cookie 6?' })).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Alice' })).toHaveFocus()
  },
}

/** One baker's photo: the menu asks for the category instead. */
export const Category: Story = {
  args: { heading: 'Which category is cookie 2?', choices: [categoryChoice('trees')] },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Trees' })).toHaveFocus()
    await userEvent.click(canvas.getByRole('button', { name: 'Stars' }))
    await expect(args.choices[0]!.onChange).toHaveBeenCalledWith('stars')
  },
}

/** A new cookie on a mixed photo: it asks who baked it first, then the category. */
export const NewOnMixedPhoto: Story = {
  args: { heading: 'Cookie 2', choices: [bakerChoice(null), categoryChoice(null)] },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Alice' })).toHaveFocus()
    await expect(canvas.queryByRole('group', { name: 'Which category?' })).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Ben' }))
    await expect(args.choices[0]!.onChange).toHaveBeenCalledWith('ben')
  },
}

/**
 * Its baker picked: the category list ticks the ones Ben already has a cookie in, and
 * Change goes back to the bakers.
 */
export const BakerPicked: Story = {
  args: {
    heading: 'Cookie 2',
    choices: [
      bakerChoice('ben'),
      {
        ...categoryChoice(null),
        options: categories.map((c, i) => ({ ...c, count: [1, 2, 0][i] })),
        caption: '✓ Ben has one already',
      },
    ],
  },
  play: async ({ args, canvas }) => {
    const category = canvas.getByRole('group', { name: 'Which category?' })
    await expect(canvas.getByText('✓ Ben has one already')).toBeVisible()
    await expect(within(category).getByRole('button', { name: /Trees.*2 already/ })).toBeVisible()
    await userEvent.click(within(category).getByRole('button', { name: 'Stockings' }))
    await expect(args.choices[1]!.onChange).toHaveBeenCalledWith('stockings')

    await userEvent.click(canvas.getByRole('button', { name: /^Change: Who baked it\?/ }))
    await expect(canvas.getByRole('button', { name: 'Ben' })).toHaveFocus()
    await expect(canvas.queryByRole('group', { name: 'Which category?' })).toBeNull()
  },
}

/** A cookie with both: its category is open to change, its baker folded above it. */
export const BothPicked: Story = {
  args: { heading: 'Cookie 2', choices: [bakerChoice('ben'), categoryChoice('trees')] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Trees' })).toHaveFocus()
    await expect(canvas.getByText('Ben')).toBeVisible()
  },
}

export const DeleteAndClose: Story = {
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete cookie 2' }))
    await expect(args.onDelete).toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await expect(args.onClose).toHaveBeenCalled()
  },
}

export const NoBakers: Story = {
  args: { choices: [{ ...bakerChoice(null), options: [] }] },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('Add bakers to the event first.')).toBeVisible()
  },
}
