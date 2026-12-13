import { describe, expect, it } from 'vitest'
import { bakersWithCookies, type WhoMadeWhatCategory } from './bakersWithCookies.ts'

const photo = { url: 'u', width: 10, height: 10 }
const cookie = (id: string) => ({ id, box: { x: 0, y: 0, width: 0.1, height: 0.1 }, photo })

const categories: WhoMadeWhatCategory[] = [
  { id: 'stars', name: 'Stars', cookies: [cookie('s1'), cookie('s2')] },
  { id: 'trees', name: 'Trees', cookies: [cookie('t1'), cookie('t2')] },
  { id: 'best', name: 'Best overall', cookies: [cookie('s1'), cookie('t1')], bonus: true },
]

describe('bakersWithCookies', () => {
  it('lists bakers by name with their cookies, skipping bonus repeats and unknown bakers', () => {
    const bakers = bakersWithCookies(categories, {
      bakers: { zoe: 'Zoe', ann: 'Ann', hal: 'Hal' },
      cookieBakers: { s1: 'zoe', s2: 'ann', t1: 'zoe', t2: 'gone' },
    })
    expect(
      bakers.map((b) => [b.name, b.cookies.map((c) => `${c.category}:${c.cookie.id}`)]),
    ).toEqual([
      ['Ann', ['Stars:s2']],
      ['Zoe', ['Stars:s1', 'Trees:t1']],
    ])
  })
})
