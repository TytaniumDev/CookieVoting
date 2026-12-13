import { describe, expect, it } from 'vitest'
import type { SetupDoc } from './documents.ts'
import type { EventPlate } from './plates.ts'
import { nextTag, removeBakerFromSetup, setupProgress } from './setup.ts'

const box = { x: 0, y: 0, width: 0.1, height: 0.1 }
const photo = { path: 'p', url: 'u', width: 10, height: 10 }
/** A plate whose cookies are given as id -> category id ('' for none). */
const plate = (id: string, cookies: Record<string, string>): EventPlate => ({
  id,
  order: 0,
  photo,
  cookies: Object.keys(cookies).map((cookieId) => ({ id: cookieId, box })),
  cookieCategories: Object.fromEntries(Object.entries(cookies).filter(([, c]) => c !== '')),
})

const cats = (...ids: string[]) => ids.map((id) => ({ id }))

describe('setupProgress', () => {
  it('starts at bakers for a brand-new event', () => {
    const progress = setupProgress({ status: 'setup', setup: null, categories: [], plates: [] })
    expect(progress.current).toBe('bakers')
    expect(progress.readyToVote).toBe(false)
    // Only the optional Bonus step counts as done: there's nothing in it to finish.
    expect(Object.entries(progress.done).filter(([, done]) => done)).toEqual([['bonus', true]])
  })

  it('marks each step done from the data', () => {
    const setup: SetupDoc = { bakerIds: ['ann'], cookieBakers: { a1: 'ann', b1: 'ann' } }
    const progress = setupProgress({
      status: 'setup',
      setup,
      categories: cats('a', 'b'),
      // One photo can hold cookies from several categories.
      plates: [plate('p1', { a1: 'a', b1: 'b' })],
    })
    expect(progress.done).toMatchObject({ bakers: true, categories: true, cookies: true })
    expect(progress.current).toBe('voting')
    expect(progress.readyToVote).toBe(true)
  })

  it('counts categories as done once there is one, photos or not', () => {
    const progress = setupProgress({
      status: 'setup',
      setup: { bakerIds: ['ann'] },
      categories: cats('a'),
      plates: [],
    })
    expect(progress.done.categories).toBe(true)
    expect(progress.boxed).toBe(false)
    expect(progress.current).toBe('cookies')
  })

  it('needs a cookie on every plate and in every category', () => {
    const progress = setupProgress({
      status: 'setup',
      setup: { bakerIds: ['ann'], cookieBakers: { a1: 'ann' } },
      categories: cats('a', 'b'),
      plates: [plate('p1', { a1: 'a' }), plate('p2', {})],
    })
    expect(progress.boxed).toBe(false)
    expect(progress.emptyCategoryIds).toEqual(['b'])
    expect(progress.done.cookies).toBe(false)
  })

  it('counts cookies without a category, or with a deleted one, as uncategorised', () => {
    const progress = setupProgress({
      status: 'setup',
      setup: { bakerIds: ['ann'], cookieBakers: { a1: 'ann', a2: 'ann', a3: 'ann' } },
      categories: cats('a'),
      plates: [plate('p1', { a1: 'a', a2: '', a3: 'gone' })],
    })
    expect(progress.uncategorisedCookies).toBe(2)
    expect(progress.done.cookies).toBe(false)
  })

  it('counts cookies assigned to bakers who left the roster as unassigned', () => {
    const progress = setupProgress({
      status: 'setup',
      setup: { bakerIds: ['ann'], cookieBakers: { a1: 'ann', a2: 'bob' } },
      categories: cats('a'),
      plates: [plate('p1', { a1: 'a', a2: 'a', a3: 'a' })],
    })
    expect(progress.unassignedCookies).toBe(2)
    expect(progress.boxed).toBe(true)
    expect(progress.done.cookies).toBe(false)
    expect(progress.readyToVote).toBe(false)
  })

  it('reads legacy assignments kept by category', () => {
    const progress = setupProgress({
      status: 'setup',
      setup: { bakerIds: ['ann'], assignments: { a: { a1: 'ann' } } },
      categories: cats('a'),
      plates: [plate('a', { a1: 'a' })],
    })
    expect(progress.unassignedCookies).toBe(0)
  })

  it('needs a cookie in every bonus category, which never needs one of its own', () => {
    const setup: SetupDoc = { bakerIds: ['ann'], cookieBakers: { a1: 'ann' } }
    const categories = [
      { id: 'a' },
      { id: 'best', bonus: { cookieIds: ['a1'] } },
      { id: 'festive', bonus: { cookieIds: ['deleted'] } },
      { id: 'overall', bonus: { cookieIds: [], allCookies: true } },
    ]
    const progress = setupProgress({
      status: 'setup',
      setup,
      categories,
      plates: [plate('p1', { a1: 'a' })],
    })
    expect(progress.done.cookies).toBe(true)
    expect(progress.emptyCategoryIds).toEqual([])
    expect(progress.emptyBonusIds).toEqual(['festive'])
    expect(progress.done.bonus).toBe(false)
    expect(progress.current).toBe('bonus')
    expect(progress.readyToVote).toBe(false)
  })

  it('counts a bonus category alone as no categories', () => {
    const progress = setupProgress({
      status: 'setup',
      setup: { bakerIds: ['ann'] },
      categories: [{ id: 'best', bonus: { cookieIds: [] } }],
      plates: [],
    })
    expect(progress.done.categories).toBe(false)
  })

  it('reflects voting and results from the status, whatever the setup', () => {
    const progress = setupProgress({ status: 'results', setup: null, categories: [], plates: [] })
    expect(progress.done.voting).toBe(true)
    expect(progress.done.results).toBe(true)
    expect(progress.current).toBe('bakers')
  })

  it('counts voting and results as done once voting has closed', () => {
    const progress = setupProgress({ status: 'closed', setup: null, categories: [], plates: [] })
    expect(progress.done.voting).toBe(true)
    expect(progress.done.results).toBe(true)
  })
})

