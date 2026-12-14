import type { VoterStatsDoc } from './documents.ts'

/** The review screen's key in `VoterStatsDoc.screenMs`. Never a category id (ids are random). */
export const REVIEW_SCREEN = 'review'

/** A voter's stats with times as milliseconds since the epoch. */
export type VoterStatsRecord = VoterStatsDoc<number>

/** How many voters had one value (a device kind, a browser, …). */
export interface Tally {
  label: string
  count: number
}

/** One screen of the ballot, in order, and how voters got on there. */
export interface FunnelStep {
  /** A category id, `REVIEW_SCREEN`, or `sent`. */
  id: string
  label: string
  /** Voters who got to this screen. */
  reached: number
  /** Voters who got no further and never sent their ballot. Always 0 for `sent`. */
  stopped: number
  /** Median time on this screen, among voters whose time on it was saved; null for `sent`. */
  medianMs: number | null
}

export interface VoterStatsSummary {
  /** Voters who saw the ballot. */
  started: number
  /** Voters who sent it. */
  sent: number
  /** Voters who chose the results instead of voting. */
  choseResults: number
  /** Median time on screen from first opening the ballot to sending it. */
  medianActiveMs: number | null
  /** Median clock time from first opening the ballot to sending it, breaks included. */
  medianElapsedMs: number | null
  /** Median time from opening the link to the first ballot screen. */
  medianLoadMs: number | null
  /** Median time sending took. */
  medianSendMs: number | null
  funnel: FunnelStep[]
  devices: { kind: Tally[]; os: Tally[]; browser: Tally[] }
  /** Voters who used the app from their home screen. */
  installed: number
  /** Voters who opened the ballot more than once (a reload, or coming back later). */
  cameBack: number
  /** Voters who went back to a category from the review. */
  editedFromReview: number
  /** Voters whose send failed at least once. */
  sendFailed: number
  /** Voters who skipped a bonus category. */
  skippedBonus: number
  /** Voters who chose their own cookie in Best overall. */
  choseOwn: number
  /** Voters who changed a category from the waiting room. */
  changedAfterSending: number
}

/** The middle value (the mean of the middle two for an even count); null for none. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/** Counts each value, most common first (ties alphabetically). */
export function tally(values: readonly string[]): Tally[] {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
}

const sum = (values: Iterable<number>) => {
  let total = 0
  for (const value of values) total += value
  return total
}

/**
 * Sums up every voter's stats for the Voting stats page: how many started and sent, how
 * long it took, the screen each voter stopped on, and their devices. `categories` are the
 * event's, in ballot order; screens of categories that are gone aren't listed.
 */
export function summarizeVoterStats(
  records: readonly VoterStatsRecord[],
  categories: readonly { id: string; name: string }[],
): VoterStatsSummary {
  const isSent = (r: VoterStatsRecord) => r.sentAt !== undefined
  const started = records.filter((r) => isSent(r) || Object.keys(r.screenMs).length > 0)
  const sent = started.filter(isSent)
  const count = (test: (r: VoterStatsRecord) => boolean) => started.filter(test).length

  const screens = [
    ...categories.map((c) => ({ id: c.id, label: c.name })),
    { id: REVIEW_SCREEN, label: 'Review' },
  ]
  // The furthest screen each unsent voter reached, by its place in `screens`.
  const stoppedAt = new Map<number, number>()
  for (const record of started) {
    if (isSent(record)) continue
    const furthest = screens.findLastIndex((s) => s.id in record.screenMs)
    if (furthest !== -1) stoppedAt.set(furthest, (stoppedAt.get(furthest) ?? 0) + 1)
  }
  const funnel: FunnelStep[] = screens.map((screen, index) => {
    const times = started.flatMap((r) => {
      const ms = r.screenMs[screen.id]
      return ms === undefined ? [] : [ms]
    })
    return {
      ...screen,
      reached: times.length,
      stopped: stoppedAt.get(index) ?? 0,
      // A screen is listed as soon as it shows; its time comes when the voter leaves it.
      // 0 means that never arrived (the tab was closed), so it's left out.
      medianMs: median(times.filter((ms) => ms > 0)),
    }
  })
  funnel.push({ id: 'sent', label: 'Sent', reached: sent.length, stopped: 0, medianMs: null })

  return {
    started: started.length,
    sent: sent.length,
    choseResults: records.filter((r) => r.choseResults === true).length,
    medianActiveMs: median(sent.map((r) => sum(Object.values(r.screenMs)))),
    medianElapsedMs: median(sent.map((r) => r.sentAt! - r.startedAt)),
    medianLoadMs: median(started.flatMap((r) => (r.loadMs === undefined ? [] : [r.loadMs]))),
    medianSendMs: median(sent.flatMap((r) => (r.sendMs === undefined ? [] : [r.sendMs]))),
    funnel,
    devices: {
      kind: tally(started.map((r) => r.device.kind)),
      os: tally(started.map((r) => r.device.os)),
      browser: tally(started.map((r) => r.device.browser)),
    },
    installed: count((r) => r.device.installed),
    cameBack: count((r) => r.visits > 1),
    editedFromReview: count((r) => r.reviewEdits > 0),
    sendFailed: count((r) => r.sendFailures > 0),
    skippedBonus: count((r) => (r.bonusSkipped ?? 0) > 0),
    choseOwn: count((r) => r.choseOwn === true),
    changedAfterSending: count((r) => r.changesAfterSending > 0),
  }
}
