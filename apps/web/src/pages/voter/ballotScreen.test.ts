import { describe, expect, it } from 'vitest'
import { REVIEW } from '../../lib/ballotDraft.ts'
import {
  atFromParams,
  paramsFor,
  placesIn,
  screenFor,
  withFirstPlaces,
  type BallotCategory,
} from './ballotScreen.ts'

const cookies = (...ids: string[]) => ids.map((id) => ({ id }))
const categories = [
  { id: 'stars', cookies: cookies('s1', 's2', 's3') },
  { id: 'trees', cookies: cookies('t1', 't2') },
]
const complete = { stars: ['s1', 's2', 's3'], trees: ['t2', 't1'] }

describe('atFromParams and paramsFor', () => {
  it('round-trip every place on the ballot', () => {
    for (const at of [null, 'stars', REVIEW]) {
      expect(atFromParams(new URLSearchParams(paramsFor(at)))).toBe(at)
    }
  })

  it('reads an empty category as the first category', () => {
    expect(atFromParams(new URLSearchParams('category='))).toBeNull()
  })
})

describe('screenFor', () => {
  it('opens on the first category and finds each one', () => {
    expect(screenFor(null, categories, {})).toBe(0)
    expect(screenFor('stars', categories, {})).toBe(0)
    expect(screenFor('trees', categories, {})).toBe(1)
  })

  it('shows the review once every category is complete', () => {
    expect(screenFor(REVIEW, categories, complete)).toBe(2)
  })

  it('sends the review to the first incomplete category', () => {
    expect(screenFor(REVIEW, categories, { stars: complete.stars })).toBe(1)
    // A picked cookie an admin removed since no longer counts.
    expect(screenFor(REVIEW, categories, { ...complete, stars: ['s1', 's2', 'gone'] })).toBe(0)
  })

  it('carries on past a category an admin deleted', () => {
    expect(screenFor('deleted', categories, { stars: complete.stars })).toBe(1)
    expect(screenFor('deleted', categories, complete)).toBe(2)
  })
})

describe('bonus categories', () => {
  const festive = { id: 'festive', cookies: cookies('s1', 't1'), bonus: true }
  const best: BallotCategory = {
    id: 'best',
    cookies: cookies('s1', 's2', 's3', 't1', 't2'),
    bonus: true,
    fromFirstPlaces: true,
  }

  it('have one vote', () => {
    expect(placesIn({ festive: ['t1', 's1'] }, festive)).toEqual(['t1'])
  })

  it('can be skipped on the way to the review', () => {
    expect(screenFor(REVIEW, [...categories, festive], complete)).toBe(3)
  })

  it("offer Best overall the voter's 1st places, with every cookie to choose from", () => {
    const [, , shown] = withFirstPlaces<BallotCategory>([...categories, festive, best], {
      ...complete,
      festive: ['s1'],
    })
    expect(shown).toBe(festive)
    const [, , , overall] = withFirstPlaces<BallotCategory>(
      [...categories, festive, best],
      complete,
    )
    expect(overall?.cookies).toEqual(cookies('s1', 't2'))
    expect(overall?.choices).toEqual(best.cookies)
  })

  it('keep a Best overall pick the voter chose themselves', () => {
    const medals = { ...complete, best: ['s3'] }
    const [, , , overall] = withFirstPlaces<BallotCategory>([...categories, festive, best], medals)
    // Last, so the 1st places don't move when it comes or goes.
    expect(overall?.cookies).toEqual(cookies('s1', 't2', 's3'))
    expect(placesIn(medals, overall!)).toEqual(['s3'])
  })
})
