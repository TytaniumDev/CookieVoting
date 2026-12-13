import { describe, expect, it, vi } from 'vitest'
import { clientIp, isPrivateIp, lookupLocation, type IpWhoIsResponse } from './votePins.ts'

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

describe('isPrivateIp', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '192.168.0.4',
    '172.20.0.1',
    '::1',
    '::ffff:127.0.0.1',
    'fd00::1',
  ])('%s is private', (ip) => expect(isPrivateIp(ip)).toBe(true))
  it.each(['8.8.8.8', '172.32.0.1', '2600:1400:d:5a3::3bd4'])('%s is public', (ip) =>
    expect(isPrivateIp(ip)).toBe(false),
  )
})

/** A fetch that answers with `body` (and `status`), recording the URL asked for. */
function fakeFetch(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))
}

const sanJose: IpWhoIsResponse = {
  success: true,
  city: 'San Jose',
  region: 'California',
  region_code: 'CA',
  postal: '95025',
  country: 'United States',
  country_code: 'US',
  latitude: 37.3393939,
  longitude: -121.8949553,
  timezone: { id: 'America/Los_Angeles' },
}

describe('lookupLocation', () => {
  it('keeps everything the lookup knows, and sends only the address', async () => {
    const fetch = fakeFetch(sanJose)
    expect(await lookupLocation('8.8.8.8', { fetch })).toEqual({
      latitude: 37.3393939,
      longitude: -121.8949553,
      city: 'San Jose',
      region: 'California',
      regionCode: 'CA',
      postalCode: '95025',
      country: 'United States',
      countryCode: 'US',
      timeZone: 'America/Los_Angeles',
    })
    const url = new URL(String(fetch.mock.calls[0]?.[0]))
    expect(url.origin + url.pathname).toBe('https://ipwho.is/8.8.8.8')
  })

  it('leaves out what it does not know', async () => {
    const location = await lookupLocation('8.8.8.8', {
      fetch: fakeFetch({ success: true, country: 'Bhutan', country_code: 'BT', city: '' }),
    })
    expect(location).toEqual({ country: 'Bhutan', countryCode: 'BT' })
  })

  it('gives null when the lookup fails, saying why', async () => {
    const onError = vi.fn<(reason: string) => void>()
    expect(
      await lookupLocation('8.8.8.8', {
        fetch: fakeFetch({ success: false, message: 'Rate limit exceeded' }, 429),
        onError,
      }),
    ).toBeNull()
    expect(
      await lookupLocation('8.8.8.8', {
        fetch: fakeFetch({ success: false, message: 'Reserved range' }),
        onError,
      }),
    ).toBeNull()
    expect(
      await lookupLocation('8.8.8.8', {
        fetch: vi.fn<typeof fetch>(async () => {
          throw new Error('timeout')
        }),
        onError,
      }),
    ).toBeNull()
    expect(onError.mock.calls.map(([reason]) => reason)).toEqual([
      'HTTP 429',
      'Reserved range',
      'Error: timeout',
    ])
  })

  it("doesn't ask about private, malformed or missing addresses", async () => {
    const fetch = fakeFetch(sanJose)
    expect(await lookupLocation('127.0.0.1', { fetch })).toBeNull()
    expect(await lookupLocation('not an address', { fetch })).toBeNull()
    expect(await lookupLocation(null, { fetch })).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })
})
