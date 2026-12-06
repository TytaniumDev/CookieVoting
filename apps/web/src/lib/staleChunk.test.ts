import { beforeEach, describe, expect, it, vi } from 'vitest'

// The module remembers that a reload has started, so each test gets a fresh copy.
let staleChunk: typeof import('./staleChunk.ts')
beforeEach(async () => {
  vi.resetModules()
  staleChunk = await import('./staleChunk.ts')
})

function memoryStorage() {
  const items = new Map<string, string>()
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  }
}

/** Resolves true if the promise hasn't settled after a few ticks. */
async function isPending(promise: Promise<unknown>) {
  let settled = false
  void promise.then(
    () => (settled = true),
    () => (settled = true),
  )
  await new Promise((resolve) => setTimeout(resolve, 10))
  return !settled
}

const stale = new TypeError('Failed to fetch dynamically imported module: /assets/a.js')

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/assets/AdminHomePage-Cg3K8Ayn.js',
    'error loading dynamically imported module: https://x/assets/a.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/a.css',
  ])('recognises %s', (message) => {
    expect(staleChunk.isChunkLoadError(new TypeError(message))).toBe(true)
  })

  it('ignores other errors', () => {
    expect(staleChunk.isChunkLoadError(new Error('permission-denied'))).toBe(false)
    expect(staleChunk.isChunkLoadError('Failed to fetch dynamically imported module')).toBe(false)
  })
})

describe('reloadOnce', () => {
  it('reloads the first time', () => {
    const reload = vi.fn<() => void>()
    expect(staleChunk.isReloading()).toBe(false)
    expect(staleChunk.reloadOnce(memoryStorage(), reload, 1_000_000)).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
    expect(staleChunk.isReloading()).toBe(true)
  })

  it("doesn't loop when the reload didn't help", () => {
    const storage = memoryStorage()
    const reload = vi.fn<() => void>()
    staleChunk.reloadOnce(storage, reload, 1_000_000)
    expect(staleChunk.reloadOnce(storage, reload, 1_005_000)).toBe(false)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('reloads again after a later deploy', () => {
    const storage = memoryStorage()
    const reload = vi.fn<() => void>()
    staleChunk.reloadOnce(storage, reload, 1_000_000)
    expect(staleChunk.reloadOnce(storage, reload, 5_000_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })
})

describe('loadChunk', () => {
  it('returns the module', async () => {
    await expect(staleChunk.loadChunk(async () => 'page')).resolves.toBe('page')
  })

  it('reloads instead of failing when the chunk is gone', async () => {
    const reload = vi.fn<() => boolean>(() => true)
    expect(await isPending(staleChunk.loadChunk(() => Promise.reject(stale), reload))).toBe(true)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('fails when reloading already did not help', async () => {
    await expect(
      staleChunk.loadChunk(
        () => Promise.reject(stale),
        () => false,
      ),
    ).rejects.toBe(stale)
  })

  it('fails on other errors without reloading', async () => {
    const reload = vi.fn<() => boolean>(() => true)
    const error = new Error('boom')
    await expect(staleChunk.loadChunk(() => Promise.reject(error), reload)).rejects.toBe(error)
    expect(reload).not.toHaveBeenCalled()
  })

  it('waits for the page to go once a reload has started, whatever the error', async () => {
    staleChunk.reloadOnce(memoryStorage(), () => {}, 1_000_000)
    const reload = vi.fn<() => boolean>(() => false)
    const error = new TypeError("Cannot read properties of undefined (reading 'AdminGate')")
    expect(await isPending(staleChunk.loadChunk(() => Promise.reject(error), reload))).toBe(true)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('listenForStaleChunks', () => {
  it("reloads on Vite's preload error without turning the import into undefined", async () => {
    const location = { assign: vi.fn<(url: string) => void>(), reload: vi.fn<() => void>() }
    vi.stubGlobal('location', location)
    sessionStorage.clear()
    staleChunk.listenForStaleChunks()

    const event = new Event('vite:preloadError', { cancelable: true })
    window.dispatchEvent(event)

    expect(location.reload).toHaveBeenCalledOnce()
    // Left alone, Vite rethrows the chunk error, which loadChunk then waits out.
    expect(event.defaultPrevented).toBe(false)
    expect(await isPending(staleChunk.loadChunk(() => Promise.reject(stale)))).toBe(true)
    vi.unstubAllGlobals()
  })

  it('reloads to where a link was heading', () => {
    const location = { assign: vi.fn<(url: string) => void>(), reload: vi.fn<() => void>() }
    vi.stubGlobal('location', location)
    sessionStorage.clear()
    staleChunk.reloadToPendingNavigation(() => '/event/abc/results')

    staleChunk.reloadOnce()

    expect(location.assign).toHaveBeenCalledWith('/event/abc/results')
    expect(location.reload).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
