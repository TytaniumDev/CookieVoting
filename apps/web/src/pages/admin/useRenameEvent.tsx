import { useState, type ReactNode } from 'react'
import { RenameDialog } from '../../components/RenameDialog/RenameDialog.tsx'
import type { Event } from '../../lib/data.ts'
import { errorMessage } from '../../lib/errors.ts'
import { reportError } from '../../lib/monitoring.ts'
import { renameEvent } from '../../lib/mutations.ts'

/** The rename pop-up for one event. Render `dialog` once; call `open` from a pencil button. */
export function useRenameEvent(event: Pick<Event, 'id' | 'name'>) {
  const [isOpen, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function save(name: string) {
    setBusy(true)
    setError(null)
    try {
      await renameEvent(event.id, name)
      setOpen(false)
    } catch (e) {
      reportError(e, 'rename-event')
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const dialog: ReactNode = (
    <RenameDialog
      open={isOpen}
      title="Rename event"
      label="Event name"
      name={event.name}
      busy={busy}
      error={error}
      onSave={(name) => void save(name)}
      onCancel={() => {
        setOpen(false)
        setError(null)
      }}
    />
  )

  return {
    open: () => {
      setError(null)
      setOpen(true)
    },
    dialog,
  }
}
