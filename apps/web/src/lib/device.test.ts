import { describe, expect, it } from 'vitest'
import { describeDevice, type DeviceClues } from './device.ts'

const agents = {
  iPhoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  iPhoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/159.0.8154.0 Mobile/15E148 Safari/604.1',
  iPhoneFacebook:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/480.0.0.0]',
  // iPadOS asks for desktop sites, so it looks like Safari on a Mac.
  iPadOrMacSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36',
  androidTablet:
    'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
  androidWebView:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/159.0.0.0 Mobile Safari/537.36',
  samsungInternet:
    'Mozilla/5.0 (Linux; Android 14; SM-S921U) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  desktopEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0',
  desktopFirefox:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:150.0) Gecko/20100101 Firefox/150.0',
  chromebook:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36',
}

function describe_(userAgent: string, clues: Partial<DeviceClues> = {}) {
  return describeDevice({
    userAgent,
    maxTouchPoints: 0,
    screenWidth: 390,
    standalone: false,
    ...clues,
  })
}

describe('describeDevice', () => {
  it.each([
    ['iPhoneSafari', 'phone', 'iOS', 'Safari'],
    ['iPhoneChrome', 'phone', 'iOS', 'Chrome'],
    ['iPhoneFacebook', 'phone', 'iOS', 'In-app'],
    ['iPadOrMacSafari', 'computer', 'macOS', 'Safari'],
    ['androidChrome', 'phone', 'Android', 'Chrome'],
    ['androidTablet', 'tablet', 'Android', 'Chrome'],
    ['androidWebView', 'phone', 'Android', 'In-app'],
    ['samsungInternet', 'phone', 'Android', 'Samsung Internet'],
    ['desktopEdge', 'computer', 'Windows', 'Edge'],
    ['desktopFirefox', 'computer', 'Windows', 'Firefox'],
    ['chromebook', 'computer', 'ChromeOS', 'Chrome'],
  ] as const)('sorts %s as a %s on %s in %s', (agent, kind, os, browser) => {
    expect(describe_(agents[agent])).toMatchObject({ kind, os, browser })
  })

  it('tells an iPad asking for desktop sites from a Mac by its touch screen', () => {
    expect(describe_(agents.iPadOrMacSafari, { maxTouchPoints: 5 })).toMatchObject({
      kind: 'tablet',
      os: 'iPadOS',
      browser: 'Safari',
    })
  })

  it('notes the home-screen app and the screen width', () => {
    expect(describe_(agents.iPhoneSafari, { standalone: true, screenWidth: 393.4 })).toMatchObject({
      installed: true,
      screenWidth: 393,
    })
  })
})
