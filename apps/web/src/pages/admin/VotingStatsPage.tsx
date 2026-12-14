import { summarizeVoterStats } from '@cookie-voting/shared'
import { useMemo } from 'react'
import { Link, useParams } from 'react-router'
import { AppBarTitle } from '../../app/AppBarSlot.tsx'
import { Alert } from '../../components/Alert/Alert.tsx'
import { Spinner } from '../../components/Spinner/Spinner.tsx'
import { VotingStats } from '../../components/VotingStats/VotingStats.tsx'
import { useCategories, useEvent, useVoterStats } from '../../lib/data.ts'

/**
 * `/admin/events/:eventId/stats`: how voting went, from the anonymous per-voter records
 * (owner, 2026-12-14). Read once when the page opens; reload for newer numbers.
 */
export function VotingStatsPage() {
  const { eventId = '' } = useParams()
  const event = useEvent(eventId)
  const categories = useCategories(eventId)
  const stats = useVoterStats(eventId)

  const summary = useMemo(() => {
    if (stats.status !== 'ready' || categories.status !== 'ready') return null
    const records = stats.data.map((record) => ({
      ...record,
      startedAt: record.startedAt.toMillis(),
      updatedAt: record.updatedAt.toMillis(),
      sentAt: record.sentAt?.toMillis(),
    }))
    return summarizeVoterStats(records, categories.data)
  }, [stats, categories])

  if (event.status === 'loading') return <Spinner layout="screen" label="Loading voting stats" />
  if (event.status === 'error' || stats.status === 'error' || categories.status === 'error') {
    return (
      <Alert tone="danger" title="Couldn't load voting stats">
        Check your connection and reload the page.
      </Alert>
    )
  }
  if (event.data === null) {
    return (
      <Alert tone="warning" title="Event not found">
        It may have been deleted. <Link to="/">Back to your events</Link>
      </Alert>
    )
  }

  return (
    <section className="space-y-4">
      <AppBarTitle pageHeading>Voting stats</AppBarTitle>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-display text-xl font-semibold">{event.data.name}</span>
        <Link
          to={`/admin/events/${eventId}?step=voting`}
          className="font-bold text-primary underline"
        >
          Back to the event
        </Link>
      </p>
      {summary ? <VotingStats summary={summary} /> : <Spinner label="Loading voting stats" />}
    </section>
  )
}
