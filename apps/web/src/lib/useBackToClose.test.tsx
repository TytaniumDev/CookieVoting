import { renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useBackToClose } from './useBackToClose.ts'

/** Goes back and waits for the browser's popstate. */
async function back() {
  const popped = new Promise((resolve) =>
    window.addEventListener('popstate', resolve, { once: true }),
  )
  window.history.back()
  await popped
}

describe('useBackToClose', () => {
  it('adds a history entry while open, which Back takes off to close it', async () => {
    const start = window.history.length
    const onClose = vi.fn<() => void>()
    const { rerender } = renderHook(({ open }) => useBackToClose(open, onClose), {
      initialProps: { open: false },
    })
    expect(window.history.length).toBe(start)
    rerender({ open: true })
    expect(window.history.length).toBe(start + 1)
    expect(onClose).not.toHaveBeenCalled()
    await back()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('takes its entry off again when closed some other way', async () => {
    const onClose = vi.fn<() => void>()
    const { rerender } = renderHook(({ open }) => useBackToClose(open, onClose), {
      initialProps: { open: true },
    })
    const opened = window.history.state as unknown
    const popped = new Promise((resolve) =>
      window.addEventListener('popstate', resolve, { once: true }),
    )
    rerender({ open: false })
    await popped
    expect(window.history.state).not.toEqual(opened)
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes only the top one of two open pop-ups', async () => {
    const under = vi.fn<() => void>()
    const over = vi.fn<() => void>()
    renderHook(() => useBackToClose(true, under))
    const top = renderHook(({ open }) => useBackToClose(open, over), {
      initialProps: { open: true },
    })
    await back()
    expect(over).toHaveBeenCalledOnce()
    expect(under).not.toHaveBeenCalled()
    top.rerender({ open: false })
    await back()
    expect(under).toHaveBeenCalledOnce()
  })
})
