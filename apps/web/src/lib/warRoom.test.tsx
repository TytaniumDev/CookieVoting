import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const setDoc = vi.fn<(ref: unknown, data: unknown) => Promise<void>>(async () => {})
const deleteDoc = vi.fn<(ref: unknown) => Promise<void>>(async () => {})

vi.mock('./firebase.ts', () => ({
  app: {},
  db: {},
  emulatorHost: 'localhost',
  usingEmulators: true,
}))
vi.mock('firebase/firestore', () => ({
  doc: (_db: unknown, path: string) => path,
  serverTimestamp: () => 'now',
  setDoc,
  deleteDoc,
}))

const { usePresenceHeartbeat } = await import('./warRoom.ts')

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  setDoc.mockClear()
  deleteDoc.mockClear()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function setVisibility(state: DocumentVisibilityState) {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}

describe('usePresenceHeartbeat', () => {
  it('checks in at once and every minute while visible', () => {
    renderHook(() => usePresenceHeartbeat('ev', 'u1'))
    expect(setDoc).toHaveBeenCalledWith('events/ev/presence/u1', { lastSeen: 'now' })
    vi.advanceTimersByTime(60_000)
    vi.advanceTimersByTime(60_000)
    expect(setDoc).toHaveBeenCalledTimes(3)
  })

  it('leaves when hidden and comes back when visible again', () => {
    renderHook(() => usePresenceHeartbeat('ev', 'u1'))
    setVisibility('hidden')
    expect(deleteDoc).toHaveBeenCalledWith('events/ev/presence/u1')
    vi.advanceTimersByTime(180_000)
    expect(setDoc).toHaveBeenCalledTimes(1)
    setVisibility('visible')
    expect(setDoc).toHaveBeenCalledTimes(2)
  })

  it('leaves on unmount and when the page goes away', () => {
    const { unmount } = renderHook(() => usePresenceHeartbeat('ev', 'u1'))
    window.dispatchEvent(new Event('pagehide'))
    expect(deleteDoc).toHaveBeenCalledTimes(1)
    unmount()
    expect(deleteDoc).toHaveBeenCalledTimes(2)
    vi.advanceTimersByTime(120_000)
    expect(setDoc).toHaveBeenCalledTimes(1)
  })

  it('waits for the voter to be signed in', () => {
    renderHook(() => usePresenceHeartbeat('ev', null))
    expect(setDoc).not.toHaveBeenCalled()
  })
})
