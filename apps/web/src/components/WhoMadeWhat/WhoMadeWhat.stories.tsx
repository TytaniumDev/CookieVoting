import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, within } from 'storybook/test'
import { WhoMadeWhat } from './WhoMadeWhat.tsx'

const photo = { url: '/plates/4-cookies_stars.jpg', width: 2048, height: 1536 }
const cookie = (id: string, x: number, y: number) => ({
  id,
  box: { x, y, width: 0.3, height: 0.37 },
  photo,
})
const a = cookie('a', 0.08, 0.1)
const b = cookie('b', 0.55, 0.08)
const c = cookie('c', 0.1, 0.55)
const d = cookie('d', 0.56, 0.54)

const meta = {
  component: WhoMadeWhat,
  args: {
    categories: [
      { id: 'stars', name: 'Stars', cookies: [c, a] },
      { id: 'trees', name: 'Trees', cookies: [d, b] },
      { id: 'best', name: 'Best overall', cookies: [a, b, c, d], bonus: true },
    ],
    whoMadeWhat: {
      bakers: { carmen: 'Carmen', ann: 'Ann', dev: 'Dev' },
      cookieBakers: { a: 'carmen', b: 'carmen', c: 'ann', d: 'dev' },
    },
  },
  decorators: [
    (Story) => (
      <div className="max-w-[375px]">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof WhoMadeWhat>

export default meta
type Story = StoryObj<typeof meta>

export const Default: Story = {
  play: async ({ canvas }) => {
    const bakers = canvas.getByRole('region', { name: 'Bakers' })
    const names = within(bakers)
      .getAllByRole('listitem')
      .map((row) => row.textContent)
    await expect(names).toEqual(['Ann1 cookie', 'Carmen2 cookies', 'Dev1 cookie'])
    await expect(canvas.getByRole('region', { name: 'Stars' })).toBeVisible()
    // Bonus categories repeat cookies already listed, so they're left out.
    await expect(canvas.queryByRole('region', { name: 'Best overall' })).toBeNull()
    // No votes, places or points before results open.
    await expect(canvas.queryByText(/pts?\b/)).toBeNull()
    await expect(canvas.queryByRole('img', { name: /place/ })).toBeNull()
  },
}

/** A cookie whose baker isn't tagged yet. */
export const UntaggedCookie: Story = {
  args: {
    whoMadeWhat: {
      bakers: { carmen: 'Carmen', ann: 'Ann', dev: 'Dev' },
      cookieBakers: { a: 'carmen', b: 'carmen', c: 'ann' },
    },
  },
  play: async ({ canvas }) => {
    const trees = within(canvas.getByRole('region', { name: 'Trees' }))
    await expect(trees.getByText('No baker')).toBeVisible()
  },
}

export const NoBakers: Story = {
  args: { whoMadeWhat: { bakers: {}, cookieBakers: {} } },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No bakers yet.')).toBeVisible()
  },
}

/** A baker with more cookies than fit: three show, the count says how many. */
export const ManyCookies: Story = {
  args: {
    whoMadeWhat: {
      bakers: { carmen: 'Carmen' },
      cookieBakers: { a: 'carmen', b: 'carmen', c: 'carmen', d: 'carmen' },
    },
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('4 cookies')).toBeVisible()
  },
}
