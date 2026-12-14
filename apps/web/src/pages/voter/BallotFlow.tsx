import {
  firstPlaces,
  REVIEW_SCREEN,
  type BallotRankings,
  type CategoryPlaces,
  type CategoryRanking,
} from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { Alert } from '../../components/Alert/Alert.tsx'
import { BallotReview } from '../../components/BallotReview/BallotReview.tsx'
import type { PhotoCookie } from '../../components/CookieImage/CookieImage.tsx'
import { SlowNotice } from '../../components/SlowNotice/SlowNotice.tsx'
import {
  clearBallotDraft,
  loadBallotDraft,
  REVIEW,
  saveBallotDraft,
} from '../../lib/ballotDraft.ts'
import { submitBallot } from '../../lib/ballots.ts'
import { recordVoteLocation } from '../../lib/warRoom.ts'
import type { Event } from '../../lib/data.ts'
import { reconnectFirestore } from '../../lib/firebase.ts'
import { reportError, reportSlow } from '../../lib/monitoring.ts'
import { useScreenTime } from '../../lib/useScreenTime.ts'
import { useTakingLong } from '../../lib/useTakingLong.ts'
import { useTimedWait } from '../../lib/useTimedWait.ts'
import {
  recordBallotOpened,
  recordReviewEdit,
  recordScreenTime,
  recordSendFailure,
  recordSent,
} from '../../lib/voterStats.ts'
import {
  atFromParams,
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
   * (`withFirstPlaces` narrows `cookies` to those), or choose their own from every cookie
   * in it (`choices`). Always last.
   */
  fromFirstPlaces?: boolean
  /** Every cookie voters can choose from with "Choose your own" (`withFirstPlaces`). */
  choices?: readonly PhotoCookie[]
}

/**
 * One category at a time → review → submit (PRD §7). The voter link opens straight on the
 * first category (owner, 2026-12-12: no start page). Each screen is its own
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
  useTimedWait(submitting, 'submit-ballot')
  const [reconnecting, setReconnecting] = useState(false)
  const reviewing = screen >= categories.length

  const placesFor = (category: VotableCategory): CategoryPlaces => placesIn(medals, category)
  // Only read once every category is complete (review and submit), so there are no gaps.
  const rankingFor = (category: VotableCategory): CategoryRanking =>
    placesFor(category).filter((id) => id !== null)

  /** Moves to another screen as a new history entry, so Back returns here. */
  function setScreen(next: number, fromReview = false) {
    const at = categories[next]?.id ?? REVIEW
    const state: BallotHistoryState = { depth: (history?.depth ?? 0) + 1, fromReview }
    setParams(paramsFor(at), { state, viewTransition: true })
  }

  /**
   * The ← Back button: the same as the phone's, if the previous screen is the ballot's.
   * The first category has none, unless it was opened from the review.
   */
  const canGoBack = screen > 0 || !!history?.fromReview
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
  const at = category?.id ?? REVIEW

  useEffect(() => {
    saveBallotDraft(event.id, uid, { medals, at })
  }, [event.id, uid, medals, at])

  // The Voting stats page (`lib/voterStats.ts`): visits, and time on each screen.
  useEffect(() => {
    recordBallotOpened(event.id, uid)
  }, [event.id, uid])
  useScreenTime(category?.id ?? REVIEW_SCREEN, (screen, ms) =>
    recordScreenTime(event.id, uid, screen, ms),
  )

  useEffect(() => {
    if (slow) reportSlow('submit-ballot')
  }, [slow])

  async function submit() {
    setSubmitting(true)
    setError(null)
    onSubmit?.()
    const ballot: BallotRankings = Object.fromEntries(categories.map((c) => [c.id, rankingFor(c)]))
    const sendStarted = performance.now()
    try {
      // Resolves once the server has it; the page then moves on to the thank-you screen
      // without waiting for the ballot listener, which a stalled connection can hold up.
      const rankings = await submitBallot(event.id, uid, ballot)
      recordSent(event.id, uid, {
        sendMs: performance.now() - sendStarted,
        bonusSkipped: categories.filter((c) => c.bonus && rankingFor(c).length === 0).length,
        // Best overall's own choice: a cookie that isn't one of their 1st places.
        choseOwn: categories.some(
          (c) =>
            c.fromFirstPlaces && rankingFor(c).some((id) => !firstPlaces(medals, c.id).has(id)),
        ),
      })
      clearBallotDraft(event.id, uid)
      // A pin on the admins' war room map; nothing waits for it.
      void recordVoteLocation(event.id)
      // The page then leaves the ballot's screens (`useLeaveBallotScreens`).
      onSent(rankings)
    } catch (e) {
      recordSendFailure(event.id, uid)
      const code = (e as { code?: string }).code
      // Voting closing first is expected; anything else is a vote the voter couldn't send.
      if (code !== 'permission-denied') reportError(e, 'submit-ballot')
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
          onEdit={(index) => {
            recordReviewEdit(event.id, uid)
            setScreen(index, true)
          }}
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
      onBack={canGoBack ? back : undefined}
      doneLabel={
        history?.fromReview || screen === categories.length - 1
          ? 'Review my votes'
          : 'Next category →'
      }
      onDone={done}
    />
  )
}
