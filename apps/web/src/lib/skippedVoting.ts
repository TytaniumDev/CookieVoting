/**
 * Someone who chose "Continue to results" instead of voting. Kept on the device, per event
 * and voter, so the vote link and the results page keep them out of the ballot after they
 * were warned. Like one-ballot-per-browser, it's a promise between friends, not a security
 * rule: a new browser or cleared storage starts afresh.
 */
const keyFor = (eventId: string, uid: string) => `cookie-voting:skipped-voting:${eventId}:${uid}`

export function hasSkippedVoting(eventId: string, uid: string): boolean {
  try {
    return window.localStorage.getItem(keyFor(eventId, uid)) === '1'
  } catch {
    return false
  }
}

export function skipVoting(eventId: string, uid: string): void {
  try {
    window.localStorage.setItem(keyFor(eventId, uid), '1')
  } catch {
    // Storage blocked: the choice lasts only until the page reloads.
  }
}
