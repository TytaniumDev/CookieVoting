/**
 * Whether the browser runs on Apple's WebKit engine: Safari on a Mac, and every browser on
 * an iPhone or iPad (Safari, Chrome, Firefox and the rest all use WebKit there). Chromium
 * browsers also say "AppleWebKit" in their user agent, so they're told apart by "Chrome/"
 * (Android and desktop) or "Android".
 */
export function isWebKit(userAgent: string): boolean {
  return /AppleWebKit\//.test(userAgent) && !/Chrome\/|Chromium\/|Android/.test(userAgent)
}
