import type { VoteLocation } from '@cookie-voting/shared'

const states = {
  WA: 'Washington',
  TX: 'Texas',
  IL: 'Illinois',
  NY: 'New York',
  CO: 'Colorado',
  AK: 'Alaska',
  HI: 'Hawaii',
} as const

const place = (
  city: string,
  regionCode: keyof typeof states,
  latitude: number,
  longitude: number,
): VoteLocation => ({
  city,
  region: states[regionCode],
  regionCode,
  country: 'United States',
  countryCode: 'US',
  latitude,
  longitude,
  accuracyRadiusKm: 20,
})

/** Sample ballot locations for stories, oldest first. */
export const samplePins: VoteLocation[] = [
  place('Seattle', 'WA', 47.61, -122.33),
  place('Austin', 'TX', 30.27, -97.74),
  place('Austin', 'TX', 30.27, -97.74),
  place('Chicago', 'IL', 41.88, -87.63),
  place('Brooklyn', 'NY', 40.68, -73.94),
  place('Denver', 'CO', 39.74, -104.99),
  place('Austin', 'TX', 30.27, -97.74),
  place('Anchorage', 'AK', 61.22, -149.9),
  place('Honolulu', 'HI', 21.31, -157.86),
  { city: 'Toronto', country: 'Canada', countryCode: 'CA', latitude: 43.65, longitude: -79.38 },
  place('Seattle', 'WA', 47.61, -122.33),
]
