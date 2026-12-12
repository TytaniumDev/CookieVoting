import type { Meta, StoryObj } from '@storybook/react-vite'
import { useState } from 'react'
import { expect, fn, userEvent } from 'storybook/test'
import { treesOnPhoto } from '../CategoryBallot/fixtures.ts'
import { BonusPicker, type BonusPickerGroup, type BonusPickerProps } from './BonusPicker.tsx'

const group = (id: string, name: string, from: number, to: number): BonusPickerGroup => ({
  id,
  name,
  cookies: treesOnPhoto
    .slice(from, to)
    .map((cookie, i) => ({ ...cookie, label: `${name} ${i + 1}` })),
})
const groups = [group('sugar', 'Sugar cookies', 0, 3), group('ginger', 'Gingerbread', 3, 6)]

/** Keeps the picks in state, as Firestore would, so taps show. */
function Stateful(props: BonusPickerProps) {
  const [picked, setPicked] = useState(new Set(props.picked))
  return (
    <BonusPicker
      {...props}
      picked={picked}
      onChange={(ids, isPicked) => {
        props.onChange(ids, isPicked)
        setPicked((old) => {
          const next = new Set(old)
          for (const id of ids) {
            if (isPicked) next.add(id)
            else next.delete(id)
          }
          return next
        })
      }}
    />
  )
}

const meta = {
  component: BonusPicker,
  parameters: { layout: 'padded' },
  args: { groups, picked: new Set<string>(), onChange: fn() },
  render: (args) => <Stateful {...args} />,
  decorators: [
    (Story) => (
      <div className="max-w-[375px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof BonusPicker>

export default meta
type Story = StoryObj<typeof meta>

export const NonePicked: Story = {
  play: async ({ args, canvas }) => {
    await expect(canvas.getByText('0 of 6 cookies in')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Select all' }))
    await expect(args.onChange).toHaveBeenCalledWith(['t1', 't2', 't3', 't4', 't5', 't6'], true)
    await expect(canvas.getByText('6 of 6 cookies in')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Clear all' }))
    await expect(args.onChange).toHaveBeenLastCalledWith(
      ['t1', 't2', 't3', 't4', 't5', 't6'],
      false,
    )
  },
}

export const SomePicked: Story = {
  args: { picked: new Set(['t1', 't5']) },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Sugar cookies 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    // Add all only adds the ones not in yet.
    await userEvent.click(canvas.getByRole('button', { name: 'Add all Sugar cookies' }))
    await expect(args.onChange).toHaveBeenCalledWith(['t2', 't3'], true)
    await expect(canvas.getByRole('button', { name: 'Take out all Sugar cookies' })).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: 'Gingerbread 2' }))
    await expect(args.onChange).toHaveBeenLastCalledWith(['t5'], false)
  },
}

export const AllPicked: Story = {
  args: { picked: new Set(treesOnPhoto.map((c) => c.id)) },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Clear all' })).toBeVisible()
  },
}

export const NoCookiesYet: Story = {
  args: { groups: [] },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('button', { name: 'Select all' })).toBeDisabled()
  },
}
