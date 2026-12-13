import { describe, expect, it } from 'vitest'
import { whoMadeWhat } from './whoMadeWhat.ts'

describe('whoMadeWhat', () => {
  it('keeps each cookie whose baker is on the roster, and nothing about votes', () => {
    expect(
      whoMadeWhat({
        bakers: { ann: 'Ann', bob: 'Bob' },
        cookieBakers: { c1: 'ann', c2: 'bob', c3: 'gone' },
      }),
    ).toEqual({ bakers: { ann: 'Ann', bob: 'Bob' }, cookieBakers: { c1: 'ann', c2: 'bob' } })
  })
})
