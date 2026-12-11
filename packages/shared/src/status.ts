import type { EventStatus } from './types.ts'

/** Whether voters can send a ballot (the Firestore rules say the same). */
export function isVotingOpen(status: EventStatus): boolean {
  return status === 'voting' || status === 'results'
}

/** Whether everyone with the link can see the results (the Firestore rules say the same). */
export function areResultsOpen(status: EventStatus): boolean {
  return status === 'results' || status === 'closed'
}

/**
 * Whether admins may move an event from one status to another. Any order is fine
 * (owner decision Q2), except that closed voting keeps the results open: from `closed`
 * the only way out is reopening voting, which keeps results showing (owner, 2026-12-11).
 * The Firestore rules say the same.
 */
export function canChangeStatus(from: EventStatus, to: EventStatus): boolean {
  if (from === to) return false
  return from !== 'closed' || to === 'results'
}
