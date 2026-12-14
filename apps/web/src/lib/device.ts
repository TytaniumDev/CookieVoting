import type { VoterDevice } from '@cookie-voting/shared'

/** What `describeDevice` reads about the browser. */
export interface DeviceClues {
  userAgent: string
  /** `navigator.maxTouchPoints`: an iPad asking for desktop sites looks like a Mac but has touch. */
  maxTouchPoints: number
  screenWidth: number
  /** Opened from the home screen (`display-mode: standalone`, or iOS's `navigator.standalone`). */
  standalone: boolean
}

function osOf({ userAgent, maxTouchPoints }: DeviceClues): string {
  if (/iPhone|iPod/.test(userAgent)) return 'iOS'
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) {
    return 'iPadOS'
  }
  if (/Android/.test(userAgent)) return 'Android'
  if (/CrOS/.test(userAgent)) return 'ChromeOS'
  if (/Windows/.test(userAgent)) return 'Windows'
  if (/Macintosh|Mac OS X/.test(userAgent)) return 'macOS'
  if (/Linux/.test(userAgent)) return 'Linux'
  return 'Other'
}

function browserOf(userAgent: string, os: string): string {
  // A link opened inside another app (Facebook, Instagram, the Google app, an Android
  // web view) runs in that app's own browser, which behaves differently from a real one.
  if (/FBAN|FBAV|FB_IAB|Instagram|Messenger|Snapchat|Line\/|GSA\/|; wv\)/.test(userAgent)) {
    return 'In-app'
  }
  if (/SamsungBrowser/.test(userAgent)) return 'Samsung Internet'
  if (/Edg(A|iOS)?\//.test(userAgent)) return 'Edge'
  if (/Firefox\/|FxiOS/.test(userAgent)) return 'Firefox'
  if (/Chrome\/|CriOS/.test(userAgent)) return 'Chrome'
  if (/Safari\//.test(userAgent) && ['iOS', 'iPadOS', 'macOS'].includes(os)) return 'Safari'
  return 'Other'
}

/**
 * Sorts a browser into the few kinds the Voting stats page counts: phone, tablet or
 * computer, its system and its browser. Only these broad kinds are kept, never the full
 * user agent, so a voter can't be picked out by it.
 */
export function describeDevice(clues: DeviceClues): VoterDevice {
  const os = osOf(clues)
  const kind =
    os === 'iOS' || (os === 'Android' && /Mobile/.test(clues.userAgent))
      ? 'phone'
      : os === 'iPadOS' || os === 'Android'
        ? 'tablet'
        : 'computer'
  return {
    kind,
    os,
    browser: browserOf(clues.userAgent, os),
    installed: clues.standalone,
    screenWidth: Math.round(clues.screenWidth),
  }
}

/** This browser's `describeDevice`. */
export function currentDevice(): VoterDevice {
  return describeDevice({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    screenWidth: window.screen?.width ?? window.innerWidth,
    standalone:
      window.matchMedia?.('(display-mode: standalone)').matches === true ||
      (navigator as { standalone?: boolean }).standalone === true,
  })
}
