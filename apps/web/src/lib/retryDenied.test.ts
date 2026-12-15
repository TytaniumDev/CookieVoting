import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { retryDenied } from './retryDenied.ts'
import type { Subscribe } from './useSubscription.ts'

const denied = Object.assign(new Error('Missing or insufficient permissions.'), {
  code: 'permission-denied',
})

/** A fake listener that fails with each error in turn, then sends `data`. */
function failing(errors: Error[], data: string) {
  const stops: Mock<() => void>[] = []
  const subscribe = vi.fn<Subscribe<string>>((onData, onError) => {
    const error = errors.shift()
    if (error) onError(error)
    else onData(data)
    const stop = vi.fn<() => void>()
    stops.push(stop)
    return stop
  })
  return { subscribe, stops }
}

describe('retryDenied', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('starts the listener again after a denied read, and passes the data on', async () => {
    const { subscribe } = failing([denied], 'ballot')
    const onData = vi.fn<(data: string) => void>()
    const onError = vi.fn<(error: Error) => void>()
    retryDenied(subscribe, 3, 1000)(onData, onError)
    expect(onData).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(subscribe).toHaveBeenCalledTimes(2)
    expect(onData).toHaveBeenCalledExactlyOnceWith('ballot')
    expect(onError).not.toHaveBeenCalled()
  })

  it('passes the error on once the retries run out', async () => {
    const { subscribe } = failing([denied, denied, denied], 'ballot')
    const onError = vi.fn<(error: Error) => void>()
    retryDenied(subscribe, 2, 1000)(() => {}, onError)
    await vi.advanceTimersByTimeAsync(2000)
    expect(subscribe).toHaveBeenCalledTimes(3)
    expect(onError).toHaveBeenCalledExactlyOnceWith(denied)
  })

  it('passes other errors on straight away', () => {
    const offline = Object.assign(new Error('offline'), { code: 'unavailable' })
    const { subscribe } = failing([offline], 'ballot')
    const onError = vi.fn<(error: Error) => void>()
    retryDenied(subscribe)(() => {}, onError)
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(onError).toHaveBeenCalledExactlyOnceWith(offline)
  })

  it('stops the current listener and any waiting retry when stopped', async () => {
    const { subscribe, stops } = failing([denied], 'ballot')
    const stop = retryDenied(
      subscribe,
      3,
      1000,
    )(
      () => {},
      () => {},
    )
    stop()
    await vi.advanceTimersByTimeAsync(1000)
    expect(subscribe).toHaveBeenCalledTimes(1)
    expect(stops[0]).toHaveBeenCalled()
  })

  it('waits for beforeRetry (a new App Check token) before each retry', async () => {
    const { subscribe } = failing([denied], 'event')
    let renewed = () => {}
    const renewal = () => new Promise<void>((resolve) => (renewed = () => resolve()))
    const beforeRetry = vi.fn<() => Promise<void>>(renewal)
    const onData = vi.fn<(data: string) => void>()
    retryDenied(subscribe, 3, 1000, beforeRetry)(onData, () => {})
    await vi.advanceTimersByTimeAsync(1000)
    expect(beforeRetry).toHaveBeenCalledOnce()
    expect(subscribe).toHaveBeenCalledTimes(1)
    renewed()
    await vi.advanceTimersByTimeAsync(0)
    expect(subscribe).toHaveBeenCalledTimes(2)
    expect(onData).toHaveBeenCalledExactlyOnceWith('event')
  })

  it("doesn't restart a listener stopped while beforeRetry was running", async () => {
    const { subscribe } = failing([denied], 'event')
    let renewed = () => {}
    const beforeRetry = () => new Promise<void>((resolve) => (renewed = () => resolve()))
    const ignore = () => {}
    const stop = retryDenied(subscribe, 3, 1000, beforeRetry)(ignore, ignore)
    await vi.advanceTimersByTimeAsync(1000)
    stop()
    renewed()
    await vi.advanceTimersByTimeAsync(0)
    expect(subscribe).toHaveBeenCalledTimes(1)
  })
})
