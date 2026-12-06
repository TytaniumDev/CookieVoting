import {
  maxPicksFor,
  type BallotRankings,
  type CategoryPlaces,
  type CategoryRanking,
} from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../components/Alert/Alert.tsx'
import { BallotReview } from '../../components/BallotReview/BallotReview.tsx'
import { Button } from '../../components/Button/Button.tsx'
import { Card } from '../../components/Card/Card.tsx'
import { SlowNotice } from '../../components/SlowNotice/SlowNotice.tsx'
import {
  clearBallotDraft,
  loadBallotDraft,
  REVIEW,
  saveBallotDraft,
  type BallotDraft,
} from '../../lib/ballotDraft.ts'
import { submitBallot } from '../../lib/ballots.ts'
import type { Category, Event } from '../../lib/data.ts'
import { reconnectFirestore } from '../../lib/firebase.ts'
import { reportSlow } from '../../lib/monitoring.ts'
import { useTakingLong } from '../../lib/useTakingLong.ts'
import { withViewTransition } from '../../lib/viewTransition.ts'
import { CategoryStep } from './CategoryStep.tsx'

/** A category voters can vote in: it has a photo and cookies. */
export type VotableCategory = Category & { photo: NonNullable<Category['photo']> }

const LANDING = -1

type Medals = Readonly<Record<string, CategoryPlaces>>

// Admins can edit cookies while people vote; drop medals of cookies that are gone.
function placesIn(medals: Medals, category: VotableCategory): CategoryPlaces {
  return Array.from({ length: maxPicksFor(category.cookies.length) }, (_, i) => {
    const id = medals[category.id]?.[i] ?? null
    return category.cookies.some((c) => c.id === id) ? id : null
  })
}

/**
 * The screen a saved draft was on. The review only if every category is still complete
 * (an admin may have removed a picked cookie since), else the first one that isn't.
 */
function screenFor(draft: BallotDraft | null, categories: readonly VotableCategory[]): number {
  if (!draft?.at) return LANDING
  if (draft.at === REVIEW) {
    const incomplete = categories.findIndex((c) =>
      placesIn(draft.medals, c).some((id) => id === null),
    )
    return incomplete === -1 ? categories.length : incomplete
  }
  const index = categories.findIndex((c) => c.id === draft.at)
  return index === -1 ? LANDING : index
}

/**
 * Landing → one category at a time → review → submit (PRD §7). Picks are kept on the
 * device until submit (`ballotDraft.ts`), so a reload carries on where the voter was.
 * Every category needs all its picks (owner decision Q3).
 */
export function BallotFlow({
  event,
  categories,
  uid,
  onSubmit,
  onSent,
}: {
  event: Event
  categories: readonly VotableCategory[]
  uid: string
  /** Called as the ballot is sent, before the page can move on. */
  onSubmit?: () => void
  /** Called once the server has the ballot, with the rankings it holds. */
  onSent: (rankings: BallotRankings) => void
}) {
  const [draft] = useState(() => loadBallotDraft(event.id, uid))
  const [screen, setScreenState] = useState(() => screenFor(draft, categories))
  const [medals, setMedals] = useState<Medals>(draft?.medals ?? {})
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slow, restartWait] = useTakingLong(submitting)
  const [reconnecting, setReconnecting] = useState(false)
  const reviewing = screen >= categories.length

  const placesFor = (category: VotableCategory): CategoryPlaces => placesIn(medals, category)
  // Only read once every category is complete (review and submit), so there are no gaps.
  const rankingFor = (category: VotableCategory): CategoryRanking =>
    placesFor(category).filter((id) => id !== null)

  function setScreen(next: number) {
    withViewTransition(() => {
      setScreenState(next)
      window.scrollTo({ top: 0 })
    })
  }

  const category = categories[screen]
  const at = screen === LANDING ? null : (category?.id ?? REVIEW)

  useEffect(() => {
    saveBallotDraft(event.id, uid, { medals, at })
  }, [event.id, uid, medals, at])

  useEffect(() => {
    if (slow) reportSlow('submit-ballot')
  }, [slow])

  async function submit() {
    setSubmitting(true)
    setError(null)
    onSubmit?.()
    const ballot: BallotRankings = Object.fromEntries(categories.map((c) => [c.id, rankingFor(c)]))
    try {
      // Resolves once the server has it; the page then moves on to the thank-you screen
      // without waiting for the ballot listener, which a stalled connection can hold up.
      const rankings = await submitBallot(event.id, uid, ballot)
      clearBallotDraft(event.id, uid)
      onSent(rankings)
    } catch (e) {
      const code = (e as { code?: string }).code
      setError(
        code === 'permission-denied'
          ? 'Voting has closed, so your votes can’t be sent.'
          : "Your votes didn't send. Check your connection and try again.",
      )
      setSubmitting(false)
    }
  }

  // The ballot stays queued while Firestore reconnects, and is resent on the new connection.
  async function reconnect() {
    setReconnecting(true)
    try {
      await reconnectFirestore()
    } finally {
      setReconnecting(false)
      restartWait()
    }
  }

  if (screen === LANDING) {
    return (
      <Card tone="festive" className="space-y-4">
        <h1 className="text-3xl">{event.name}</h1>
        {event.status === 'results' && (
          <Alert title="Results are open">
            You can still vote.{' '}
            <Link to="results" viewTransition>
              See the results
            </Link>
          </Alert>
        )}
        <p>
          Pick your top {categories.some((c) => c.cookies.length >= 3) ? 3 : 'cookies'} in each of{' '}
          {categories.length === 1 ? 'this category' : `these ${categories.length} categories`}:
        </p>
        <ol className="list-inside list-decimal space-y-1 font-bold">
          {categories.map((c) => (
            <li key={c.id}>{c.name}</li>
          ))}
        </ol>
        <Button size="lg" fullWidth onClick={() => setScreen(0)}>
          Start voting
        </Button>
      </Card>
    )
  }

  if (reviewing || !category) {
    return (
      <section className="space-y-4" aria-labelledby="review-heading">
        <h1 id="review-heading" className="text-3xl">
          Check your votes
        </h1>
        {error && (
          <Alert tone="danger" title="Not sent">
            {error}
          </Alert>
        )}
        {slow && (
          <SlowNotice
            title="Still sending your votes"
            onRetry={() => void reconnect()}
            retrying={reconnecting}
          >
            This is taking longer than it should. Check your connection, then try again. Your picks
            are kept.
          </SlowNotice>
        )}
        <BallotReview
          categories={categories}
          rankings={Object.fromEntries(categories.map((c) => [c.id, rankingFor(c)]))}
          onEdit={setScreen}
          onSubmit={() => void submit()}
          submitting={submitting}
        />
      </section>
    )
  }

  return (
    <CategoryStep
      eventName={event.name}
      eyebrow={`Category ${screen + 1} of ${categories.length}`}
      category={category}
      places={placesFor(category)}
      onChange={(next) => setMedals({ ...medals, [category.id]: next })}
      onBack={() => setScreen(screen - 1)}
      doneLabel={screen === categories.length - 1 ? 'Review my votes' : 'Next category →'}
      onDone={() => setScreen(screen + 1)}
    />
  )
}
