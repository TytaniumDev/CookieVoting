import { useState } from 'react'
import { Alert } from '../../../components/Alert/Alert.tsx'
import { BakerRoster } from '../../../components/BakerRoster/BakerRoster.tsx'
import { ConfirmDialog } from '../../../components/ConfirmDialog/ConfirmDialog.tsx'
import { Spinner } from '../../../components/Spinner/Spinner.tsx'
import { useBakers, type Setup } from '../../../lib/data.ts'
import { useShowError } from '../../../lib/errors.ts'
import {
  addBakerToEvent,
  createBakerForEvent,
  removeBakerFromEvent,
} from '../../../lib/mutations.ts'

export function BakersStep({ eventId, setup }: { eventId: string; setup: Setup | null }) {
  const bakers = useBakers()
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set())
  const [creating, setCreating] = useState(false)
  // A baker whose cookies are tagged, waiting for the admin to confirm their removal.
  const [removing, setRemoving] = useState<{ id: string; name: string; cookies: number } | null>(
    null,
  )
  const showError = useShowError()

  async function track(id: string, action: Promise<unknown>) {
    setPendingIds((ids) => new Set(ids).add(id))
    try {
      await action
    } catch (e) {
      showError("That didn't save", e)
    } finally {
      setPendingIds((ids) => {
        const next = new Set(ids)
        next.delete(id)
        return next
      })
    }
  }

  if (bakers.status === 'loading') return <Spinner layout="section" label="Loading bakers" />
  if (bakers.status === 'error') {
    return (
      <Alert tone="danger" title="Couldn't load bakers">
        {bakers.error.message}
      </Alert>
    )
  }

  const rosterIds = setup?.bakerIds ?? []
  const byId = new Map(bakers.data.map((b) => [b.id, b]))
  const roster = rosterIds.flatMap((id) => byId.get(id) ?? [])
  const taggedCookies = (bakerId: string) =>
    Object.values(setup?.assignments ?? {}).reduce(
      (count, cookies) => count + Object.values(cookies).filter((id) => id === bakerId).length,
      0,
    )

  // Removing a baker untags their cookies (owner decision Q4); one stray tap on a phone
  // shouldn't do that, so ask first when they have any.
  function remove(id: string) {
    const cookies = taggedCookies(id)
    if (cookies === 0) void track(id, removeBakerFromEvent(eventId, id))
    else setRemoving({ id, name: byId.get(id)?.name ?? 'this baker', cookies })
  }

  return (
    <div className="space-y-4">
      <BakerRoster
        roster={roster}
        allBakers={bakers.data}
        pendingIds={pendingIds}
        creating={creating}
        onAdd={(id) => void track(id, addBakerToEvent(eventId, id))}
        onRemove={remove}
        onCreate={async (name) => {
          setCreating(true)
          try {
            await createBakerForEvent(eventId, name)
          } catch (e) {
            showError("That didn't save", e)
          } finally {
            setCreating(false)
          }
        }}
      />
      <p className="text-ink-muted">
        You can skip this and come back later; bakers are needed before cookies are assigned.
      </p>
      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? ''}?`}
        confirmLabel="Remove"
        tone="danger"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) void track(removing.id, removeBakerFromEvent(eventId, removing.id))
          setRemoving(null)
        }}
      >
        <p>
          {removing?.cookies === 1
            ? 'Their cookie loses its baker and will need tagging again.'
            : `Their ${removing?.cookies} cookies lose their baker and will need tagging again.`}
        </p>
      </ConfirmDialog>
    </div>
  )
}
