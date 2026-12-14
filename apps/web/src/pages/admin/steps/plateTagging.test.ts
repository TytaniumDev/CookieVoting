import { describe, expect, it } from 'vitest'
import { countTags, plateTagging, type PlateTaggingInput } from './plateTagging.ts'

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
      picksFromMenu: false,
      baker: 'bob',
      category: 'trees',
    })
  })

  it("on one artist's plate, asks only for categories and moves to the next one", () => {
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
      picksFromMenu: false,
      baker: 'ann',
      category: 'stars',
    })
  })

  it("on one artist's plate, skips categories they have a cookie in on other photos", () => {
    const tagging = plateTagging({
      ...base,
      photoBaker: 'ann',
      // c1 is Ann's tree on another photo; c2 is Bob's star.
      cookieIds: ['c1', 'c2'],
      bakers: { c1: 'ann', c2: 'bob' },
      categories: { c1: 'trees', c2: 'stars' },
    })
    expect(tagging.category).toBe('stars')
  })

  it("on one category's plate, skips bakers with a cookie in it on other photos", () => {
    const tagging = plateTagging({
      ...base,
      photoCategory: 'stars',
      cookieIds: ['c1', 'c2'],
      bakers: { c1: 'ann', c2: 'bob' },
      categories: { c1: 'stars', c2: 'trees' },
    })
    expect(tagging.baker).toBe('bob')
  })

  it("on one artist's plate, suggests nothing once every category has a cookie", () => {
    const tagging = plateTagging({
      ...base,
      photoBaker: 'ann',
      cookieIds: ['c1', 'c2'],
      bakers: { c1: 'ann', c2: 'ann' },
      categories: { c1: 'trees', c2: 'stars' },
    })
    expect(tagging.category).toBeNull()
  })

  it('on a mixed photo, picks from the menu and suggests nothing', () => {
    const tagging = plateTagging({
      ...base,
      cookieIds: ['c1'],
      bakers: { c1: 'ann' },
      categories: { c1: 'trees' },
      pickedCategory: 'trees',
    })
    expect(tagging).toEqual({
      asksBaker: true,
      asksCategory: true,
      picksFromMenu: true,
      baker: null,
      category: null,
    })
  })

  it('lets a tapped baker chip win, unless they left the roster', () => {
    expect(plateTagging({ ...base, photoCategory: 'trees', pickedBaker: 'cat' }).baker).toBe('cat')
    expect(plateTagging({ ...base, photoCategory: 'trees', pickedBaker: 'gone' }).baker).toBe('ann')
  })

  it('suggests nothing with an empty roster or no categories', () => {
    const tagging = plateTagging({ ...base, photoBaker: 'ann', rosterIds: [], categoryIds: [] })
    expect(tagging.category).toBeNull()
  })
})

describe('countTags', () => {
  it('counts each tag among the cookies given', () => {
    const counts = countTags(['c1', 'c2', 'c3'], { c1: 'trees', c2: 'trees', c4: 'stars' })
    expect([...counts]).toEqual([['trees', 2]])
  })
})
