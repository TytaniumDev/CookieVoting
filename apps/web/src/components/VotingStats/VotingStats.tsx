import type { Tally, VoterStatsSummary } from '@cookie-voting/shared'
import { Card } from '../Card/Card.tsx'

export interface VotingStatsProps {
  summary: VoterStatsSummary
}

/** "25 s", "3 min 20 s", "1 hr 5 min"; "—" for none. */
function duration(ms: number | null): string {
  if (ms === null) return '—'
  const seconds = Math.round(ms / 1000)
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return seconds % 60 ? `${minutes} min ${seconds % 60} s` : `${minutes} min`
  return `${Math.floor(minutes / 60)} hr ${minutes % 60} min`
}

/** A short wait to a tenth of a second: "2.4 s". */
function shortDuration(ms: number | null): string {
  return ms === null ? '—' : `${(ms / 1000).toFixed(1)} s`
}

function percent(count: number, total: number): string {
  return total === 0 ? '0%' : `${Math.round((count / total) * 100)}%`
}

const KIND_LABELS: Record<string, string> = {
  phone: 'Phone',
  tablet: 'Tablet',
  computer: 'Computer',
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="text-center">
      <p className="text-sm font-bold text-ink-muted sm:text-base">{label}</p>
      <p className="font-display text-3xl font-semibold text-ink sm:text-5xl">{value}</p>
      {note && <p className="text-sm text-ink-muted">{note}</p>}
    </Card>
  )
}

function TallyList({ title, tallies, total }: { title: string; tallies: Tally[]; total: number }) {
  return (
    <div className="space-y-2">
      <h3 className="text-lg">{title}</h3>
      <ul className="space-y-2">
        {tallies.map(({ label, count }) => (
          <li key={label} className="space-y-1">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">{KIND_LABELS[label] ?? label}</span>
              <span>
                <span className="font-bold">{count}</span>{' '}
                <span className="text-sm text-ink-muted">({percent(count, total)})</span>
              </span>
            </div>
            <div aria-hidden="true" className="h-2 rounded-full bg-surface-muted">
              <div
                className="h-full rounded-full bg-secondary"
                style={{ width: percent(count, total) }}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * The admins' Voting stats (owner, 2026-12-14): how many voters started and sent their
 * ballot, how long it took, the screen each voter who didn't send stopped on, and the
 * devices they used. Takes `summarizeVoterStats`'s summary.
 */
export function VotingStats({ summary }: VotingStatsProps) {
  const { started, sent } = summary
  if (started === 0 && summary.choseResults === 0) {
    return (
      <Card>
        <p className="text-ink-muted">
          No voting stats yet. They start with the first voter who opens the ballot.
        </p>
      </Card>
    )
  }

  const habits = [
    { count: summary.cameBack, text: 'opened the ballot more than once' },
    { count: summary.installed, text: 'used the app from their home screen' },
    { count: summary.editedFromReview, text: 'went back to a category from the review' },
    { count: summary.skippedBonus, text: 'skipped a bonus category' },
    { count: summary.choseOwn, text: 'chose their own cookie in Best overall' },
    { count: summary.sendFailed, text: 'had a send fail at least once' },
    { count: summary.changedAfterSending, text: 'changed a category after sending' },
    { count: summary.choseResults, text: 'went to the results instead of voting' },
  ]

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        <Stat label="Started voting" value={String(started)} />
        <Stat label="Sent a ballot" value={String(sent)} note={percent(sent, started)} />
        <Stat
          label="Time to vote"
          value={duration(summary.medianActiveMs)}
          note="median, on screen"
        />
        <Stat label="Page load" value={shortDuration(summary.medianLoadMs)} note="median" />
      </div>

      <Card className="space-y-3">
        <h2 className="text-xl">Where voters stopped</h2>
        <p className="text-sm text-ink-muted">
          Each screen of the ballot in order: how many voters got there, how many stopped there
          without sending, and the median time on it.
        </p>
        <ol className="space-y-3">
          {summary.funnel.map((step) => (
            <li key={step.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate font-bold">{step.label}</span>
                <span className="shrink-0 text-sm text-ink-muted">
                  {step.medianMs !== null && duration(step.medianMs)}
                </span>
              </div>
              <div aria-hidden="true" className="h-2 rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: percent(step.reached, started) }}
                />
              </div>
              <p className="text-sm text-ink-muted">
                {step.reached} of {started} got here
                {step.stopped > 0 && (
                  <>
                    {' · '}
                    <span className="font-bold text-danger">{step.stopped} stopped here</span>
                  </>
                )}
              </p>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="space-y-4">
        <h2 className="text-xl">Devices</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <TallyList title="Kind" tallies={summary.devices.kind} total={started} />
          <TallyList title="System" tallies={summary.devices.os} total={started} />
          <TallyList title="Browser" tallies={summary.devices.browser} total={started} />
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-xl">Along the way</h2>
        <ul className="list-disc space-y-1 pl-5">
          {habits.map(({ count, text }) => (
            <li key={text}>
              <span className="font-bold">{count}</span> {text}
            </li>
          ))}
          <li>
            Sending took <span className="font-bold">{shortDuration(summary.medianSendMs)}</span>{' '}
            (median)
          </li>
          <li>
            From opening the ballot to sending took{' '}
            <span className="font-bold">{duration(summary.medianElapsedMs)}</span> (median, breaks
            included)
          </li>
        </ul>
      </Card>

      <p className="text-sm text-ink-muted">
        Counts are per browser, so someone who voted on two devices counts twice. Nothing here is
        linked to anyone&apos;s votes. Time with the page in the background doesn&apos;t count as
        time on screen. Stats start from 14 December 2026, so earlier ballots aren&apos;t here.
      </p>
    </div>
  )
}
