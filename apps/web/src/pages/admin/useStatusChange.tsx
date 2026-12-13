import { canChangeStatus, type EventStatus } from '@cookie-voting/shared'
import { useState, type ReactNode } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog/ConfirmDialog.tsx'
import { useShowError } from '../../lib/errors.ts'
import { setEventStatus } from '../../lib/mutations.ts'

interface Confirmation {
  title: string
  body: string
  confirmLabel: string
}

/** What to ask before each move; opening voting is gated by the checklist instead. */
function confirmationFor(from: EventStatus, to: EventStatus): Confirmation | null {
  if (to === 'closed') {
    return {
      title: 'Close voting for good?',
      body:
        from === 'results'
          ? 'Nobody can vote any more, and the voting link goes straight to the results. Ballots already in are kept.'
          : 'Nobody can vote any more, results open for everyone, and the voting link goes straight to them. Ballots already in are kept.',
      confirmLabel: 'Close voting',
    }
  }
  if (from === 'closed') {
    return {
      title: 'Reopen voting?',
      body: 'Late voters can vote again. Results stay open.',
      confirmLabel: 'Reopen voting',
    }
  }
  if (to === 'results') {
    return {
      title: 'Open results?',
      body: 'Everyone with the link sees the winners straight away. Voting stays open.',
      confirmLabel: 'Open results',
    }
  }
  if (to === 'setup') {
    return {
      title: 'Pause voting?',
      body: 'Nobody can vote until you open it again. Ballots already in are kept, and you can edit the event meanwhile.',
      confirmLabel: 'Pause voting',
    }
  }
  if (from === 'results') {
    return {
      title: 'Hide results?',
      body: 'Voters go back to the voting screens until you open results again.',
      confirmLabel: 'Hide results',
    }
  }
  return null
}

function failureTitle(from: EventStatus, to: EventStatus): string {
  if (from === 'closed') return "Voting didn't reopen"
  if (to === 'closed') return "Voting didn't close"
  if (to === 'setup') return "Voting didn't pause"
  if (to === 'voting') return from === 'results' ? "Results didn't hide" : "Voting didn't open"
  return "Results didn't open"
}

/**
 * Changes the event's status (owner decision Q2: any status, any order, except that
 * closed voting keeps results open; see `canChangeStatus`), asking first
 * where voters would notice. Render `dialog` once; call `change` from buttons.
 */
export function useStatusChange(eventId: string, current: EventStatus) {
  const [pending, setPending] = useState<EventStatus | null>(null)
  const [busy, setBusy] = useState(false)
  const showError = useShowError()

  async function apply(status: EventStatus) {
    setBusy(true)
    try {
      await setEventStatus(eventId, status)
    } catch (e) {
      showError(failureTitle(current, status), e)
    } finally {
      setBusy(false)
      setPending(null)
    }
  }

  function change(status: EventStatus) {
    // Closed voting keeps results open; the rules refuse anything else anyway.
    if (!canChangeStatus(current, status)) return
    if (confirmationFor(current, status)) setPending(status)
    else void apply(status)
  }

  const confirmation = pending && confirmationFor(current, pending)
  const dialog: ReactNode = (
    <ConfirmDialog
      open={confirmation !== null}
      title={confirmation?.title ?? ''}
      confirmLabel={confirmation?.confirmLabel ?? 'OK'}
      busy={busy}
      onCancel={() => setPending(null)}
      onConfirm={() => pending && void apply(pending)}
    >
      <p>{confirmation?.body}</p>
    </ConfirmDialog>
  )

  /** The status waiting for confirmation, so controls can show it while the dialog is up. */
  return { change, busy, pending, dialog }
}
