import type { EventStatus } from '@cookie-voting/shared'
import { render, screen } from '@testing-library/react'
import type { Timestamp } from 'firebase/firestore'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { VotableCategory } from './BallotFlow.tsx'
import { WaitingRoom } from './WaitingRoom.tsx'

vi.mock('../../lib/ballots.ts', () => ({ updateBallotCategory: vi.fn<() => Promise<void>>() }))
vi.mock('../../lib/firebase.ts', () => ({ reconnectFirestore: vi.fn<() => Promise<void>>() }))
vi.mock('../../lib/monitoring.ts', () => ({ reportSlow: vi.fn<() => void>() }))

const stars: VotableCategory = {
  id: 'stars',
  name: 'Stars',
  order: 0,
  photo: { path: 'p.jpg', url: 'https://example.com/p.jpg', width: 400, height: 300 },
  cookies: ['a', 'b', 'c'].map((id) => ({ id, box: { x: 0, y: 0, width: 0.3, height: 0.3 } })),
}

function renderWaitingRoom(status: EventStatus) {
  const now = {} as Timestamp
  const event = { id: 'e', name: 'Bake-Off', status, createdAt: now, updatedAt: now }
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <WaitingRoom
          event={event}
          categories={[stars]}
          ballot={{ rankings: { stars: ['a', 'b', 'c'] } }}
          uid="u"
        />
      ),
    },
  ])
  render(<RouterProvider router={router} />)
}

describe('WaitingRoom', () => {
  beforeAll(() => {
    vi.stubGlobal('scrollTo', vi.fn<() => void>())
    // The scene is picked at random; the snow globe checks for reduced motion, which jsdom lacks.
    vi.stubGlobal(
      'matchMedia',
      vi.fn<(query: string) => Pick<MediaQueryList, 'matches'>>(() => ({ matches: true })),
    )
  })

  it('lets voters change their picks while voting is open', () => {
    renderWaitingRoom('voting')
    expect(screen.getByRole('button', { name: 'Change Stars' })).toBeTruthy()
  })

  it('keeps picks read-only, and says why, while an admin has voting closed', () => {
    renderWaitingRoom('setup')
    expect(screen.getByRole('heading', { name: 'Your votes are in' })).toBeTruthy()
    expect(screen.getByText(/paused voting/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Change Stars' })).toBeNull()
  })

  it('keeps picks read-only once results are open', () => {
    renderWaitingRoom('results')
    expect(screen.getByRole('link', { name: 'View results' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Change Stars' })).toBeNull()
  })
})
