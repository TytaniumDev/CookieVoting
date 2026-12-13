import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const updateDoc = vi.fn<(ref: unknown, data: unknown) => Promise<void>>(async () => {})
const join = vi.fn<(data: unknown) => Promise<{ data: { viewerId: string } }>>(async () => ({
  data: { viewerId: 'visit-1' },
}))

vi.mock('./firebase.ts', () => ({
  app: {},
  db: {},
  emulatorHost: 'localhost',
  usingEmulators: false,
}))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, path: string) => path,
  serverTimestamp: () => 'now',
  updateDoc,
}))
vi.mock('firebase/functions', () => ({
  getFunctions: () => ({}),
  connectFunctionsEmulator: () => {},
  httpsCallable: (_functions: unknown, name: string) => (name === 'joinWarRoom' ? join : null),
}))

const { useWarRoomVisit } = await import('./warRoom.ts')

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  sessionStorage.clear()
  updateDoc.mockClear()
  join.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function setVisibility(state: DocumentVisibilityState) {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('useWarRoomVisit', () => {
  it("joins once on a tab's first visit, then keeps that visit fresh every minute", async () => {
    renderHook(() => useWarRoomVisit('ev', true))
    await vi.waitFor(() => expect(join).toHaveBeenCalledWith({ eventId: 'ev' }))
    expect(sessionStorage.getItem('warRoomVisit/ev')).toBe('visit-1')
    expect(updateDoc).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(updateDoc).toHaveBeenCalledWith('events/ev/viewers/visit-1', { lastSeen: 'now' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(updateDoc).toHaveBeenCalledTimes(2)
    expect(join).toHaveBeenCalledTimes(1)
  })

  it('keeps the same visit after a reload', async () => {
    sessionStorage.setItem('warRoomVisit/ev', 'visit-9')
    renderHook(() => useWarRoomVisit('ev', true))
    await vi.waitFor(() =>
      expect(updateDoc).toHaveBeenCalledWith('events/ev/viewers/visit-9', { lastSeen: 'now' }),
    )
    expect(join).not.toHaveBeenCalled()
  })

  it('starts a new visit when the old one is gone', async () => {
    sessionStorage.setItem('warRoomVisit/ev', 'gone')
    updateDoc.mockRejectedValueOnce(Object.assign(new Error('missing'), { code: 'not-found' }))
    renderHook(() => useWarRoomVisit('ev', true))
    await vi.waitFor(() => expect(join).toHaveBeenCalledTimes(1))
    await vi.waitFor(() => expect(sessionStorage.getItem('warRoomVisit/ev')).toBe('visit-1'))
  })

  it('stops while hidden and carries on when visible again', async () => {
    sessionStorage.setItem('warRoomVisit/ev', 'visit-9')
    renderHook(() => useWarRoomVisit('ev', true))
    await vi.waitFor(() => expect(updateDoc).toHaveBeenCalledTimes(1))
    setVisibility('hidden')
    await vi.advanceTimersByTimeAsync(180_000)
    expect(updateDoc).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    await vi.waitFor(() => expect(updateDoc).toHaveBeenCalledTimes(2))
  })

  it('stops on unmount, and waits for the voter to be signed in', async () => {
    const { unmount } = renderHook(() => useWarRoomVisit('ev', false))
    await vi.advanceTimersByTimeAsync(120_000)
    expect(join).not.toHaveBeenCalled()
    unmount()
    sessionStorage.setItem('warRoomVisit/ev', 'visit-9')
    const signedIn = renderHook(() => useWarRoomVisit('ev', true))
    await vi.waitFor(() => expect(updateDoc).toHaveBeenCalledTimes(1))
    signedIn.unmount()
    await vi.advanceTimersByTimeAsync(120_000)
    expect(updateDoc).toHaveBeenCalledTimes(1)
  })
})
