import {
  cookiesByCategory,
  isBonus,
  isFromFirstPlaces,
  stableShuffle,
  type BallotRankings,
} from '@cookie-voting/shared'
import { useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router'
import { Alert } from '../../components/Alert/Alert.tsx'
import { Card } from '../../components/Card/Card.tsx'
import { VoteOrResults } from '../../components/VoteOrResults/VoteOrResults.tsx'
import { PageLoading } from '../../components/PageLoading/PageLoading.tsx'
import { useVoter } from '../../lib/auth.ts'
import { loadBallotDraft } from '../../lib/ballotDraft.ts'
import { useBallot, useCategories, useEvent, useEventPlates } from '../../lib/data.ts'
import { hasSkippedVoting, skipVoting } from '../../lib/skippedVoting.ts'
import { recordChoseResults } from '../../lib/voterStats.ts'
import { useWarRoomVisit } from '../../lib/warRoom.ts'
import { BallotFlow, type VotableCategory } from './BallotFlow.tsx'
import { cameFromResults } from './fromResults.ts'
import { useLeaveBallotScreens } from './useLeaveBallotScreens.ts'
import { WaitingRoom } from './WaitingRoom.tsx'

/**
 * The voter link (PRD §7). Signs the voter in anonymously, then shows the ballot, or
 * the waiting room once they've voted (where they can change a category), which moves
 * on to the results by itself. Someone who votes after results open lands on the
 * waiting room's thank-you and picks first, with a button to the results; anyone else
 * who has voted goes straight to the results. Once voting is closed, everyone does.
 */
export function VoterEventPage() {
  const { eventId = '' } = useParams()
  const location = useLocation()
  const event = useEvent(eventId)
  const voter = useVoter()
  const uid = voter.status === 'ready' ? voter.data.uid : null
  const ballot = useBallot(eventId, uid)
  // Shows this page in the admins' war room (Voting now, a "here now" dot).
  useWarRoomVisit(eventId, uid !== null)
  const categories = useCategories(eventId)
  const plates = useEventPlates(eventId, categories)
  // Set when this visit sends a ballot after results opened, so that late voter sees
  // their picks before the results. Earlier voters still move on to the results by themselves.
  const [votedLate, setVotedLate] = useState(false)
  // The ballot this visit sent, once the server has it. The page moves on with it rather
  // than waiting for the ballot listener, which a stalled connection on a phone can hold up.
  const [sent, setSent] = useState<BallotRankings | null>(null)
  // Chose "Vote" on the landing page (or came from the results' Vote now link).
  const [chosenToVote, setChosenToVote] = useState(() => cameFromResults(location.state))
  const [skipped, setSkipped] = useState(false)
  const leavingBallot = useLeaveBallotScreens(
    ballot.status === 'ready' && (ballot.data !== null || sent !== null),
  )

  if (event.status === 'error' || voter.status === 'error' || plates.status === 'error') {
    return (
      <Alert tone="danger" title="Something went wrong">
        We couldn't load this event. Check your connection and try again.
      </Alert>
    )
  }
  if (event.status === 'ready' && event.data === null) {
    return (
      <Alert tone="warning" title="Event not found">
        There's no event at <code>{eventId}</code>. Check the link you were given.
      </Alert>
    )
  }
  if (
    event.status !== 'ready' ||
    categories.status !== 'ready' ||
    plates.status !== 'ready' ||
    ballot.status !== 'ready'
  ) {
    // A ballot read can fail only if signing in failed; treat it as still loading.
    return <PageLoading label="Loading the event" />
  }
  const current = event.data!
  // Each voter sees the cookies in their own order, so no cookie gains from going first.
  // It's the same order every visit (seeded by the voter's id), so cookies don't move
  // on reload or when changing a category from the waiting room.
  // A category's cookies can come from several photos; one with none isn't voted in.
  const byCategory = cookiesByCategory(plates.data, categories.data)
  const votable: VotableCategory[] = categories.data.flatMap((category) => {
    const { id, name } = category
    const cookies = byCategory.get(id) ?? []
    if (cookies.length === 0) return []
    const shuffled = stableShuffle(cookies, `${uid}:${id}`, (k) => k.id)
    return [
      {
        id,
        name,
        cookies: shuffled,
        ...(isBonus(category) && { bonus: true }),
        ...(isFromFirstPlaces(category) && { fromFirstPlaces: true }),
      },
    ]
  })

  const saved = ballot.data ?? (sent && { rankings: sent })
  const skippedVoting = skipped || (uid !== null && hasSkippedVoting(eventId, uid))
  // Told they can't vote once they go to the results, and went: the link is the results.
  if (!saved && skippedVoting && current.status === 'results') {
    return <Navigate to="results" replace />
  }
  // Once voting has closed for good, the link is the results, voted or not (owner, 2026-12-11).
  // Results open earlier: voters who have voted go there, unless they just voted late.
  if (current.status === 'closed' || (saved && current.status === 'results' && !votedLate)) {
    if (leavingBallot) return <PageLoading label="Loading the event" />
    // Came from the results to vote: step back to them, so Back from there leaves them
    // rather than coming here to be sent on again (`fromResults.ts`).
    return cameFromResults(location.state) ? <StepBack /> : <Navigate to="results" replace />
  }
  if (saved) {
    return <WaitingRoom event={current} categories={votable} ballot={saved} uid={uid!} />
  }

  if (current.status === 'setup') {
    // Someone part-way through when an admin closes voting gets their picks back after.
    const started = loadBallotDraft(eventId, uid!) !== null
    return (
      <Card className="space-y-2 text-center">
        <h1 className="text-3xl">{current.name}</h1>
        <p className="text-ink-muted">
          {started
            ? 'The organisers have paused voting for a moment. Your picks so far are saved, and this page carries on by itself when voting opens again.'
            : "Voting isn't open yet. This page updates by itself when it opens."}
        </p>
      </Card>
    )
  }

  if (votable.length === 0) {
    return (
      <Alert tone="warning" title="Nothing to vote on yet">
        This event has no cookies yet. Check back soon.
      </Alert>
    )
  }
  // Results are open but voting isn't closed: someone who hasn't voted picks between
  // voting and the results (owner, 2026-12-13). Coming from the results' Vote now link
  // already was that choice.
  if (current.status === 'results' && !chosenToVote) {
    return (
      <VoteOrResults
        eventName={current.name}
        onVote={() => setChosenToVote(true)}
        onSkipToResults={() => {
          skipVoting(eventId, uid!)
          recordChoseResults(eventId, uid!)
          setSkipped(true)
        }}
      />
    )
  }
  return (
    <BallotFlow
      event={current}
      categories={votable}
      uid={uid!}
      onSubmit={() => setVotedLate(current.status === 'results')}
      onSent={setSent}
    />
  )
}

/** Goes back one history entry, once (strict mode runs effects twice). */
function StepBack() {
  const navigate = useNavigate()
  const done = useRef(false)
  useEffect(() => {
    if (done.current) return
    done.current = true
    void navigate(-1)
  }, [navigate])
  return <PageLoading label="Loading the event" />
}
