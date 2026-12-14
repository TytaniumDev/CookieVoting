import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { startWait } from './monitoring.ts'
import { useTimedWait } from './useTimedWait.ts'

const { stop } = vi.hoisted(() => ({ stop: vi.fn<() => void>() }))
vi.mock('./monitoring.ts', () => ({ startWait: vi.fn<() => () => void>(() => stop) }))

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  vi.mocked(startWait).mockClear()
  stop.mockClear()
})

function setVisibility(state: DocumentVisibilityState) {
  visibility = state
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('useTimedWait', () => {
  it('times each stretch of being busy', () => {
    const { rerender } = renderHook(({ busy }) => useTimedWait(busy, 'save-category'), {
      initialProps: { busy: false },
    })
    expect(startWait).not.toHaveBeenCalled()
    rerender({ busy: true })
    expect(startWait).toHaveBeenCalledExactlyOnceWith('save-category')
    rerender({ busy: false })
    expect(stop).toHaveBeenCalledOnce()
  })

  it('ends the wait on unmount', () => {
    const { unmount } = renderHook(() => useTimedWait(true, 'Loading the event'))
    expect(startWait).toHaveBeenCalledExactlyOnceWith('Loading the event')
    unmount()
    expect(stop).toHaveBeenCalledOnce()
  })

  it('times only the stretches the page is on screen', () => {
    renderHook(() => useTimedWait(true, 'Loading the event'))
    expect(startWait).toHaveBeenCalledOnce()
    setVisibility('hidden')
    expect(stop).toHaveBeenCalledOnce()
    setVisibility('visible')
    expect(startWait).toHaveBeenCalledTimes(2)
  })

  it("doesn't start timing while the page is in the background", () => {
    visibility = 'hidden'
    renderHook(() => useTimedWait(true, 'Loading the event'))
    expect(startWait).not.toHaveBeenCalled()
  })
})
