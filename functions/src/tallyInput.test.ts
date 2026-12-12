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
})
