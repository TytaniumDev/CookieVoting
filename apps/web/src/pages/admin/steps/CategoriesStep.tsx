import { cookiesByCategory, suggestCategoryNames, type EventPlate } from '@cookie-voting/shared'
import { useState } from 'react'
import { CategoryList } from '../../../components/CategoryList/CategoryList.tsx'
import { ConfirmDialog } from '../../../components/ConfirmDialog/ConfirmDialog.tsx'
import { usePastCategoryNames, useResults, type Category } from '../../../lib/data.ts'
import { useShowError } from '../../../lib/errors.ts'
import {
  addCategory,
  deleteCategory,
  renameCategory,
  reorderCategories,
} from '../../../lib/mutations.ts'

/**
 * What voters vote on: names only, added, renamed, reordered and deleted here. Photos
 * are added in the Cookies step, where each cookie is put in its category.
 */
export function CategoriesStep({
  eventId,
  categories,
  plates,
}: {
  eventId: string
  categories: readonly Category[]
  plates: readonly EventPlate[]
}) {
  const pastNames = usePastCategoryNames()
  const results = useResults(eventId)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const showError = useShowError()
  // Shown in the new order straight away, before Firestore confirms it.
  const [pendingOrder, setPendingOrder] = useState<string[] | null>(null)

  const ordered = pendingOrder
    ? pendingOrder.flatMap((id) => categories.find((c) => c.id === id) ?? [])
    : categories
  const byCategory = cookiesByCategory(
    plates,
    categories.map((c) => c.id),
  )
  const suggestions = suggestCategoryNames(
    pastNames.status === 'ready' ? pastNames.data : [],
    categories.map((c) => c.name),
    '',
    20,
  )
  const ballotCount = results.status === 'ready' ? (results.data?.ballotCount ?? 0) : 0
  const deletingCount = deleting ? (byCategory.get(deleting.id)?.length ?? 0) : 0

  async function run(action: () => Promise<unknown>) {
    try {
      await action()
    } catch (e) {
      showError("That didn't save", e)
    }
  }

  return (
    <section className="space-y-3" aria-labelledby="categories-heading">
      <h2 id="categories-heading" className="text-2xl">
        Categories{' '}
        {ordered.length > 0 && <span className="text-ink-muted">({ordered.length})</span>}
      </h2>
      <p className="text-ink-muted">
        What voters vote on. Names save as you type; drag ⠿ to change the order voters see. Photos
        come next, in Cookies.
      </p>
      <CategoryList
        categories={ordered.map((c) => ({
          id: c.id,
          name: c.name,
          cookieCount: byCategory.get(c.id)?.length ?? 0,
        }))}
        suggestions={suggestions}
        onAdd={(name) => void run(() => addCategory(eventId, name, categories.length))}
        onReorder={(ids) => {
          setPendingOrder(ids)
          void run(() => reorderCategories(eventId, ids)).finally(() => setPendingOrder(null))
        }}
        onRename={(id, name) => void run(() => renameCategory(eventId, id, name))}
        onDelete={(id) => setDeleting(categories.find((c) => c.id === id) ?? null)}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? 'category'}?`}
        confirmLabel="Delete"
        tone="danger"
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          setDeleteBusy(true)
          void run(() => deleteCategory(eventId, deleting.id, plates)).finally(() => {
            setDeleteBusy(false)
            setDeleting(null)
          })
        }}
      >
        {deletingCount === 0
          ? 'It has no cookies yet.'
          : `Its ${deletingCount === 1 ? 'cookie stays' : `${deletingCount} cookies stay`} on the photos without a category.`}
        {ballotCount > 0 &&
          ` ${ballotCount} ${ballotCount === 1 ? 'person has' : 'people have'} already voted; their picks in this category will stop counting.`}
      </ConfirmDialog>
    </section>
  )
}
