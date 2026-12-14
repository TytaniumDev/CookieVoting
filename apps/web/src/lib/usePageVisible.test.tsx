import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePageVisible } from './usePageVisible.ts'

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

function setVisibility(state: DocumentVisibilityState) {
  visibility = state
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'))
  })
}

describe('usePageVisible', () => {
  it('follows the page going to the background and coming back', () => {
    const { result } = renderHook(() => usePageVisible())
    expect(result.current).toBe(true)
    setVisibility('hidden')
    expect(result.current).toBe(false)
    setVisibility('visible')
    expect(result.current).toBe(true)
  })
})
