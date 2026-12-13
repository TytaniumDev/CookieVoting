import { describe, expect, it } from 'vitest'
import type { VoteLocation } from './documents.ts'
import {
  countPresent,
  groupSpots,
  mappablePoint,
  placeName,
  PRESENCE_STALE_MS,
  tallyPlaces,
} from './warRoom.ts'

const austin: VoteLocation = {
  city: 'Austin',
  region: 'Texas',
  regionCode: 'TX',
  country: 'United States',
  countryCode: 'US',
  latitude: 30.27,
  longitude: -97.74,
  accuracyRadiusKm: 20,
}
const toronto: VoteLocation = {
  city: 'Toronto',
  region: 'Ontario',
  country: 'Canada',
  countryCode: 'CA',
  latitude: 43.65,
  longitude: -79.38,
}
const usOnly: VoteLocation = {
  country: 'United States',
  countryCode: 'US',
  latitude: 37.751,
  longitude: -97.822,
}

describe('countPresent', () => {
  it('counts pages seen recently and drops stale ones', () => {
    const now = 1_000_000
    expect(
      countPresent([now - 1000, now - PRESENCE_STALE_MS + 1, now - PRESENCE_STALE_MS], now),
    ).toBe(2)
    expect(countPresent([], now)).toBe(0)
  })
})

describe('mappablePoint', () => {
  it('maps city-level guesses', () => {
    expect(mappablePoint(austin)).toEqual({ latitude: 30.27, longitude: -97.74 })
  })
  it("doesn't map a country's middle or a missing location", () => {
    expect(mappablePoint(usOnly)).toBeNull()
    expect(mappablePoint(null)).toBeNull()
    expect(mappablePoint({ city: 'Nowhere' })).toBeNull()
  })
})

describe('placeName', () => {
  it('names US cities by state code and others by country', () => {
    expect(placeName(austin)).toBe('Austin, TX')
    expect(placeName(toronto)).toBe('Toronto, Canada')
  })
  it('falls back to the state, the country, then unknown', () => {
    expect(placeName({ countryCode: 'US', region: 'Ohio' })).toBe('Somewhere in Ohio')
    expect(placeName(usOnly)).toBe('Somewhere in United States')
    expect(placeName(null)).toBe('Somewhere unknown')
    expect(placeName({})).toBe('Somewhere unknown')
  })
})

describe('groupSpots', () => {
  it('groups pins in the same city and remembers the newest', () => {
    const spots = groupSpots([austin, toronto, null, usOnly, { ...austin, latitude: 30.26 }])
    expect(spots).toEqual([
      expect.objectContaining({ name: 'Austin, TX', inUs: true, count: 2, newest: 4 }),
      expect.objectContaining({ name: 'Toronto, Canada', inUs: false, count: 1, newest: 1 }),
    ])
  })
})

describe('tallyPlaces', () => {
  it('counts US states and other countries, most first', () => {
    expect(tallyPlaces([toronto, austin, austin, null, usOnly])).toEqual([
      { name: 'Texas', count: 2 },
      { name: 'Unknown', count: 2 },
      { name: 'Canada', count: 1 },
    ])
  })
})
