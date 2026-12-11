import { describe, expect, it } from 'vitest'
import { areResultsOpen, canChangeStatus, isVotingOpen } from './status.ts'
import type { EventStatus } from './types.ts'

const cases: [EventStatus, boolean, boolean][] = [
  ['setup', false, false],
  ['voting', true, false],
  ['results', true, true],
  ['closed', false, true],
]

describe('event status', () => {
  it.each(cases)('%s: voting open %s, results open %s', (status, voting, results) => {
    expect(isVotingOpen(status)).toBe(voting)
    expect(areResultsOpen(status)).toBe(results)
  })
})

describe('canChangeStatus', () => {
  it('allows any move, backwards included, while voting is not closed', () => {
    expect(canChangeStatus('results', 'setup')).toBe(true)
    expect(canChangeStatus('results', 'voting')).toBe(true)
    expect(canChangeStatus('voting', 'closed')).toBe(true)
    expect(canChangeStatus('setup', 'closed')).toBe(true)
  })

  it('keeps results open once voting has closed', () => {
    expect(canChangeStatus('closed', 'results')).toBe(true)
    expect(canChangeStatus('closed', 'voting')).toBe(false)
    expect(canChangeStatus('closed', 'setup')).toBe(false)
  })

  it('ignores a move to the same status', () => {
    expect(canChangeStatus('voting', 'voting')).toBe(false)
  })
})
