/**
 * After a deploy, a tab opened earlier still asks for the old build's lazy chunks, which
 * Hosting no longer has. A fresh page load picks up the new build, so we reload once.
 */

const RELOADED_AT_KEY = 'stale-chunk-reloaded-at'
/** A second failure this soon after our reload means reloading won't help. */
const RETRY_WINDOW_MS = 30_000

// Chrome, Firefox and Safari word the failure differently.
const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i

let reloading = false
let pendingUrl: () => string | undefined = () => undefined

export function isChunkLoadError(error: unknown): boolean {
  return error instanceof Error && CHUNK_ERROR.test(error.message)
}

/** Whether a reload has started, so the page is about to go and errors don't matter. */
export function isReloading(): boolean {
  return reloading
}

/**
 * Lets the reload land where the tapped link was heading. The router only changes the URL
 * once the next page has loaded, so a plain reload would stay on the page the voter left.
 */
export function reloadToPendingNavigation(getUrl: () => string | undefined) {
  pendingUrl = getUrl
}

function reloadPage() {
  const url = pendingUrl()
  if (url) window.location.assign(url)
  else window.location.reload()
}

/**
 * Reloads the page unless we already did so moments ago. Returns whether it reloaded, so
 * callers can show an error instead of looping.
 */
export function reloadOnce(
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = safeSessionStorage(),
  reload: () => void = reloadPage,
  now: number = Date.now(),
): boolean {
  const last = Number(storage?.getItem(RELOADED_AT_KEY) ?? 0)
  if (now - last < RETRY_WINDOW_MS) return false
  try {
    storage?.setItem(RELOADED_AT_KEY, String(now))
  } catch {
    // Storage full or blocked: still worth one reload.
  }
  reloading = true
  reload()
  return true
}

/**
 * Runs a lazy route's import. If the chunk is gone after a deploy, reloads instead and
 * never settles, so the router keeps its loading state until the new build takes over.
 * Any failure once a reload has started is ignored the same way: the page is going.
 * Any other failure, or a stale chunk we already reloaded for, goes to the error page.
 */
export async function loadChunk<T>(
  load: () => Promise<T>,
  reload = () => reloadOnce(),
): Promise<T> {
  try {
    return await load()
  } catch (error) {
    if (isReloading() || (isChunkLoadError(error) && reload())) return new Promise<never>(() => {})
    throw error
  }
}

/**
 * Vite fires this when a lazy chunk or its CSS and JS dependencies fail to load. We reload,
 * but don't call `preventDefault()`: that makes the `import()` resolve to `undefined`, and
 * reading the page from it throws a TypeError that `loadChunk` can't recognise.
 */
export function listenForStaleChunks() {
  window.addEventListener('vite:preloadError', () => {
    reloadOnce()
  })
}

function safeSessionStorage(): Storage | undefined {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}
