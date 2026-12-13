import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { startWait } from './monitoring.ts'
import { useTimedWait } from './useTimedWait.ts'

const { stop } = vi.hoisted(() => ({ stop: vi.fn<() => void>() }))
vi.mock('./monitoring.ts', () => ({ startWait: vi.fn<() => () => void>(() => stop) }))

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
    vi.mocked(startWait).mockClear()
    stop.mockClear()
    const { unmount } = renderHook(() => useTimedWait(true, 'Loading the event'))
    expect(startWait).toHaveBeenCalledExactlyOnceWith('Loading the event')
    unmount()
    expect(stop).toHaveBeenCalledOnce()
  })
})
