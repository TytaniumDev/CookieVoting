import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, screen, userEvent } from 'storybook/test'
import { Button } from '../Button/Button.tsx'
import { RenameDialog } from './RenameDialog.tsx'

const meta = {
  component: RenameDialog,
  args: {
    open: true,
    title: 'Rename event',
    label: 'Event name',
    name: 'Christmas Cookie Bake-Off',
    onSave: fn(),
    onCancel: fn(),
  },
} satisfies Meta<typeof RenameDialog>

export default meta
type Story = StoryObj<typeof meta>

/** Save stays off until the name changes; Enter saves the trimmed name. */
export const SaveWithEnter: Story = {
  play: async ({ args }) => {
    // A modal dialog renders in the top layer, outside the story's canvas element.
    const field = screen.getByRole('textbox', { name: 'Event name' })
    await expect(field).toHaveFocus()
    await expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await userEvent.clear(field)
    await userEvent.type(field, '  Cookie Bake-Off 2026  {Enter}')
    await expect(args.onSave).toHaveBeenCalledWith('Cookie Bake-Off 2026')
  },
}

export const BlankNameCantSave: Story = {
  play: async ({ args }) => {
    const field = screen.getByRole('textbox', { name: 'Event name' })
    await userEvent.clear(field)
    await userEvent.type(field, '   {Enter}')
    await expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
    await expect(args.onSave).not.toHaveBeenCalled()
  },
}

export const Saving: Story = { args: { busy: true } }

export const SaveFailed: Story = {
  args: { error: 'You appear to be offline.' },
  play: async () => {
    await expect(screen.getByRole('alert')).toHaveTextContent('offline')
  },
}

function Opener() {
  const [name, setName] = useState('Bake-Off')
  const [open, setOpen] = useState(false)
  return (
    <>
      <p>{name}</p>
      <Button onClick={() => setOpen(true)}>Rename</Button>
      <RenameDialog
        open={open}
        title="Rename event"
        label="Event name"
        name={name}
        onSave={(next) => {
          setName(next)
          setOpen(false)
        }}
        onCancel={() => setOpen(false)}
      />
    </>
  )
}

/** Cancel throws the edit away: opening again starts from the saved name. */
export const CancelStartsFresh: Story = {
  render: () => <Opener />,
  play: async ({ canvas }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Rename' }))
    const field = screen.getByRole('textbox', { name: 'Event name' })
    await userEvent.type(field, ' typo')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    await expect(screen.queryByRole('dialog')).toBeNull()
    await userEvent.click(canvas.getByRole('button', { name: 'Rename' }))
    await expect(screen.getByRole('textbox', { name: 'Event name' })).toHaveValue('Bake-Off')
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  },
}
