import type { BallotRankings, CategoryPlaces, CategoryRanking } from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Alert } from '../../components/Alert/Alert.tsx'
import { BallotReview } from '../../components/BallotReview/BallotReview.tsx'
import { Button } from '../../components/Button/Button.tsx'
import { Card } from '../../components/Card/Card.tsx'
import type { PhotoCookie } from '../../components/CookieImage/CookieImage.tsx'
import { SlowNotice } from '../../components/SlowNotice/SlowNotice.tsx'
import {
  clearBallotDraft,
  loadBallotDraft,
  REVIEW,
  saveBallotDraft,
} from '../../lib/ballotDraft.ts'
import { submitBallot } from '../../lib/ballots.ts'
import type { Event } from '../../lib/data.ts'
import { reconnectFirestore } from '../../lib/firebase.ts'
import { reportSlow } from '../../lib/monitoring.ts'
import { useTakingLong } from '../../lib/useTakingLong.ts'
import {
  atFromParams,
  LANDING,
  paramsFor,
  placesIn,
  screenFor,
  withFirstPlaces,
  type BallotHistoryState,
  type Medals,
} from './ballotScreen.ts'
import { CategoryStep } from './CategoryStep.tsx'

/** A category voters can vote in: it has cookies, each with the photo it's on. */
export interface VotableCategory {
  id: string
  name: string
  cookies: readonly PhotoCookie[]
  /**
   * A bonus category: its cookies are also in a normal category the voter has seen. It
   * has one vote and can be skipped (owner, 2026-12-13).
   */
  bonus?: boolean
  /**
   * Best overall: voters pick from the cookies they put 1st in the other categories
   * (`withFirstPlaces` narrows `cookies` to those). Always last.
   */
  fromFirstPlaces?: boolean
}

/**
 * Landing → one category at a time → review → submit (PRD §7). Each screen is its own
 * history entry (`ballotScreen.ts`), so the phone's back button steps back through the
 * ballot. Picks are kept on the device until submit (`ballotDraft.ts`), so a reload
 * carries on where the voter was. Every category needs all its picks (owner decision Q3),
 * except bonus categories, which can be skipped.
 */
export function BallotFlow({
  event,
  categories: allCategories,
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
  const [medals, setMedals] = useState<Medals>(draft?.medals ?? {})
  const categories = withFirstPlaces(allCategories, medals)
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const history = location.state as BallotHistoryState | null
  // Opening the link again carries on where the saved draft was, put into the URL once.
  const [resumeAt, setResumeAt] = useState(() =>
    atFromParams(params) === null ? (draft?.at ?? null) : null,
  )
  useEffect(() => {
    if (resumeAt !== null) setParams(paramsFor(resumeAt), { replace: true })
    // Only on arrival: later screens come from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const screen = screenFor(atFromParams(params) ?? resumeAt, categories, medals)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [slow, restartWait] = useTakingLong(submitting)
  const [reconnecting, setReconnecting] = useState(false)
  const reviewing = screen >= categories.length

  const placesFor = (category: VotableCategory): CategoryPlaces => placesIn(medals, category)
  // Only read once every category is complete (review and submit), so there are no gaps.
  const rankingFor = (category: VotableCategory): CategoryRanking =>
    placesFor(category).filter((id) => id !== null)

  /** Moves to another screen as a new history entry, so Back returns here. */
  function setScreen(next: number, fromReview = false) {
    const at = next === LANDING ? null : (categories[next]?.id ?? REVIEW)
    const state: BallotHistoryState = { depth: (history?.depth ?? 0) + 1, fromReview }
    setParams(paramsFor(at), { state, viewTransition: true })
  }

  /** The ← Back button: the same as the phone's, if the previous screen is the ballot's. */
  function back() {
    setResumeAt(null)
    if (history?.depth) void navigate(-1)
    else {
      const previous = screen <= 0 ? null : (categories[screen - 1]?.id ?? null)
      setParams(paramsFor(previous), { replace: true, viewTransition: true })
    }
  }

  /** Done with a category: on to the next, or back to the review it was opened from. */
  function done() {
    if (history?.fromReview) void navigate(-1)
    else setScreen(screen + 1)
  }

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [screen])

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
      // The page then leaves the ballot's screens (`useLeaveBallotScreens`).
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
            <li key={c.id}>
              {c.name}
              {c.bonus && <span className="font-normal text-ink-muted"> (bonus)</span>}
            </li>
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
          onEdit={(index) => setScreen(index, true)}
          onSubmit={() => void submit()}
          submitting={submitting}
        />
      </section>
    )
  }

  return (
    <CategoryStep
      eventName={event.name}
      eyebrow={`${category.bonus ? '⭐ Bonus · ' : ''}Category ${screen + 1} of ${categories.length}`}
      category={category}
      places={placesFor(category)}
      onChange={(next) => setMedals({ ...medals, [category.id]: next })}
      onBack={back}
      doneLabel={
        history?.fromReview || screen === categories.length - 1
          ? 'Review my votes'
          : 'Next category →'
      }
      onDone={done}
    />
  )
}
