import { describe, expect, it, vi } from 'vitest'
import { clientIp, GeoLookup } from './votePins.ts'

const fixture = new URL('../test/fixtures/GeoLite2-City-Test.mmdb', import.meta.url).pathname

describe('clientIp', () => {
  it('takes the first forwarded address', () => {
    expect(clientIp('216.160.83.56, 34.1.2.3', '10.0.0.1')).toBe('216.160.83.56')
    expect(clientIp(['81.2.69.142', '1.2.3.4'], undefined)).toBe('81.2.69.142')
  })
  it('falls back to the socket, then to nothing', () => {
    expect(clientIp(undefined, '10.0.0.1')).toBe('10.0.0.1')
    expect(clientIp('', undefined)).toBeNull()
  })
})

describe('GeoLookup', () => {
  const lookup = new GeoLookup(fixture)

  it('keeps everything the database knows about a US address', () => {
    expect(lookup.locate('216.160.83.56')).toEqual({
      latitude: 47.2513,
      longitude: -122.3149,
      accuracyRadiusKm: 22,
      city: 'Milton',
      region: 'Washington',
      regionCode: 'WA',
      postalCode: '98354',
      country: 'United States',
      countryCode: 'US',
      metroCode: 819,
      timeZone: 'America/Los_Angeles',
    })
  })

  it('leaves out what it does not know', () => {
    const bhutan = lookup.locate('67.43.156.0')
    expect(bhutan).toMatchObject({ country: 'Bhutan', countryCode: 'BT' })
    expect(bhutan).not.toHaveProperty('city')
  })

  it('returns null for unknown, private or malformed addresses', () => {
    expect(lookup.locate('127.0.0.1')).toBeNull()
    expect(lookup.locate('not an address')).toBeNull()
    expect(lookup.locate(null)).toBeNull()
  })

  it('returns null without a database, reporting the problem once', () => {
    const onLoadError = vi.fn<(error: unknown) => void>()
    const missing = new GeoLookup('/nowhere/GeoLite2-City.mmdb', onLoadError)
    expect(missing.locate('216.160.83.56')).toBeNull()
    expect(missing.locate('216.160.83.56')).toBeNull()
    expect(onLoadError).toHaveBeenCalledTimes(1)
  })
})
