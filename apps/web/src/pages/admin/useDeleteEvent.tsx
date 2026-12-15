import { useState, type ReactNode } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog/ConfirmDialog.tsx'
import type { Event } from '../../lib/data.ts'
import { errorMessage } from '../../lib/errors.ts'
import { reportError } from '../../lib/monitoring.ts'
import { deleteEvent } from '../../lib/mutations.ts'

/**
 * The "Delete this event?" confirmation for one event. Render `dialog` once; call `open`
 * from a trash button. The event's row disappears by itself when the live list updates.
 */
export function useDeleteEvent(event: Pick<Event, 'id' | 'name'>) {
  const [isOpen, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirm() {
    setBusy(true)
    setError(null)
    try {
      await deleteEvent(event.id)
      setOpen(false)
    } catch (e) {
      reportError(e, 'delete-event')
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const dialog: ReactNode = (
    <ConfirmDialog
      open={isOpen}
      title={`Delete “${event.name}”?`}
      confirmLabel="Delete event"
      tone="danger"
      busy={busy}
      onConfirm={() => void confirm()}
      onCancel={() => {
        setOpen(false)
        setError(null)
      }}
    >
      <p>
        This permanently deletes the event with its photos, categories, votes and results. It can’t
        be undone, and its voter link stops working.
      </p>
      {error && (
        <p role="alert" className="mt-2 font-bold text-danger">
          {error}
        </p>
      )}
    </ConfirmDialog>
  )

  return {
    open: () => {
      setError(null)
      setOpen(true)
    },
    dialog,
  }
}
