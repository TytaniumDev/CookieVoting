import type { CategoryDoc, PlateDoc } from '@cookie-voting/shared'
import { describe, expect, it } from 'vitest'
import { buildTallyInput } from './tallyInput.ts'

const box = { x: 0, y: 0, width: 0.1, height: 0.1 }
const photo = { path: 'p', url: 'u', width: 10, height: 10 }
const category = (name: string, order: number): CategoryDoc => ({ name, order })
const plate = (order: number, cookies: Record<string, string>): PlateDoc => ({
  order,
  photo,
  cookies: Object.keys(cookies).map((id) => ({ id, box })),
  cookieCategories: cookies,
})

describe('buildTallyInput', () => {
  it('orders categories by `order` and gathers their cookies from every photo', () => {
    const input = buildTallyInput({
      categories: [
        { id: 'b', data: category('Bars', 2) },
        { id: 'a', data: category('Chocolate', 1) },
      ],
      plates: [
        { id: 'p2', data: plate(1, { a1: 'a' }) },
        { id: 'p1', data: plate(0, { a2: 'a', b1: 'b', x: 'gone' }) },
      ],
      setup: undefined,
      bakerNames: new Map(),
      ballots: [],
    })
    expect(input.categories).toEqual([
      { id: 'a', name: 'Chocolate', cookieIds: ['a2', 'a1'] },
      { id: 'b', name: 'Bars', cookieIds: ['b1'] },
    ])
    expect(input.cookieBakers).toEqual({})
  })

  it('puts bonus categories last, Best overall-style ones after, with their cookies and whether they count', () => {
    const input = buildTallyInput({
      categories: [
        { id: 'best', data: { ...category('Best overall', 0), bonus: { cookieIds: ['a1'] } } },
        {
          id: 'festive',
          data: { ...category('Most festive', 1), bonus: { cookieIds: ['a1'], inTotal: true } },
        },
        { id: 'a', data: category('Chocolate', 5) },
        {
          id: 'overall',
          data: { ...category('Overall', 0), bonus: { cookieIds: [], fromFirstPlaces: true } },
        },
      ],
      plates: [{ id: 'p1', data: plate(0, { a1: 'a' }) }],
      setup: undefined,
      bakerNames: new Map(),
      ballots: [],
    })
    expect(input.categories).toEqual([
      { id: 'a', name: 'Chocolate', cookieIds: ['a1'] },
      { id: 'best', name: 'Best overall', cookieIds: ['a1'], bonus: true, inTotal: false },
      { id: 'festive', name: 'Most festive', cookieIds: ['a1'], bonus: true, inTotal: true },
      {
        id: 'overall',
        name: 'Overall',
        cookieIds: ['a1'],
        bonus: true,
        inTotal: false,
        fromFirstPlaces: true,
      },
    ])
  })

  it('reads an event that still keeps photos on its categories', () => {
    const input = buildTallyInput({
      categories: [
        { id: 'a', data: { ...category('Chocolate', 0), photo, cookies: [{ id: 'a1', box }] } },
      ],
      plates: [],
      setup: { bakerIds: ['ann'], assignments: { a: { a1: 'ann' } } },
      bakerNames: new Map([['ann', 'Ann']]),
      ballots: [],
    })
    expect(input.categories).toEqual([{ id: 'a', name: 'Chocolate', cookieIds: ['a1'] }])
    expect(input.cookieBakers).toEqual({ a1: 'ann' })
  })

  it('keeps only roster bakers that still exist', () => {
    const input = buildTallyInput({
      categories: [],
      plates: [],
      setup: { bakerIds: ['ann', 'gone'], cookieBakers: { a1: 'ann' } },
      bakerNames: new Map([
        ['ann', 'Ann'],
        ['bob', 'Bob'],
      ]),
      ballots: [{ a: ['a1'] }],
    })
    expect(input.bakers).toEqual({ ann: 'Ann' })
    expect(input.cookieBakers).toEqual({ a1: 'ann' })
    expect(input.ballots).toHaveLength(1)
  })

  it('adds votes imported from a Google Form as ballots after the real ones', () => {
    const input = buildTallyInput({
      categories: [{ id: 'a', data: category('Stars', 0) }],
      plates: [
        {
          id: 'p1',
          data: { ...plate(0, { a1: 'a', a2: 'a' }), cookieLabels: { a1: 'A', a2: 'B' } },
        },
      ],
      setup: undefined,
      bakerNames: new Map(),
      ballots: [{ a: ['a1'] }],
      importedResponses: [{ p1: 'B' }, { p1: 'C' }],
    })
    expect(input.ballots).toEqual([{ a: ['a1'] }, { a: ['a2'] }, {}])
  })
})