describe('removeBakerFromSetup', () => {
  it('drops the baker and unassigns their cookies only', () => {
    const setup: SetupDoc = {
      bakerIds: ['ann', 'bob'],
      cookieBakers: { a1: 'ann', a2: 'bob', b1: 'ann' },
    }
    expect(removeBakerFromSetup(setup, 'ann')).toEqual({
      bakerIds: ['bob'],
      cookieBakers: { a2: 'bob' },
    })
  })

  it('unassigns legacy assignments too', () => {
    const setup: SetupDoc = {
      bakerIds: ['ann', 'bob'],
      assignments: { a: { a1: 'ann', a2: 'bob' }, b: { b1: 'ann' } },
    }
    expect(removeBakerFromSetup(setup, 'ann')).toEqual({
      bakerIds: ['bob'],
      cookieBakers: {},
      assignments: { a: { a2: 'bob' }, b: {} },
    })
  })
})

describe('nextTag', () => {
  // Bakers here; categories work the same way.
  const roster = ['ann', 'bob', 'cat']

  it('starts with the first baker on the roster', () => {
    expect(nextTag(roster, [], {})).toBe('ann')
  })

  it('moves on to the first baker without a cookie on the plate', () => {
    expect(nextTag(roster, ['c1', 'c2'], { c1: 'ann', c2: 'bob' })).toBe('cat')
  })

  it('is null once every baker has a cookie, even with untagged extras', () => {
    expect(nextTag(roster, ['c1', 'c2', 'c3', 'c4'], { c1: 'ann', c2: 'bob', c3: 'cat' })).toBe(
      null,
    )
  })

  it('comes back to a baker whose only cookie was given to someone else', () => {
    expect(nextTag(roster, ['c1', 'c2', 'c3'], { c1: 'ann', c2: 'cat', c3: 'cat' })).toBe('bob')
  })

  it('ignores assignments for cookies no longer on the plate', () => {
    expect(nextTag(roster, ['c1'], { c1: 'ann', gone: 'bob' })).toBe('bob')
  })
})
