import {
  captureException,
  captureMessage,
  getActiveSpan,
  startInactiveSpan,
  updateSpanName,
} from '@sentry/react'
import { describe, expect, it, vi } from 'vitest'
import {
  IGNORED_ERRORS,
  namePageLoad,
  reportError,
  reportLoadFailed,
  reportSlow,
  startWait,
} from './monitoring.ts'

const { end } = vi.hoisted(() => ({ end: vi.fn<() => void>() }))
vi.mock('@sentry/react', () => ({
  captureException: vi.fn<() => string>(),
  captureMessage: vi.fn<() => string>(),
  consoleLoggingIntegration: vi.fn<() => object>(),
  getActiveSpan: vi.fn<() => object | undefined>(),
  getRootSpan: vi.fn<(span: object) => object>((span) => span),
  init: vi.fn<() => void>(),
  SEMANTIC_ATTRIBUTE_SENTRY_OP: 'sentry.op',
  spanToJSON: vi.fn<(span: object) => object>((span) => span),
  startInactiveSpan: vi.fn<() => { end: () => void }>(() => ({ end })),
  updateSpanName: vi.fn<() => void>(),
}))
vi.mock('@sentry/react/react-router', () => ({
  reactRouterBrowserTracingIntegration: vi.fn<() => object>(),
}))

describe('monitoring', () => {
  it('tags a failed action so the UX alert sees it', () => {
    const error = new Error('offline')
    reportError(error, 'submit-ballot')
    expect(captureException).toHaveBeenCalledWith(error, {
      tags: { action: 'submit-ballot', ux: 'failed' },
    })
  })

  it('groups failed loads by listener and Firestore code', () => {
    const error = Object.assign(new Error('Missing or insufficient permissions.'), {
      code: 'permission-denied',
    })
    reportLoadFailed(error, 'event')
    expect(captureException).toHaveBeenCalledWith(error, {
      tags: { listener: 'event', ux: 'load-failed' },
      fingerprint: ['load-failed', 'event', 'permission-denied'],
    })
  })

  it('gives each slow wait its own issue', () => {
    reportSlow('Loading the event')
    expect(captureMessage).toHaveBeenCalledWith('Still waiting: Loading the event', {
      level: 'warning',
      tags: { action: 'Loading the event', ux: 'slow' },
      fingerprint: ['still-waiting', 'Loading the event'],
    })
  })

  it('times a wait as a ui.wait span', () => {
    const stop = startWait('submit-ballot')
    expect(startInactiveSpan).toHaveBeenCalledWith({
      name: 'submit-ballot',
      op: 'ui.wait',
      forceTransaction: true,
    })
    expect(end).not.toHaveBeenCalled()
    stop()
    expect(end).toHaveBeenCalledOnce()
  })

  it('renames a page load that is still running', () => {
    const pageload = { attributes: { 'sentry.op': 'pageload' } }
    vi.mocked(getActiveSpan).mockReturnValue(pageload as never)
    namePageLoad('/event/:eventId/results')
    expect(updateSpanName).toHaveBeenCalledExactlyOnceWith(pageload, '/event/:eventId/results')
  })

  it('leaves a navigation, or no span, alone', () => {
    vi.mocked(updateSpanName).mockClear()
    vi.mocked(getActiveSpan).mockReturnValue({
      attributes: { 'sentry.op': 'navigation' },
    } as never)
    namePageLoad('/event/:eventId/results')
    vi.mocked(getActiveSpan).mockReturnValue(undefined)
    namePageLoad('/event/:eventId/results')
    expect(updateSpanName).not.toHaveBeenCalled()
  })

  it.each([
    'AbortError: Transition was skipped. skipTransition() called',
    'AbortError: Transition was skipped. New ViewTransition started',
    'AbortError: Old view transition aborted by new view transition.',
  ])('ignores the harmless view transition error "%s"', (message) => {
    expect(IGNORED_ERRORS.some((pattern) => pattern.test(message))).toBe(true)
  })

  it("doesn't ignore other aborts", () => {
    expect(
      IGNORED_ERRORS.some((pattern) => pattern.test('AbortError: The user aborted a request.')),
    ).toBe(false)
  })
})
