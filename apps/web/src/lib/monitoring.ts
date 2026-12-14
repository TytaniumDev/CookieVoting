import {
  captureException,
  captureMessage,
  consoleLoggingIntegration,
  getActiveSpan,
  getRootSpan,
  init,
  SEMANTIC_ATTRIBUTE_SENTRY_OP,
  spanToJSON,
  startInactiveSpan,
  updateSpanName,
} from '@sentry/react'
import { reactRouterBrowserTracingIntegration } from '@sentry/react/react-router'

const dsn = import.meta.env.VITE_SENTRY_DSN

/**
 * Harmless and not worth an alert: React Router's page crossfades (view transitions) reject
 * when a quick second tap skips or replaces one, but the page still changes
 * (COOKIE-VOTING-9, -A, -D).
 */
export const IGNORED_ERRORS = [/Transition was skipped/, /view transition aborted/i]

/**
 * Starts Sentry error reporting. Only deploy builds get a DSN, so
 * local dev, tests and emulator builds report nothing. Every Sentry call is a no-op until
 * this runs.
 */
export function initMonitoring() {
  if (!dsn) return
  init({
    dsn,
    environment: import.meta.env.VITE_SENTRY_ENVIRONMENT ?? 'production',
    release: import.meta.env.VITE_SENTRY_RELEASE,
    integrations: [
      reactRouterBrowserTracingIntegration(),
      // Firebase logs connection trouble ("Could not reach Cloud Firestore backend", …) as
      // console warnings; as Sentry logs they sit beside the slow page's trace.
      consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
    // Every page load and wait: traffic is a few hundred voters on event days, far inside
    // the free plan's span quota, and a 10% sample was too thin to show a slow minority.
    tracesSampleRate: 1,
    ignoreErrors: IGNORED_ERRORS,
    // Voters are anonymous; don't attach user details or cookies.
    dataCollection: { userInfo: false, cookies: false },
  })
}

/**
 * What went wrong for the user, as the `ux` tag, so one Sentry alert covers every kind:
 * - `failed`: an action failed and the page said so (a save, a vote, a sign-in);
 * - `load-failed`: a page couldn't load its data and showed "Something went wrong";
 * - `slow`: a load or save is taking far too long (still waiting after 10 s).
 */
export type UxProblem = 'failed' | 'load-failed' | 'slow'

/** Reports an error the UI already showed to the user (a failed save, upload, …). */
export function reportError(error: unknown, action: string) {
  captureException(error, { tags: { action, ux: 'failed' satisfies UxProblem } })
}

/**
 * Reports a realtime listener that failed, so its page shows an error instead of data.
 * `listener` names what was being read (`event`, `ballot`, …), never ids or emails.
 */
export function reportLoadFailed(error: unknown, listener: string) {
  const code = (error as { code?: unknown } | null)?.code
  captureException(error, {
    tags: { listener, ux: 'load-failed' satisfies UxProblem },
    // One issue per listener and Firestore error code, not one for all of them.
    fingerprint: ['load-failed', listener, typeof code === 'string' ? code : 'unknown'],
  })
}

export { reactErrorHandler, wrapCreateBrowserRouter } from '@sentry/react'

/**
 * Notes that something is taking far too long (a ballot still sending, a page still
 * loading), so Sentry shows how often phones get stuck and the breadcrumbs before it.
 */
export function reportSlow(action: string) {
  captureMessage(`Still waiting: ${action}`, {
    level: 'warning',
    tags: { action, ux: 'slow' satisfies UxProblem },
    // One issue per wait ("Loading the event", "submit-ballot", …), titled by it.
    fingerprint: ['still-waiting', action],
  })
}

/**
 * Times something the user waits on (a page's spinner, a vote sending) as a `ui.wait`
 * span named `action`, so Sentry has how long every wait took, not only the ones that
 * passed 10 s. Call the returned function when the wait ends.
 *
 * Each wait is its own transaction rather than a child of the page load: Sentry ends a
 * page load early (when the page goes to the background, or after 15 s) and cuts its
 * open children off at that moment, which once recorded a 14 s wait as 164 ms.
 */
export function startWait(action: string): () => void {
  const span = startInactiveSpan({ name: action, op: 'ui.wait', forceTransaction: true })
  return () => span.end()
}

/**
 * Names the page load after `route` if this page took over while it was still running.
 * A voter who has voted opens the event link and is sent on to the results, so their page
 * load is traced as the voting page (`/event/:eventId`). The results page holds its photos
 * back for the timed reveal, so its LCP is the reveal, not a slow load; naming the load
 * lets Sentry's slow-page monitor leave results pages out (owner decision, 2026-12-14).
 */
export function namePageLoad(route: string) {
  const active = getActiveSpan()
  if (!active) return
  const root = getRootSpan(active)
  if (spanToJSON(root).attributes[SEMANTIC_ATTRIBUTE_SENTRY_OP] !== 'pageload') return
  updateSpanName(root, route)
}
