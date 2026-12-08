import { render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reportError } from '../lib/monitoring.ts'
import { reloadOnce } from '../lib/staleChunk.ts'
import { RouteErrorPage } from './RouteErrorPage.tsx'

vi.mock('../lib/monitoring.ts', () => ({
  reportError: vi.fn<(error: unknown, action: string) => void>(),
}))
vi.mock('../lib/staleChunk.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/staleChunk.ts')>()),
  reloadOnce: vi.fn<() => boolean>(() => true),
}))

function renderFailing(error: Error) {
  const router = createMemoryRouter([
    {
      path: '/',
      ErrorBoundary: RouteErrorPage,
      lazy: () => Promise.reject(error),
    },
  ])
  render(<RouterProvider router={router} />)
}

const stale = new TypeError('Failed to fetch dynamically imported module: /assets/a.js')

describe('RouteErrorPage', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  beforeEach(() => vi.clearAllMocks())

  it('reloads into the new build when a page chunk is gone, without an error card', async () => {
    renderFailing(stale)
    expect(await screen.findByRole('status')).toHaveTextContent('Loading')
    expect(reloadOnce).toHaveBeenCalledOnce()
    expect(screen.queryByRole('heading', { name: 'Oh, crumbs!' })).not.toBeInTheDocument()
    expect(reportError).not.toHaveBeenCalled()
  })

  it('asks to try again when the chunk still would not load after reloading', async () => {
    vi.mocked(reloadOnce).mockReturnValue(false)
    renderFailing(stale)
    expect(await screen.findByText(/didn't load/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    // Reported from an effect, which can run just after the card first shows.
    await waitFor(() => expect(reportError).toHaveBeenCalled())
  })

  it('shows a friendly message for other errors', async () => {
    renderFailing(new Error('boom'))
    expect(await screen.findByRole('heading', { name: 'Oh, crumbs!' })).toBeInTheDocument()
    expect(screen.getByText(/Something went wrong/)).toBeInTheDocument()
    expect(reloadOnce).not.toHaveBeenCalled()
  })
})
