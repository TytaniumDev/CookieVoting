import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useBackToClose } from '../../lib/useBackToClose.ts'
import { Alert } from '../Alert/Alert.tsx'
import { Button } from '../Button/Button.tsx'
import { TextField } from '../TextField/TextField.tsx'

export interface RenameDialogProps {
  open: boolean
  title: string
  /** The field's label, e.g. "Event name". */
  label: string
  /** The current name; the field starts with it each time the dialog opens. */
  name: string
  maxLength?: number
  busy?: boolean
  /** Why the last save failed, shown above the buttons. */
  error?: string | null
  /** Called with the trimmed new name; not called when it is blank or unchanged. */
  onSave: (name: string) => void
  onCancel: () => void
}

/**
 * A modal with one name field and Save, built like `ConfirmDialog` on the native
 * `<dialog>` and rendered into `<body>`. Enter saves; Escape, Back and Cancel close it.
 */
export function RenameDialog({
  open,
  title,
  label,
  name,
  maxLength = 80,
  busy = false,
  error = null,
  onSave,
  onCancel,
}: RenameDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [draft, setDraft] = useState(name)
  const [wasOpen, setWasOpen] = useState(open)
  // Each opening starts from the current name, not from an abandoned edit.
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) setDraft(name)
  }
  useBackToClose(open, onCancel)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const trimmed = draft.trim()
  const canSave = trimmed !== '' && trimmed !== name.trim()

  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card border border-border bg-surface p-6 text-ink shadow-raised backdrop:bg-ink/50"
    >
      {/* Only while open: a closed dialog's field would still match "Event name" in the page. */}
      {open && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (canSave && !busy) onSave(trimmed)
          }}
        >
          <h2 id={titleId} className="text-2xl">
            {title}
          </h2>
          {/* showModal() focuses this field, the dialog's first control. */}
          <TextField
            label={label}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            required
            maxLength={maxLength}
            autoComplete="off"
            enterKeyHint="done"
            readOnly={busy}
          />
          {error && (
            <Alert tone="danger" title="Couldn't save the name">
              {error}
            </Alert>
          )}
          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy} disabled={!canSave}>
              Save
            </Button>
          </div>
        </form>
      )}
    </dialog>,
    document.body,
  )
}
