import type { EventStatus } from '@cookie-voting/shared'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Timestamp } from 'firebase/firestore'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { VotableCategory } from './BallotFlow.tsx'
import { WaitingRoom } from './WaitingRoom.tsx'

vi.mock('../../lib/ballots.ts', () => ({
  updateBallotCategory: vi.fn<() => Promise<void>>(),
  lockBallot: vi.fn<() => Promise<void>>(() => Promise.resolve()),
}))
vi.mock('../../lib/data.ts', () => ({
  useWhoMadeWhat: () => ({
    status: 'ready',
    data: { bakers: { ann: 'Ann' }, cookieBakers: { a: 'ann' } },
  }),
}))
vi.mock('../../lib/firebase.ts', () => ({ reconnectFirestore: vi.fn<() => Promise<void>>() }))
vi.mock('../../lib/voterStats.ts', () => ({
  recordChangeAfterSending: vi.fn<() => void>(),
}))
vi.mock('../../lib/monitoring.ts', () => ({
  reportError: vi.fn<() => void>(),
  reportSlow: vi.fn<() => void>(),
  startWait: vi.fn<() => () => void>(() => () => {}),
}))

const stars: VotableCategory = {
  id: 'stars',
  name: 'Stars',
  cookies: ['a', 'b', 'c'].map((id) => ({
    id,
    box: { x: 0, y: 0, width: 0.3, height: 0.3 },
    photo: { url: 'https://example.com/p.jpg', width: 400, height: 300 },
  })),
}

function renderWaitingRoom(status: EventStatus, lockedAt?: unknown) {
  const now = {} as Timestamp
  const event = { id: 'e', name: 'Bake-Off', status, createdAt: now, updatedAt: now }
  const router = createMemoryRouter([
    {
      path: '/',
      element: (
        <WaitingRoom
          event={event}
          categories={[stars]}
          ballot={{ rankings: { stars: ['a', 'b', 'c'] }, lockedAt }}
          uid="u"
        />
      ),
    },
  ])
  render(<RouterProvider router={router} />)
}

describe('WaitingRoom', () => {
  beforeAll(() => {
    // jsdom has no modal dialogs; the confirm dialog only needs them to open and close.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true
    }
    HTMLDialogElement.prototype.close = function () {
      this.open = false
    }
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

  it('warns, then locks the picks, before showing who made what', async () => {
    const { lockBallot } = await import('../../lib/ballots.ts')
    renderWaitingRoom('voting')
    await userEvent.click(screen.getByRole('button', { name: 'See who made what' }))
    expect(lockBallot).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Lock my picks' }))
    expect(lockBallot).toHaveBeenCalledWith('e', 'u')
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Who made what' })).toBeTruthy())
    expect(screen.getAllByText('Ann')).toHaveLength(2)
  })

  it('keeps locked picks read-only, and opens who made what without asking again', async () => {
    renderWaitingRoom('voting', {})
    expect(screen.queryByText(/paused voting/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Change Stars' })).toBeNull()
    expect(screen.getByText(/Locked in/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'See who made what' }))
    expect(screen.getByRole('heading', { name: 'Who made what' })).toBeTruthy()
  })

  it('leaves who made what to the results once they open', () => {
    renderWaitingRoom('results')
    expect(screen.queryByRole('button', { name: 'See who made what' })).toBeNull()
  })
})
