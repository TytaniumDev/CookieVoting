/**
 * History state for the event page opened from the results' Vote now link. Once that
 * late voter has voted, going to the results steps back to the entry they came from
 * instead of adding another, so Back from the results then leaves them rather than
 * landing on the event page, which only sends them on to the results again.
 */
export const FROM_RESULTS = { fromResults: true } as const

export function cameFromResults(state: unknown): boolean {
  return (state as Partial<typeof FROM_RESULTS> | null)?.fromResults === true
}
