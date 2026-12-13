import type { Meta, StoryObj } from '@storybook/react-vite'
import { expect, fn, screen, userEvent } from 'storybook/test'
import { CookiePhotos } from './CookiePhotos.tsx'

const photo = { url: '/plates/4-cookies_stars.jpg', width: 2048, height: 1536 }
const cookie = (id: string, x: number, y: number) => ({
  id,
  box: { x, y, width: 0.3, height: 0.37 },
  photo,
})

const meta = {
  component: CookiePhotos,
  args: {
    onClose: fn(),
    photos: {
      title: 'Carmen',
      subtitle: '2 cookies',
      cookies: [
        { cookie: cookie('a', 0.08, 0.1), caption: 'Stars' },
        { cookie: cookie('b', 0.55, 0.08), caption: 'Trees' },
      ],
    },
  },
} satisfies Meta<typeof CookiePhotos>

export default meta
type Story = StoryObj<typeof meta>

/** A baker's cookies, each big with its category under it. */
export const BakersCookies: Story = {
  play: async ({ args }) => {
    // A modal dialog renders in the top layer, outside the story's canvas element.
    const dialog = screen.getByRole('dialog', { name: 'Carmen' })
    await expect(dialog).toBeVisible()
    await expect(screen.getByRole('img', { name: "Carmen's Stars cookie" })).toBeVisible()
    await expect(screen.getByText('Trees')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await expect(args.onClose).toHaveBeenCalled()
  },
}

/** One cookie from a category list: the category is the subtitle, so no caption. */
export const OneCookie: Story = {
  args: {
    photos: {
      title: 'Ann',
      subtitle: 'Stars',
      cookies: [{ cookie: cookie('c', 0.1, 0.55), caption: '' }],
    },
  },
  play: async () => {
    await expect(screen.getByRole('img', { name: "Ann's cookie" })).toBeVisible()
  },
}

export const Closed: Story = {
  args: { photos: null },
  play: async () => {
    await expect(screen.queryByRole('dialog')).toBeNull()
  },
}
