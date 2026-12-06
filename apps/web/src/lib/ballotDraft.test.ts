import { afterEach, expect, it, vi } from 'vitest'
import { clearBallotDraft, loadBallotDraft, REVIEW, saveBallotDraft } from './ballotDraft.ts'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

it('keeps a draft per event and voter until it is cleared', () => {
  const draft = { medals: { stars: ['b', null, 'a'] }, at: 'stars' }
  saveBallotDraft('bake-off', 'voter-1', draft)
  expect(loadBallotDraft('bake-off', 'voter-1')).toEqual(draft)
  expect(loadBallotDraft('bake-off', 'voter-2')).toBeNull()
  expect(loadBallotDraft('other-event', 'voter-1')).toBeNull()

  saveBallotDraft('bake-off', 'voter-1', { ...draft, at: REVIEW })
  expect(loadBallotDraft('bake-off', 'voter-1')?.at).toBe(REVIEW)

  clearBallotDraft('bake-off', 'voter-1')
  expect(loadBallotDraft('bake-off', 'voter-1')).toBeNull()
})

it('ignores a draft it cannot read', () => {
  const key = 'cookie-voting:ballot-draft:bake-off:voter-1'
  for (const bad of [
    'not json',
    'null',
    '{"medals":[],"at":null}',
    '{"medals":{"stars":[1]},"at":null}',
    '{"medals":{},"at":3}',
  ]) {
    localStorage.setItem(key, bad)
    expect(loadBallotDraft('bake-off', 'voter-1')).toBeNull()
  }
})

it('carries on when storage is blocked or full', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('Quota exceeded', 'QuotaExceededError')
  })
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new DOMException('Blocked', 'SecurityError')
  })
  expect(() => saveBallotDraft('bake-off', 'voter-1', { medals: {}, at: null })).not.toThrow()
  expect(loadBallotDraft('bake-off', 'voter-1')).toBeNull()
})
