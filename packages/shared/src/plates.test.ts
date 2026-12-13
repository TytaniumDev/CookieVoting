import { describe, expect, it } from 'vitest'
import type { CategoryDoc, PlateDoc } from './documents.ts'
import {
  cookieBakers,
  cookiesByCategory,
  eventPlates,
  isLegacyEvent,
  legacyMigration,
} from './plates.ts'

const box = { x: 0, y: 0, width: 0.1, height: 0.1 }
const photo = (path: string) => ({ path, url: `u/${path}`, width: 10, height: 10 })
const plate = (
  id: string,
  order: number,
  cookies: Record<string, string>,
): PlateDoc & { id: string } => ({
  id,
  order,
  photo: photo(id),
  cookies: Object.keys(cookies).map((cookieId) => ({ id: cookieId, box })),
  cookieCategories: cookies,
})
const category = (id: string, order: number, extra: Partial<CategoryDoc> = {}) => ({
  id,
  name: id,
  order,
  ...extra,
})

describe('eventPlates', () => {
  it('orders plates by upload order', () => {
    const plates = eventPlates([plate('b', 1, {}), plate('a', 0, {})], [])
    expect(plates.map((p) => p.id)).toEqual(['a', 'b'])
  })

  it('treats a legacy category photo as a plate whose cookies are in that category', () => {
    const legacy = category('trees', 0, { photo: photo('t'), cookies: [{ id: 't1', box }] })
    const plates = eventPlates([plate('p', 0, {})], [legacy, category('stars', 1)])
    expect(plates.map((p) => p.id)).toEqual(['p', 'trees'])
    expect(plates[1]).toMatchObject({
      legacyCategoryId: 'trees',
      photo: photo('t'),
      cookieCategories: { t1: 'trees' },
    })
  })

  it('skips a legacy category that never got a photo', () => {
    expect(eventPlates([], [category('trees', 0, { photo: null, cookies: [] })])).toEqual([])
  })
})

describe('cookiesByCategory', () => {
  it('collects each category’s cookies across photos, with their photo', () => {
    const plates = eventPlates(
      [plate('p1', 0, { a: 'trees', b: 'stars' }), plate('p2', 1, { c: 'trees', d: 'gone' })],
      [],
    )
    const byCategory = cookiesByCategory(plates, [
      { id: 'trees' },
      { id: 'stars' },
      { id: 'empty' },
    ])
    expect(byCategory.get('trees')?.map((c) => [c.id, c.plateId, c.photo.path])).toEqual([
      ['a', 'p1', 'p1'],
      ['c', 'p2', 'p2'],
    ])
    expect(byCategory.get('stars')?.map((c) => c.id)).toEqual(['b'])
    expect(byCategory.get('empty')).toEqual([])
    expect(byCategory.has('gone')).toBe(false)
  })

  it('gives a bonus category its picked cookies in plate order, skipping deleted ones', () => {
    const plates = eventPlates(
      [plate('p1', 0, { a: 'trees', b: 'stars' }), plate('p2', 1, { c: 'trees' })],
      [],
    )
    const byCategory = cookiesByCategory(plates, [
      { id: 'trees' },
      { id: 'best', bonus: { cookieIds: ['c', 'gone', 'a'] } },
    ])
    expect(byCategory.get('best')?.map((c) => [c.id, c.plateId])).toEqual([
      ['a', 'p1'],
      ['c', 'p2'],
    ])
    // A cookie can be in a normal category and any number of bonus ones.
    expect(byCategory.get('trees')?.map((c) => c.id)).toEqual(['a', 'c'])
  })

  it('gives an every-cookie bonus category each cookie in a normal category', () => {
    const plates = eventPlates(
      [plate('p1', 0, { a: 'trees', b: 'gone' }), plate('p2', 1, { c: 'stars' })],
      [],
    )
    const byCategory = cookiesByCategory(plates, [
      { id: 'trees' },
      { id: 'stars' },
      { id: 'best', bonus: { cookieIds: ['b'], allCookies: true } },
    ])
    // Untagged cookies and earlier picks are left out; cookies tagged later come in.
    expect(byCategory.get('best')?.map((c) => c.id)).toEqual(['a', 'c'])
  })

  it('gives a "from 1st places" category every cookie in a normal category', () => {
    const plates = eventPlates([plate('p1', 0, { a: 'trees', b: 'gone' })], [])
    const byCategory = cookiesByCategory(plates, [
      { id: 'trees' },
      { id: 'best', bonus: { cookieIds: [], fromFirstPlaces: true } },
    ])
    expect(byCategory.get('best')?.map((c) => c.id)).toEqual(['a'])
  })

  it('never puts a cookie in a bonus category by its tag', () => {
    const plates = eventPlates([plate('p1', 0, { a: 'best' })], [])
    const byCategory = cookiesByCategory(plates, [{ id: 'best', bonus: { cookieIds: [] } }])
    expect(byCategory.get('best')).toEqual([])
  })
})

describe('cookieBakers', () => {
  it('merges legacy assignments by category with cookieBakers', () => {
    expect(
      cookieBakers({
        bakerIds: [],
        assignments: { a: { a1: 'ann' }, b: { b1: 'bob' } },
        cookieBakers: { c1: 'cat', a1: 'dan' },
      }),
    ).toEqual({ a1: 'dan', b1: 'bob', c1: 'cat' })
    expect(cookieBakers(null)).toEqual({})
  })
})

describe('legacy events', () => {
  const categories = [
    category('trees', 1, { photo: photo('t'), cookies: [{ id: 't1', box }] }),
    category('stars', 0, { photo: null, cookies: [] }),
    category('new', 2),
  ]
  const setup = { bakerIds: ['ann'], assignments: { trees: { t1: 'ann' } } }

  it('spots events that keep photos or assignments the old way', () => {
    expect(isLegacyEvent(categories, setup)).toBe(true)
    expect(isLegacyEvent([category('new', 0)], { bakerIds: [], cookieBakers: {} })).toBe(false)
  })

  it('moves photos to plates after existing ones and keeps cookie ids', () => {
    const migration = legacyMigration(categories, setup, [plate('p', 4, {})])
    expect(migration.plates).toEqual([
      {
        id: 'trees',
        order: 5,
        photo: photo('t'),
        cookies: [{ id: 't1', box }],
        cookieCategories: { t1: 'trees' },
      },
    ])
    expect(migration.categoryIds).toEqual(['trees', 'stars'])
    expect(migration.cookieBakers).toEqual({ t1: 'ann' })
  })
})
