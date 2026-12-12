import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent, waitFor } from 'storybook/test'
import { CategoryList, type CategoryListItem } from './CategoryList.tsx'

const categories: CategoryListItem[] = [
  { id: 'a', name: 'Gingerbread People', cookieCount: 4 },
  { id: 'b', name: 'Stars', cookieCount: 1 },
  { id: 'c', name: 'Candy Canes', cookieCount: 0 },
]

const names = (fields: HTMLElement[]) => fields.map((f) => (f as HTMLInputElement).value)

function Reorderable() {
  const [items, setItems] = useState(categories)
  return (
    <CategoryList
      categories={items}
      onAdd={() => {}}
      onReorder={(ids) => setItems(ids.map((id) => items.find((c) => c.id === id)!))}
      onRename={(id, name) => setItems(items.map((c) => (c.id === id ? { ...c, name } : c)))}
      onDelete={() => {}}
    />
  )
}

const meta = {
  component: CategoryList,
  parameters: { layout: 'padded' },
  args: { categories, onAdd: fn(), onReorder: fn(), onRename: fn(), onDelete: fn() },
  decorators: [
    // Phone width unless a story asks for the full width.
    (Story, { parameters }) => (
      <div className={parameters.wide ? '' : 'max-w-[375px]'}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CategoryList>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No cookies yet')).toBeVisible()
    await expect(canvas.getByText('4 cookies')).toBeVisible()
    await expect(canvas.getByText('1 cookie')).toBeVisible()
  },
}

/** A new event: add the first category; past names are offered as you type. */
export const Empty: Story = {
  args: { categories: [], suggestions: ['Stars', 'Gingerbread People', 'Candy Canes'] },
  play: async ({ args, canvas }) => {
    const field = canvas.getByLabelText('New category')
    await expect(canvas.getByRole('button', { name: 'Add' })).toBeDisabled()
    await userEvent.type(field, '  Sugar cookies {Enter}')
    await expect(args.onAdd).toHaveBeenCalledWith('Sugar cookies')
    await expect(field).toHaveValue('')
  },
}

/** A name another category has can't be added. */
export const AddDuplicate: Story = {
  play: async ({ args, canvas }) => {
    await userEvent.type(canvas.getByLabelText('New category'), 'stars')
    await expect(canvas.getByText("There's already a category with that name.")).toBeVisible()
    await expect(canvas.getByRole('button', { name: 'Add' })).toBeDisabled()
    await userEvent.keyboard('{Enter}')
    await expect(args.onAdd).not.toHaveBeenCalled()
  },
}

/** A laptop-width screen fits two or three rows across. */
export const Wide: Story = {
  parameters: { wide: true },
  args: {
    categories: [...categories, { id: 'd', name: 'Stockings', cookieCount: 5 }],
  },
}

export const DeleteAsks: Story = {
  play: async ({ args, canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Delete Stars' }))
    await expect(args.onDelete).toHaveBeenCalledWith('b')
  },
}

/** Typing saves after a pause, without pressing anything. */
export const RenameSavesItself: Story = {
  play: async ({ args, canvas }) => {
    const field = canvas.getAllByLabelText('Category name')[1]!
    await userEvent.clear(field)
    await userEvent.type(field, 'Shooting Stars')
    await waitFor(() => expect(args.onRename).toHaveBeenCalledWith('b', 'Shooting Stars'))
    await expect(args.onRename).toHaveBeenCalledTimes(1)
    // Leaving the field doesn't save the same name twice.
    await userEvent.tab()
    await expect(args.onRename).toHaveBeenCalledTimes(1)
  },
}

/** Enter saves straight away; an empty name is never saved and snaps back. */
export const RenameWithEnter: Story = {
  play: async ({ args, canvas }) => {
    const field = canvas.getAllByLabelText('Category name')[1]!
    await userEvent.clear(field)
    await userEvent.tab()
    await expect(field).toHaveValue('Stars')
    await userEvent.type(field, ' Cookies{Enter}')
    await expect(args.onRename).toHaveBeenCalledOnce()
    await expect(args.onRename).toHaveBeenCalledWith('b', 'Stars Cookies')
  },
}

/** Two categories can't share a name. */
export const DuplicateName: Story = {
  play: async ({ args, canvas }) => {
    const field = canvas.getAllByLabelText('Category name')[1]!
    await userEvent.clear(field)
    await userEvent.type(field, 'candy canes')
    await expect(canvas.getByText('Another category has that name.')).toBeVisible()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await userEvent.keyboard('{Escape}')
    await expect(field).toHaveValue('Stars')
    await expect(args.onRename).not.toHaveBeenCalled()
  },
}

/** Keyboard reordering: focus a handle, Space to lift, arrow to move, Space to drop. */
export const KeyboardReorder: Story = {
  render: () => <Reorderable />,
  play: async ({ canvas, canvasElement }) => {
    // dnd-kit announces each step; wait for it so the next key isn't pressed too soon.
    const announcer = () => canvasElement.ownerDocument.querySelector('[id^="DndLiveRegion"]')
    canvas.getByRole('button', { name: 'Reorder Candy Canes' }).focus()
    await userEvent.keyboard(' ')
    await waitFor(() => expect(announcer()).toHaveTextContent('moved to position 3'))
    await userEvent.keyboard('{ArrowUp}')
    await waitFor(() => expect(announcer()).toHaveTextContent('moved to position 2'))
    await userEvent.keyboard(' ')
    await waitFor(() =>
      expect(names(canvas.getAllByLabelText('Category name'))).toEqual([
        'Gingerbread People',
        'Candy Canes',
        'Stars',
      ]),
    )
  },
}
