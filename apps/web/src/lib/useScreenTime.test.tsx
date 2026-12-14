import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useScreenTime } from './useScreenTime.ts'

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

function setVisibility(state: DocumentVisibilityState) {
  visibility = state
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('useScreenTime', () => {
  it('marks each screen seen, then reports its time on screen when the voter moves on', () => {
    const onTime = vi.fn<(screen: string, ms: number) => void>()
    const { rerender, unmount } = renderHook(({ screen }) => useScreenTime(screen, onTime), {
      initialProps: { screen: 'choc' },
    })
    expect(onTime.mock.calls).toEqual([['choc', 0]])

    vi.advanceTimersByTime(30_000)
    rerender({ screen: 'sugar' })
    expect(onTime.mock.calls).toEqual([
      ['choc', 0],
      ['choc', 30_000],
      ['sugar', 0],
    ])

    vi.advanceTimersByTime(5_000)
    unmount()
    expect(onTime).toHaveBeenLastCalledWith('sugar', 5_000)
  })

  it("doesn't count time with the page in the background", () => {
    const onTime = vi.fn<(screen: string, ms: number) => void>()
    renderHook(() => useScreenTime('choc', onTime))
    vi.advanceTimersByTime(10_000)
    setVisibility('hidden')
    expect(onTime).toHaveBeenLastCalledWith('choc', 10_000)

    vi.advanceTimersByTime(600_000)
    setVisibility('visible')
    vi.advanceTimersByTime(4_000)
    setVisibility('hidden')
    expect(onTime).toHaveBeenLastCalledWith('choc', 4_000)
    expect(onTime).toHaveBeenCalledTimes(3)
  })
})
