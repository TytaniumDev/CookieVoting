import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent } from 'storybook/test'
import { PlatePhotoUpload } from '../PlatePhotoUpload/PlatePhotoUpload.tsx'
import { PlateTabs, type PlateTab, type PlateTabsProps } from './PlateTabs.tsx'

const plates: PlateTab[] = [
  {
    id: 'people',
    name: 'Gingerbread People',
    photo: { url: '/plates/4-cookies_people.jpg' },
    done: true,
  },
  { id: 'stars', name: 'Stars', photo: { url: '/plates/4-cookies_stars.jpg' }, done: true },
  { id: 'trees', name: 'Trees', photo: { url: '/plates/6-cookies_trees.jpg' }, done: false },
  { id: 'cats', name: 'Cats', photo: { url: '/plates/7-cookies_cats.jpg' }, done: false },
]

function Stateful(props: PlateTabsProps) {
  const [selected, setSelected] = useState(props.selected)
  return (
    <PlateTabs
      {...props}
      selected={selected}
      onSelect={(id) => {
        props.onSelect(id)
        setSelected(id)
      }}
    />
  )
}

const meta = {
  component: PlateTabs,
  parameters: { layout: 'padded' },
  args: { plates, selected: 'trees', onSelect: fn() },
  render: (args) => <Stateful {...args} />,
  decorators: [
    (Story) => (
      <div className="max-w-[375px] px-(--gutter)">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PlateTabs>

export default meta
type Story = StoryObj<typeof meta>

export const SomeDone: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: /^trees/i })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(canvas.getByRole('button', { name: 'Stars (done)' })).toBeVisible()
  },
}

/** The Cookies step ends the row with the button that adds more photos. */
export const WithAddPhotos: Story = {
  args: {
    trailing: <PlatePhotoUpload variant="tab" onFiles={fn()} />,
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByLabelText('Add photos')).toBeInTheDocument()
  },
}

export const PickAPlate: Story = {
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: /^cats/i }))
    await expect(args.onSelect).toHaveBeenCalledWith('cats')
    await expect(canvas.getByRole('button', { name: /^cats/i })).toHaveAttribute(
      'aria-current',
      'page',
    )
  },
}

/**
 * The Cookies step on wide screens: a column of photos down the side, without names,
 * scrolling up and down. Narrower than `lg` it's the usual row.
 */
export const Rail: Story = {
  args: {
    rail: true,
    plates: [...plates, ...plates.map((p) => ({ ...p, id: `${p.id}-2`, name: `${p.name} 2` }))],
    selected: 'cats-2',
    onDelete: fn(),
    trailing: <PlatePhotoUpload variant="tab" onFiles={fn()} />,
  },
  decorators: [
    (Story) => (
      <div className="relative h-96 px-(--gutter) lg:w-30 lg:px-0">
        <Story />
      </div>
    ),
  ],
  play: async ({ args, canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Cats 2 (to do)' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    await expect(canvas.getByLabelText('Add photos')).toBeInTheDocument()
    await userEvent.click(canvas.getByRole('button', { name: 'Delete Cats 2' }))
    await expect(args.onDelete).toHaveBeenCalledWith('cats-2')
  },
}
