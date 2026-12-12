import { describe, expect, it } from 'vitest'
import { plateTagging, type PlateTaggingInput } from './plateTagging.ts'

const base: PlateTaggingInput = {
  rosterIds: ['ann', 'bob', 'cat'],
  categoryIds: ['trees', 'stars'],
  cookieIds: [],
  bakers: {},
  categories: {},
  photoBaker: null,
  photoCategory: null,
  pickedBaker: null,
  pickedCategory: null,
}

describe('plateTagging', () => {
  it("on one category's plate, asks only for bakers and moves to the next one", () => {
    const tagging = plateTagging({
      ...base,
      photoCategory: 'trees',
      cookieIds: ['c1'],
      bakers: { c1: 'ann' },
      categories: { c1: 'trees' },
    })
    expect(tagging).toEqual({
      asksBaker: true,
      asksCategory: false,
      baker: 'bob',
      category: 'trees',
    })
  })

  it("on one baker's plate, asks only for categories and moves to the next one", () => {
    const tagging = plateTagging({
      ...base,
      photoBaker: 'ann',
      cookieIds: ['c1'],
      bakers: { c1: 'ann' },
      categories: { c1: 'trees' },
    })
    expect(tagging).toEqual({
      asksBaker: false,
      asksCategory: true,
      baker: 'ann',
      category: 'stars',
    })
  })

  it("on one baker's plate, suggests nothing once every category has a cookie", () => {
    const tagging = plateTagging({
      ...base,
      photoBaker: 'ann',
      cookieIds: ['c1', 'c2'],
      categories: { c1: 'trees', c2: 'stars' },
    })
    expect(tagging.category).toBeNull()
  })

  it('on a mixed photo, keeps a picked category and finds who has no cookie in it', () => {
    const tagging = plateTagging({
      ...base,
      cookieIds: ['c1', 'c2'],
      bakers: { c1: 'ann', c2: 'bob' },
      categories: { c1: 'trees', c2: 'stars' },
      pickedCategory: 'trees',
    })
    expect(tagging).toEqual({
      asksBaker: true,
      asksCategory: true,
      baker: 'bob',
      category: 'trees',
    })
  })

  it('lets a tapped baker chip win, unless they left the roster', () => {
    expect(plateTagging({ ...base, photoCategory: 'trees', pickedBaker: 'cat' }).baker).toBe('cat')
    expect(plateTagging({ ...base, photoCategory: 'trees', pickedBaker: 'gone' }).baker).toBe('ann')
  })

  it('suggests nothing with an empty roster or no categories', () => {
    const tagging = plateTagging({ ...base, rosterIds: [], categoryIds: [] })
    expect(tagging.baker).toBeNull()
    expect(tagging.category).toBeNull()
  })
})
