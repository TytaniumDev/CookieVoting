import { cookiesByCategory, newBonusName, type EventPlate } from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Alert } from '../../../components/Alert/Alert.tsx'
import { BonusPicker, type BonusPickerGroup } from '../../../components/BonusPicker/BonusPicker.tsx'
import { Button } from '../../../components/Button/Button.tsx'
import { Card } from '../../../components/Card/Card.tsx'
import { ConfirmDialog } from '../../../components/ConfirmDialog/ConfirmDialog.tsx'
import { TagChips } from '../../../components/TagChips/TagChips.tsx'
import { TextField } from '../../../components/TextField/TextField.tsx'
import { useResults, type Category } from '../../../lib/data.ts'
import { useShowError } from '../../../lib/errors.ts'
import {
  addBonusCategory,
  deleteCategory,
  renameCategory,
  setBonusAllCookies,
  setBonusCookies,
  setBonusFromFirstPlaces,
  setBonusInTotal,
} from '../../../lib/mutations.ts'

/** How long typing pauses before a name saves. */
const SAVE_DELAY_MS = 800

/**
 * Bonus categories (owner, 2026-12-12): extra prizes such as Best overall, voted on with
 * cookies that are already in a normal category, so a cookie can be in several. Optional:
 * with none, voting has just the normal categories. They can be added before any photos
 * are in, and get their cookies once the cookies are tagged.
 */
export function BonusStep({
  eventId,
  categories,
  bonuses,
  plates,
}: {
  eventId: string
  /** The normal categories, whose cookies bonus categories pick from. */
  categories: readonly Category[]
  bonuses: readonly Category[]
  plates: readonly EventPlate[]
}) {
  const [, setSearchParams] = useSearchParams()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState<Category | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const results = useResults(eventId)
  const showError = useShowError()

  const selected = bonuses.find((b) => b.id === selectedId) ?? bonuses[0] ?? null
  const byCategory = cookiesByCategory(plates, [...categories, ...bonuses])
  const groups: BonusPickerGroup[] = categories.flatMap((category) => {
    const cookies = byCategory.get(category.id) ?? []
    if (cookies.length === 0) return []
    return [
      {
        id: category.id,
        name: category.name,
        cookies: cookies.map((cookie, i) => ({ ...cookie, label: `${category.name} ${i + 1}` })),
      },
    ]
  })
  const allCookies = selected?.bonus?.allCookies === true
  const fromFirstPlaces = selected?.bonus?.fromFirstPlaces === true
  const allCount = groups.reduce((n, g) => n + g.cookies.length, 0)
  const ballotCount = results.status === 'ready' ? (results.data?.ballotCount ?? 0) : 0

  async function run(action: () => Promise<unknown>) {
    try {
      await action()
    } catch (e) {
      showError("That didn't save", e)
    }
  }

  function add() {
    setAdding(true)
    const order = Math.max(-1, ...bonuses.map((b) => b.order)) + 1
    const name = newBonusName([...categories, ...bonuses].map((c) => c.name))
    void run(async () => setSelectedId(await addBonusCategory(eventId, name, order))).finally(() =>
      setAdding(false),
    )
  }

  return (
    <section className="space-y-4" aria-labelledby="bonus-heading">
      <div className="space-y-1">
        <h2 id="bonus-heading" className="text-2xl">
          Bonus categories{' '}
          {bonuses.length > 0 && <span className="text-ink-muted">({bonuses.length})</span>}
        </h2>
        <p className="text-ink-muted">
          Extra prizes, like Most festive. Voters pick one favourite from the cookies you choose,
          which are already in a category, so there's nothing new to photograph. Optional, and
          voters can skip them.
        </p>
      </div>

      {bonuses.length > 0 && (
        <TagChips
          label="Bonus categories"
          tone="category"
          chips={bonuses.map((b) => ({
            id: b.id,
            name: b.name,
            count: byCategory.get(b.id)?.length ?? 0,
          }))}
          active={selected?.id ?? null}
          onSelect={setSelectedId}
        />
      )}

      {selected && (
        <Card className="space-y-4">
          <BonusName
            key={selected.id}
            name={selected.name}
            otherNames={[...categories, ...bonuses]
              .filter((c) => c.id !== selected.id)
              .map((c) => c.name)}
            onSave={(name) => void run(() => renameCategory(eventId, selected.id, name))}
          />
          <BonusOption
            label="Pick from each voter's 1st places"
            hint="Like Best overall: voters choose one of the cookies they put 1st in the other categories. Always the last vote."
            checked={fromFirstPlaces}
            onChange={(on) => void run(() => setBonusFromFirstPlaces(eventId, selected.id, on))}
          />
          <BonusOption
            label="Include in total vote results"
            hint="Its points add to each artist's total on the leaderboard. Off: it's a prize of its own."
            checked={selected.bonus?.inTotal === true}
            onChange={(on) => void run(() => setBonusInTotal(eventId, selected.id, on))}
          />
          {!fromFirstPlaces && (
            <BonusOption
              label="Every cookie"
              hint="Every cookie in a category is in it, including ones tagged later. Off: you pick them."
              checked={allCookies}
              onChange={(on) => void run(() => setBonusAllCookies(eventId, selected.id, on))}
            />
          )}
          {fromFirstPlaces ? (
            <p className="font-bold text-ink-muted">
              Each voter sees just the cookies they put 1st, so there’s nothing to pick here.
            </p>
          ) : allCookies ? (
            <p className="font-bold text-ink-muted" aria-live="polite">
              {allCount === 0
                ? 'No cookies are in a category yet. They join as they’re tagged.'
                : `All ${allCount} ${allCount === 1 ? 'cookie' : 'cookies'} in, and any tagged later.`}
            </p>
          ) : groups.length === 0 ? (
            // Admins can name the prizes before any photos are in (owner, 2026-12-13);
            // voting stays shut until each one has cookies (see `setupProgress`).
            <Alert tone="info" title="No cookies to pick yet">
              Once cookies are <Link to="?step=cookies">tagged with a category</Link>, come back to
              pick this one's, or tick Every cookie. Voting opens once it has some.
            </Alert>
          ) : (
            <BonusPicker
              groups={groups}
              picked={new Set(selected.bonus?.cookieIds ?? [])}
              onChange={(ids, picked) =>
                void run(() => setBonusCookies(eventId, selected.id, ids, picked))
              }
            />
          )}
          <Button
            variant="ghost"
            className="-ms-4 text-danger"
            onClick={() => setDeleting(selected)}
          >
            Delete {selected.name}
          </Button>
        </Card>
      )}

      <div className="flex flex-wrap justify-between gap-2">
        <Button variant="secondary" loading={adding} onClick={add}>
          {bonuses.length === 0 ? '+ Add a bonus category' : '+ Add another'}
        </Button>
        <Button onClick={() => setSearchParams({ step: 'voting' })}>Next: Voting →</Button>
      </div>

      <ConfirmDialog
        open={deleting !== null}
        title={`Delete ${deleting?.name ?? 'bonus category'}?`}
        confirmLabel="Delete"
        tone="danger"
        busy={deleteBusy}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return
          setDeleteBusy(true)
          void run(() => deleteCategory(eventId, deleting.id, [])).finally(() => {
            setDeleteBusy(false)
            setDeleting(null)
            setSelectedId(null)
          })
        }}
      >
        Its cookies stay in their own categories.
        {ballotCount > 0 &&
          ` ${ballotCount} ${ballotCount === 1 ? 'person has' : 'people have'} already voted; their picks in it will stop counting.`}
      </ConfirmDialog>
    </section>
  )
}

