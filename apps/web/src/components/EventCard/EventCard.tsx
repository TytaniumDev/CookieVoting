import type { EventStatus } from '@cookie-voting/shared'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Badge, type BadgeTone } from '../Badge/Badge.tsx'
import { DeleteButton } from '../DeleteButton/DeleteButton.tsx'
import { RenameButton } from '../RenameDialog/RenameButton.tsx'

export interface EventCardProps {
  name: string
  status: EventStatus
  createdAt: Date
  /** Where the event's setup page lives. */
  to: string
  /** The next setup step to do, e.g. "Categories". Omitted when nothing is left. */
  currentStep?: string | null
  /** Shows a pencil beside the link that calls this, to open a rename pop-up. */
  onRename?: () => void
  /** Shows a trash can beside the pencil that calls this, to open a delete confirmation. */
  onDelete?: () => void
  /** Live controls under the link, e.g. the ballot count and voter link while voting. */
  children?: ReactNode
}

const statusLabels: Record<EventStatus, { label: string; tone: BadgeTone }> = {
  setup: { label: 'Setting up', tone: 'accent' },
  voting: { label: 'Voting open', tone: 'secondary' },
  results: { label: 'Results open', tone: 'primary' },
  closed: { label: 'Voting closed', tone: 'neutral' },
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

/** One event on the admin dashboard; its top part links to the event. */
export function EventCard({
  name,
  status,
  createdAt,
  to,
  currentStep,
  onRename,
  onDelete,
  children,
}: EventCardProps) {
  const { label, tone } = statusLabels[status]
  return (
    <div className="rounded-card border border-border bg-surface shadow-card transition-shadow has-[a:hover]:shadow-raised">
      {/* The pencil sits beside the link, not in it: a button can't go inside a link. */}
      <div className="flex items-start">
        <Link to={to} className={`block min-w-0 flex-1 p-4 ${onRename || onDelete ? 'pr-2' : ''}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl">{name}</h2>
            <Badge tone={tone}>{label}</Badge>
          </div>
          <p className="mt-1 text-sm text-ink-muted">
            Created {dateFormat.format(createdAt)}
            {status === 'setup' && currentStep && <> · Next: {currentStep}</>}
          </p>
        </Link>
        {onRename && (
          <RenameButton
            aria-label={`Rename ${name}`}
            onClick={onRename}
            className={`mt-2 ${onDelete ? '' : 'mr-2'}`}
          />
        )}
        {onDelete && (
          <DeleteButton aria-label={`Delete ${name}`} onClick={onDelete} className="mt-2 mr-2" />
        )}
      </div>
      {children && <div className="border-t border-border p-4">{children}</div>}
    </div>
  )
}
