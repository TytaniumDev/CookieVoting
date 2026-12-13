import { countPresent } from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { AppBarTitle } from '../../app/AppBarSlot.tsx'
import { Alert } from '../../components/Alert/Alert.tsx'
import { Spinner } from '../../components/Spinner/Spinner.tsx'
import { WarRoom } from '../../components/WarRoom/WarRoom.tsx'
import { useEvent, usePresence, useResults, useVotePins } from '../../lib/data.ts'
import { useWakeLock } from '../../lib/wakeLock.ts'

/** The current time, updated every `intervalMs`. */
function useNow(intervalMs: number): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(timer)
  }, [intervalMs])
  return now
}

/**
 * `/admin/events/:eventId/war-room`: live ballots, voters on the site now and where
 * ballots come from, for a laptop or TV right after the link goes out (owner, 2026-12-12).
 */
export function WarRoomPage() {
  const { eventId = '' } = useParams()
  const event = useEvent(eventId)
  const results = useResults(eventId)
  const pins = useVotePins(eventId)
  const presence = usePresence(eventId)
  const now = useNow(5000)
  // It's left up on a screen to watch.
  useWakeLock()

  if (event.status === 'loading') return <Spinner layout="screen" label="Loading the war room" />
  if (event.status === 'error' || pins.status === 'error' || presence.status === 'error') {
    return (
      <Alert tone="danger" title="Couldn't load the war room">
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
      <AppBarTitle pageHeading>War room</AppBarTitle>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-display text-xl font-semibold">{event.data.name}</span>
        <Link
          to={`/admin/events/${eventId}?step=voting`}
          className="font-bold text-primary underline"
        >
          Back to the event
        </Link>
      </p>
      <WarRoom
        ballotCount={results.status === 'ready' ? (results.data?.ballotCount ?? 0) : null}
        votingNow={
          presence.status === 'ready'
            ? countPresent(
                presence.data.flatMap((p) => (p.lastSeen ? [p.lastSeen.toMillis()] : [])),
                now.getTime(),
              )
            : null
        }
        pins={
          pins.status === 'ready'
            ? pins.data.map((pin) => ({
                id: pin.id,
                location: pin.location,
                createdAt: pin.createdAt.toDate(),
              }))
            : []
        }
        now={now}
      />
    </section>
  )
}
