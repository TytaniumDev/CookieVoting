import type { PastEventImport } from '@cookie-voting/shared'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, userEvent } from 'storybook/test'
import { PastYearImport } from './PastYearImport.tsx'

// A 1×1 JPEG: the stories never show the photos.
const photo =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q=='

const file: PastEventImport = {
  version: 1,
  name: 'Cookie Decorating Contest 2024',
  heldAt: '2024-12-21T20:00:00.000Z',
  categories: [
    { name: 'People', labels: ['A', 'B', 'C', 'D'], photo },
    { name: 'Candy Canes', labels: ['A', 'B', 'C', 'D', 'E'], photo },
    { name: 'Cats', labels: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], photo },
  ],
  responses: [
    ['A', 'C', 'G'],
    ['B', null, 'G'],
  ],
}

const meta = {
  component: PastYearImport,
  args: { file: null, onChooseFile: fn(), onImport: fn() },
} satisfies Meta<typeof PastYearImport>

export default meta
type Story = StoryObj<typeof meta>

/** Nothing chosen yet: choosing a file hands it to the page to read. */
export const ChooseFile: Story = {
  play: async ({ args, canvas }) => {
    const input = canvas.getByLabelText('Choose import file')
    await userEvent.upload(input, new File(['{}'], '2024.json', { type: 'application/json' }))
    await expect(args.onChooseFile).toHaveBeenCalledOnce()
  },
}

/** A checked file: its categories and vote count, ready to import. */
export const Chosen: Story = {
  args: { file },
  play: async ({ args, canvas }) => {
    await expect(canvas.getByText(/2 votes/)).toBeVisible()
    await expect(canvas.getByText('7 cookies (A–G)')).toBeVisible()
    await userEvent.click(canvas.getByRole('button', { name: /Import Cookie Decorating/ }))
    await expect(args.onImport).toHaveBeenCalledOnce()
  },
}

export const NotAnImportFile: Story = {
  args: { error: "This isn't a past-year import file: it has no photos." },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole('alert')).toHaveTextContent('no photos')
  },
}

export const Importing: Story = { args: { file, progress: 0.4 } }
