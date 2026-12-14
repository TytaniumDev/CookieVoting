import { describe, expect, it } from 'vitest'
import type { VoterDevice } from './documents.ts'
import {
  median,
  REVIEW_SCREEN,
  summarizeVoterStats,
  tally,
  type VoterStatsRecord,
} from './voterStats.ts'

const iphone: VoterDevice = {
  kind: 'phone',
  os: 'iOS',
  browser: 'Safari',
  installed: false,
  screenWidth: 390,
}
const laptop: VoterDevice = {
  kind: 'computer',
  os: 'macOS',
  browser: 'Chrome',
  installed: false,
  screenWidth: 1440,
}

function record(overrides: Partial<VoterStatsRecord> = {}): VoterStatsRecord {
  return {
    startedAt: 0,
    updatedAt: 0,
    device: iphone,
    visits: 1,
    screenMs: {},
    reviewEdits: 0,
    sendFailures: 0,
    changesAfterSending: 0,
    ...overrides,
  }
}

const categories = [
  { id: 'choc', name: 'Chocolate' },
  { id: 'sugar', name: 'Sugar' },
]

describe('median', () => {
  it('takes the middle value, or the mean of the middle two', () => {
    expect(median([])).toBeNull()
    expect(median([5])).toBe(5)
    expect(median([9, 1, 5])).toBe(5)
    expect(median([4, 1, 3, 2])).toBe(2.5)
  })
})

describe('tally', () => {
  it('counts values, most common first and ties alphabetically', () => {
    expect(tally(['Safari', 'Chrome', 'Safari', 'Edge'])).toEqual([
      { label: 'Safari', count: 2 },
      { label: 'Chrome', count: 1 },
      { label: 'Edge', count: 1 },
    ])
  })
})

describe('summarizeVoterStats', () => {
  it('counts voters who started and sent, and how long it took', () => {
    const summary = summarizeVoterStats(
      [
        record({
          startedAt: 1_000,
          sentAt: 301_000,
          loadMs: 2_000,
          sendMs: 400,
          screenMs: { choc: 30_000, sugar: 50_000, [REVIEW_SCREEN]: 10_000 },
        }),
        record({
          startedAt: 0,
          sentAt: 100_000,
          loadMs: 4_000,
          sendMs: 600,
          screenMs: { choc: 20_000, sugar: 20_000, [REVIEW_SCREEN]: 20_000 },
        }),
        record({ loadMs: 3_000, screenMs: { choc: 5_000 } }),
        // Chose the results without voting: not a voter who started.
        record({ choseResults: true }),
      ],
      categories,
    )
    expect(summary.started).toBe(3)
    expect(summary.sent).toBe(2)
    expect(summary.choseResults).toBe(1)
    expect(summary.medianActiveMs).toBe(75_000)
    expect(summary.medianElapsedMs).toBe(200_000)
    expect(summary.medianLoadMs).toBe(3_000)
    expect(summary.medianSendMs).toBe(500)
  })

  it('lists each screen in ballot order with who got there and who stopped there', () => {
    const { funnel } = summarizeVoterStats(
      [
        record({ sentAt: 1, screenMs: { choc: 10, sugar: 20, [REVIEW_SCREEN]: 30 } }),
        record({ screenMs: { choc: 30 } }),
        record({ screenMs: { choc: 50, sugar: 40 } }),
        // Went back to an earlier category: still stopped at the furthest one.
        record({ screenMs: { [REVIEW_SCREEN]: 5, choc: 70, sugar: 60 } }),
        // A category deleted since doesn't count.
        record({ screenMs: { gone: 1 } }),
        // Saw Sugar, but closed the tab before its time was saved.
        record({ screenMs: { choc: 40, sugar: 0 } }),
      ],
      categories,
    )
    expect(funnel).toEqual([
      { id: 'choc', label: 'Chocolate', reached: 5, stopped: 1, medianMs: 40 },
      { id: 'sugar', label: 'Sugar', reached: 4, stopped: 2, medianMs: 40 },
      { id: REVIEW_SCREEN, label: 'Review', reached: 2, stopped: 1, medianMs: 17.5 },
      { id: 'sent', label: 'Sent', reached: 1, stopped: 0, medianMs: null },
    ])
  })

  it('tallies devices and the other habits', () => {
    const summary = summarizeVoterStats(
      [
        record({ screenMs: { choc: 1 }, visits: 3, reviewEdits: 2, sendFailures: 1 }),
        record({
          device: { ...laptop, installed: true },
          sentAt: 1,
          bonusSkipped: 1,
          choseOwn: true,
          changesAfterSending: 2,
        }),
        record({ device: laptop, sentAt: 1, bonusSkipped: 0 }),
      ],
      categories,
    )
    expect(summary.devices.kind).toEqual([
      { label: 'computer', count: 2 },
      { label: 'phone', count: 1 },
    ])
    expect(summary.devices.os).toEqual([
      { label: 'macOS', count: 2 },
      { label: 'iOS', count: 1 },
    ])
    expect(summary.devices.browser).toEqual([
      { label: 'Chrome', count: 2 },
      { label: 'Safari', count: 1 },
    ])
    expect(summary).toMatchObject({
      installed: 1,
      cameBack: 1,
      editedFromReview: 1,
      sendFailed: 1,
      skippedBonus: 1,
      choseOwn: 1,
      changedAfterSending: 1,
    })
  })

  it('has nothing to show before anyone votes', () => {
    const summary = summarizeVoterStats([], categories)
    expect(summary.started).toBe(0)
    expect(summary.medianActiveMs).toBeNull()
    expect(summary.funnel.map((step) => step.reached)).toEqual([0, 0, 0, 0])
  })
})