/** The bonus category's name: saves as you type, and never to a name another category has. */
function BonusName({
  name,
  otherNames,
  onSave,
}: {
  name: string
  otherNames: readonly string[]
  onSave: (name: string) => void
}) {
  const [draft, setDraft] = useState(name)
  const [saved, setSaved] = useState(name)
  const [seen, setSeen] = useState(name)
  const [editing, setEditing] = useState(false)
  // Another admin renamed it: show their name unless this one is mid-edit.
  if (name !== seen) {
    setSeen(name)
    setSaved(name)
    if (!editing) setDraft(name)
  }
  const trimmed = draft.trim()
  const duplicate = otherNames.some((other) => other.trim().toLowerCase() === trimmed.toLowerCase())
  const valid = trimmed !== '' && !duplicate

  function save() {
    if (!valid || trimmed === saved) return
    setSaved(trimmed)
    onSave(trimmed)
  }

  useEffect(() => {
    if (!editing) return
    const timer = setTimeout(save, SAVE_DELAY_MS)
    return () => clearTimeout(timer)
  })

  return (
    <TextField
      label="Name"
      value={draft}
      maxLength={60}
      autoComplete="off"
      enterKeyHint="done"
      error={duplicate ? 'Another category has that name.' : undefined}
      onFocus={() => setEditing(true)}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onBlur={() => {
        setEditing(false)
        save()
        if (!valid) setDraft(saved)
      }}
    />
  )
}

/** A tick box with a bold label and a hint under it. */
function BonusOption({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string
  hint: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="block font-bold">{label}</span>
        <span className="block text-sm text-ink-muted">{hint}</span>
      </span>
    </label>
  )
}
