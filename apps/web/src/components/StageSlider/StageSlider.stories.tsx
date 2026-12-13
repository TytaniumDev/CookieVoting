import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fireEvent, fn, userEvent } from 'storybook/test'
import { StageSlider } from './StageSlider.tsx'

const stops = [
  { id: 'voting', label: 'Voting open' },
  { id: 'results', label: 'Results open' },
  { id: 'closed', label: 'Voting closed' },
]

const meta = {
  component: StageSlider,
  parameters: { layout: 'padded' },
  args: { label: 'Event stage', stops, value: 'voting', onChange: fn() },
  decorators: [
    (Story) => (
      <div className="max-w-md">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof StageSlider>

export default meta
type Story = StoryObj<typeof meta>

/** Drags the handle to the middle of stop `index` (0-based) of three. */
function dragTo(handle: HTMLElement, index: number) {
  const track = handle.parentElement!.getBoundingClientRect()
  const start = handle.getBoundingClientRect()
  const from = { clientX: start.left + start.width / 2, clientY: start.top + 10, pointerId: 1 }
  const x = track.left + ((index + 0.5) / 3) * track.width
  fireEvent.pointerDown(handle, { ...from, button: 0 })
  fireEvent.pointerMove(handle, { ...from, clientX: x })
  fireEvent.pointerUp(handle, { ...from, clientX: x })
}

export const VotingOpen: Story = {
  play: async ({ args, canvas }) => {
    const handle = canvas.getByRole('slider', { name: 'Event stage' })
    await expect(handle).toHaveAttribute('aria-valuetext', 'Voting open')
    // Tapping a stage's name does nothing: the handle has to be dragged.
    await userEvent.click(canvas.getByText('Voting closed'))
    await expect(args.onChange).not.toHaveBeenCalled()
    dragTo(handle, 1)
    await expect(args.onChange).toHaveBeenCalledWith('results')
  },
}

export const ResultsOpen: Story = {
  args: { value: 'results' },
  play: async ({ args, canvas }) => {
    const handle = canvas.getByRole('slider')
    // A drag that ends back where it started changes nothing.
    dragTo(handle, 1)
    await expect(args.onChange).not.toHaveBeenCalled()
    handle.focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect(args.onChange).toHaveBeenCalledWith('closed')
    await userEvent.keyboard('{ArrowLeft}')
    await expect(args.onChange).toHaveBeenLastCalledWith('voting')
  },
}

/** Once closed, results can't be hidden: the slider only goes back to Results open. */
export const VotingClosed: Story = {
  args: {
    value: 'closed',
    stops: stops.map((stop) => ({ ...stop, allowed: stop.id !== 'voting' })),
  },
  play: async ({ args, canvas }) => {
    const handle = canvas.getByRole('slider')
    dragTo(handle, 0)
    await expect(args.onChange).not.toHaveBeenCalled()
    dragTo(handle, 1)
    await expect(args.onChange).toHaveBeenCalledWith('results')
  },
}

export const Disabled: Story = {
  args: { disabled: true },
  play: async ({ args, canvas }) => {
    dragTo(canvas.getByRole('slider'), 2)
    await expect(args.onChange).not.toHaveBeenCalled()
  },
}
