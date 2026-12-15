import { describe, expect, it } from 'vitest'
import {
  importedBallots,
  labelQuestion,
  parsePastEventImport,
  relabelCookie,
} from './formsImport.ts'
import type { EventPlate } from './plates.ts'

const box = { x: 0, y: 0, width: 0.1, height: 0.1 }
const photo = { path: 'p', url: 'u', width: 10, height: 10 }

describe('parsePastEventImport', () => {
  const valid = {
    version: 1,
    name: 'Cookie Decorating 2024',
    heldAt: '2024-12-21T20:00:00.000Z',
    categories: [{ name: 'Stars', labels: ['A', 'B'], photo: 'data:image/jpeg;base64,AAAA' }],
    responses: [['A'], [null]],
  }

  it('accepts a well-formed file', () => {
    expect(parsePastEventImport(valid)).toEqual(valid)
  })

  it.each([
    ['not an object', 'nope', /no contest/],
    ['another version', { ...valid, version: 2 }, /another version/],
    ['no photos', { ...valid, categories: [] }, /no photos/],
    [
      'a question with no choices',
      { ...valid, categories: [{ ...valid.categories[0], labels: [] }] },
      /question 1 has no name or no choices/,
    ],
    [
      'a photo that is not an image',
      { ...valid, categories: [{ ...valid.categories[0], photo: 'https://x' }] },
      /question 1 has no photo/,
    ],
    ['a response of the wrong length', { ...valid, responses: [['A', 'B']] }, /doesn’t match/],
  ])('refuses %s', (_name, file, message) => {
    expect(() => parsePastEventImport(file)).toThrow(message)
  })
})

describe('relabelCookie', () => {
  it('gives a cookie a free label', () => {
    expect(relabelCookie({ a: 'A' }, 'b', 'B')).toEqual({ a: 'A', b: 'B' })
  })

  it('swaps labels with the cookie that had it', () => {
    expect(relabelCookie({ a: 'A', b: 'B' }, 'a', 'B')).toEqual({ a: 'B', b: 'A' })
  })

  it('takes the label off the other cookie when this one had none', () => {
    expect(relabelCookie({ a: 'A' }, 'b', 'A')).toEqual({ b: 'A' })
  })
})

describe('labelQuestion', () => {
  it('asks for a number when every label is one, else a letter', () => {
    expect(labelQuestion(['1', '2', '10'])).toBe('Which number?')
    expect(labelQuestion(['A', 'B'])).toBe('Which letter?')
  })
})

describe('importedBallots', () => {
  const plate = (
    id: string,
    labels: Record<string, string>,
    categories: Record<string, string>,
  ): EventPlate => ({
    id,
    order: 0,
    photo,
    cookies: Object.keys(labels).map((cookieId) => ({ id: cookieId, box })),
    cookieCategories: categories,
    cookieLabels: labels,
  })

  it('turns each picked label into a 1st place for the cookie boxed with it', () => {
    const plates = [
      plate('p1', { s1: 'A', s2: 'B' }, { s1: 'stars', s2: 'stars' }),
      plate('p2', { c1: '1' }, { c1: 'cats' }),
    ]
    expect(importedBallots([{ p1: 'B', p2: '1' }, { p1: 'A' }], plates)).toEqual([
      { stars: ['s2'], cats: ['c1'] },
      { stars: ['s1'] },
    ])
  })

  it('keeps a ballot for every response, leaving out picks not boxed or tagged yet', () => {
    const plates = [plate('p1', { s1: 'A' }, {})]
    expect(importedBallots([{ p1: 'A' }, { p1: 'C' }], plates)).toEqual([{}, {}])
  })
})
