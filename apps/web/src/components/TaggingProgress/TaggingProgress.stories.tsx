import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent } from 'storybook/test'
import { WholePhotoChip } from '../WholePhoto/WholePhoto.tsx'
import { TaggingProgress, type TaggingProgressProps } from './TaggingProgress.tsx'

const bakers = [
  { id: 'grandma', name: 'Grandma', count: 0 },
  { id: 'jess', name: 'Jess', count: 3 },
  { id: 'kelly', name: 'Kelly', count: 4 },
  { id: 'mom', name: 'Mom', count: 2 },
  { id: 'sam', name: 'Sam', count: 1 },
]
const names = ['Star', 'Tree', 'Gingerbread person', 'Candy cane', 'Stocking', 'Critter']
const theirs: Record<string, number[]> = {
  grandma: [],
  jess: [1, 1, 0, 0, 1],
  kelly: [2, 1, 0, 1],
  mom: [0, 0, 1, 0, 1],
  sam: [1],
}
const categoriesOf = (baker: string | null) =>
  names.map((name, i) => ({
    id: name.toLowerCase(),
    name,
    count: (baker && theirs[baker]?.[i]) || 0,
  }))

function Stateful(props: TaggingProgressProps) {
  const [baker, setBaker] = useState(props.baker)
  const [next, setNext] = useState(props.nextCategory)
  return (
    <TaggingProgress
      {...props}
      baker={baker}
      categories={categoriesOf(baker)}
      nextCategory={next}
      onSelectBaker={(id) => {
        props.onSelectBaker(id)
        setBaker(id)
      }}
      onSelectCategory={
        props.onSelectCategory &&
        ((id) => {
          props.onSelectCategory?.(id)
          setNext(id)
        })
      }
    />
  )
}

const meta = {
  component: TaggingProgress,
  parameters: { layout: 'padded' },
  args: {
    bakers,
    categories: categoriesOf('kelly'),
    baker: 'kelly',
    onSelectBaker: fn(),
  },
  render: (args) => <Stateful {...args} />,
  decorators: [
    (Story) => (
      <div className="max-w-5xl space-y-1 px-(--gutter)">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TaggingProgress>

export default meta
type Story = StoryObj<typeof meta>

/** A mixed photo: the categories only report on the selected baker. */
export const BakerSelected: Story = {
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('button', { name: 'Kelly (4 cookies)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    const row = canvas.getByRole('group', { name: 'Kelly’s categories' })
    await expect(row).toHaveTextContent('Star×2')
    await expect(canvas.queryByRole('button', { name: /^star/i })).toBeNull()

    await userEvent.click(canvas.getByRole('button', { name: 'Mom (2 cookies)' }))
    await expect(args.onSelectBaker).toHaveBeenCalledWith('mom')
    await expect(canvas.getByRole('group', { name: 'Mom’s categories' })).toBeVisible()
  },
}

/** A baker with no cookies yet is gold, and none of the categories are filled in. */
export const BakerWithNone: Story = {
  args: { baker: 'grandma', categories: categoriesOf('grandma') },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Grandma (0 cookies)' })).toBeVisible()
    await expect(canvas.getByText(/^Critter/)).toHaveTextContent('Critter(none yet)')
  },
}

export const NobodySelected: Story = {
  args: { baker: null, categories: categoriesOf(null) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('group', { name: 'Categories' })).toBeVisible()
  },
}

/** One baker's photo: tapping a category makes it the next cookie's. */
export const PicksNextCategory: Story = {
  args: { nextCategory: 'gingerbread person', onSelectCategory: fn() },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByRole('button', { name: /^gingerbread person/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await userEvent.click(canvas.getByRole('button', { name: /^stocking/i }))
    await expect(args.onSelectCategory).toHaveBeenCalledWith('stocking')
    await expect(canvas.getByRole('button', { name: /^stocking/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  },
}

/** Narrow: the chips scroll sideways instead of wrapping. */
export const Narrow: Story = {
  decorators: [
    (Story) => (
      <div className="max-w-[375px] px-(--gutter)">
        <Story />
      </div>
    ),
  ],
  play: async ({ canvas }) => {
    const chips = canvas.getByRole('group', { name: 'Artists' }).lastElementChild!
    await expect(chips.scrollWidth).toBeGreaterThan(chips.clientWidth)
  },
}

/** The Cookies step starts each row with what the whole photo is. */
export const WithWholePhoto: Story = {
  args: {
    bakerLead: <WholePhotoChip kind="baker" options={bakers} value={null} onChange={fn()} />,
    categoryLead: (
      <WholePhotoChip kind="category" options={categoriesOf(null)} value="star" onChange={fn()} />
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Whole photo’s artist')).toHaveValue('')
    await expect(canvas.getByLabelText('Whole photo’s category')).toHaveValue('star')
    await expect(canvas.getByRole('group', { name: 'Artists' })).toHaveTextContent(
      /^This photo:Mixed/,
    )
  },
}

/** Narrow, with what the whole photo is: it stays put while the chips after it scroll. */
export const NarrowWithWholePhoto: Story = {
  ...WithWholePhoto,
  decorators: Narrow.decorators,
  play: async ({ canvas }) => {
    const row = canvas.getByRole('group', { name: 'Artists' })
    const chips = row.lastElementChild!
    await expect(chips.scrollWidth).toBeGreaterThan(chips.clientWidth)
    const lead = canvas.getByLabelText('Whole photo’s artist')
    const before = lead.getBoundingClientRect().left
    chips.scrollLeft = 200
    await expect(lead.getBoundingClientRect().left).toBe(before)
    await expect(row.getBoundingClientRect().left).toBeLessThanOrEqual(before)
  },
}
