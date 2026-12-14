import { useId } from 'react'

export interface WholePhotoOption {
  id: string
  name: string
}

export interface WholePhotoProps {
  categories: readonly WholePhotoOption[]
  bakers: readonly WholePhotoOption[]
  /** The category the whole photo is, or null when it's mixed. */
  category: string | null
  /** The baker whose plate the whole photo is, or null when it's mixed. */
  baker: string | null
  onCategoryChange: (categoryId: string | null) => void
  onBakerChange: (bakerId: string | null) => void
  /** Deletes the photo (the page asks first). */
  onDelete: () => void
  className?: string
}

const MIXED = ''

export function TrashIcon({ className = 'size-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    </svg>
  )
}

function Picker({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: readonly WholePhotoOption[]
  value: string | null
  onChange: (id: string | null) => void
}) {
  const id = useId()
  const set = value !== null
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
      <label htmlFor={id} className="text-xs font-extrabold text-ink-muted">
        {label}
      </label>
      <select
        id={id}
        value={value ?? MIXED}
        onChange={(e) => onChange(e.target.value === MIXED ? null : e.target.value)}
        className={`min-h-11 w-full min-w-0 rounded-control border-2 px-2 text-base font-bold ${
          set
            ? 'border-secondary bg-secondary-subtle text-on-secondary-subtle'
            : 'border-border-strong bg-surface text-ink'
        }`}
      >
        <option value={MIXED}>Mixed</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  )
}

export interface WholePhotoChipProps {
  /** Which setting it is: names it "Whole photo’s artist" or "Whole photo’s category". */
  kind: 'baker' | 'category'
  options: readonly WholePhotoOption[]
  /** What the whole photo is, or null when it's mixed. */
  value: string | null
  onChange: (id: string | null) => void
}

/**
 * One of the whole photo's settings as a dashed chip, to start the baker or category row
 * on wide screens (owner decision, 2026-12-13): "This photo: Mixed", or the one artist or
 * category the whole photo is. A native select underneath, so it opens the usual list.
 */
export function WholePhotoChip({ kind, options, value, onChange }: WholePhotoChipProps) {
  const set = value !== null
  return (
    <div
      className={`relative flex min-h-11 items-center gap-1.5 rounded-control border-2 border-dashed px-3 font-bold whitespace-nowrap focus-within:outline-2 focus-within:outline-focus ${
        set
          ? 'border-secondary bg-secondary-subtle text-on-secondary-subtle'
          : 'border-border-strong bg-surface text-ink'
      }`}
    >
      <span aria-hidden="true" className="text-xs font-extrabold text-ink-muted">
        This photo:
      </span>
      <span aria-hidden="true">{options.find((o) => o.id === value)?.name ?? 'Mixed'} ▾</span>
      <select
        aria-label={`Whole photo’s ${kind === 'baker' ? 'artist' : kind}`}
        value={value ?? MIXED}
        onChange={(e) => onChange(e.target.value === MIXED ? null : e.target.value)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        <option value={MIXED}>Mixed</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * What the whole photo is (owner decision, 2026-12-12): one category's plate, one
 * baker's plate, or mixed. Whichever is set is given to every cookie on it, so the
 * Cookies step only asks for the other. Ends with the button that deletes the photo.
 */
export function WholePhoto({
  categories,
  bakers,
  category,
  baker,
  onCategoryChange,
  onBakerChange,
  onDelete,
  className = '',
}: WholePhotoProps) {
  return (
    <div className={`flex items-end gap-2 ${className}`}>
      <Picker
        label="Whole photo’s category"
        options={categories}
        value={category}
        onChange={onCategoryChange}
      />
      <Picker
        label="Whole photo’s artist"
        options={bakers}
        value={baker}
        onChange={onBakerChange}
      />
      <button
        type="button"
        aria-label="Delete this photo"
        onClick={onDelete}
        className="grid min-h-11 min-w-11 shrink-0 place-items-center rounded-control text-ink-muted hover:bg-danger-subtle hover:text-danger"
      >
        <TrashIcon />
      </button>
    </div>
  )
}
