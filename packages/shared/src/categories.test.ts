import { describe, expect, it } from 'vitest'
import {
  inDisplayOrder,
  newBonusDetails,
  newBonusName,
  suggestCategoryNames,
} from './categories.ts'

const past = [
  'Gingerbread',
  'Sugar Cookies',
  'gingerbread',
  'Stars',
  'Gingerbread',
  'Sugar cookies',
  'Bars',
]

describe('suggestCategoryNames', () => {
  it('ranks names by how often they were used, ignoring case', () => {
    expect(suggestCategoryNames(past, [], '')).toEqual([
      'Gingerbread',
      'Sugar cookies',
      'Bars',
      'Stars',
    ])
  })

  it('shows the most common spelling', () => {
    expect(suggestCategoryNames(past, [], 'ginger')).toEqual(['Gingerbread'])
  })

  it("leaves out names the event already has and those that don't match", () => {
    expect(suggestCategoryNames(past, ['  gingerbread '], 's')).toEqual([
      'Sugar cookies',
      'Bars',
      'Stars',
    ])
  })

  it('caps the number of suggestions', () => {
    expect(suggestCategoryNames(past, [], '', 2)).toHaveLength(2)
  })
})

describe('inDisplayOrder', () => {
  it('puts normal categories first, then bonus ones, each by order', () => {
    const bonus = { cookieIds: [] }
    const sorted = inDisplayOrder([
      { id: 'best', order: 0, bonus },
      { id: 'b', order: 2 },
      { id: 'festive', order: 1, bonus },
      { id: 'a', order: 1, bonus: null },
    ])
    expect(sorted.map((c) => c.id)).toEqual(['a', 'b', 'best', 'festive'])
  })

  it('always puts a "from 1st places" category (Best overall) last', () => {
    const sorted = inDisplayOrder([
      { id: 'best', order: 0, bonus: { cookieIds: [], fromFirstPlaces: true } },
      { id: 'festive', order: 1, bonus: { cookieIds: [] } },
      { id: 'a', order: 0 },
    ])
    expect(sorted.map((c) => c.id)).toEqual(['a', 'festive', 'best'])
  })
})

describe('newBonusDetails', () => {
  it('makes Best overall pick from 1st places, and nothing else', () => {
    expect(newBonusDetails(' best  Overall')).toEqual({ cookieIds: [], fromFirstPlaces: true })
    expect(newBonusDetails('Most festive')).toEqual({ cookieIds: [] })
  })
})

describe('newBonusName', () => {
  it('offers the first unused idea, then numbered names', () => {
    expect(newBonusName([])).toBe('Best overall')
    expect(newBonusName(['best OVERALL'])).toBe('Most festive')
    const all = ['Best overall', 'Most festive', 'Best decorated', 'Most creative', 'Best tasting']
    expect(newBonusName(all)).toBe('Bonus 1')
    expect(newBonusName([...all, 'Bonus 1'])).toBe('Bonus 2')
  })
})
