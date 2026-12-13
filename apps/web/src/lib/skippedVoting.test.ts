import { describe, expect, it } from 'vitest'
import { hasSkippedVoting, skipVoting } from './skippedVoting.ts'

describe('skippedVoting', () => {
  it('is per event and voter', () => {
    expect(hasSkippedVoting('e1', 'u1')).toBe(false)
    skipVoting('e1', 'u1')
    expect(hasSkippedVoting('e1', 'u1')).toBe(true)
    expect(hasSkippedVoting('e1', 'u2')).toBe(false)
    expect(hasSkippedVoting('e2', 'u1')).toBe(false)
  })
})
