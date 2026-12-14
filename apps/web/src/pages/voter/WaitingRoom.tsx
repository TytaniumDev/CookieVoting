import {
  areResultsOpen,
  type BallotRankings,
  type CategoryPlaces,
  type CategoryRanking,
} from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { Alert } from '../../components/Alert/Alert.tsx'
import { buttonClasses } from '../../components/Button/buttonClasses.ts'
import { Card } from '../../components/Card/Card.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog/ConfirmDialog.tsx'
import { PicksSummary } from '../../components/PicksSummary/PicksSummary.tsx'
import { SlowNotice } from '../../components/SlowNotice/SlowNotice.tsx'
import {
  WAITING_SCENES,
  WaitingScene,
  type WaitingSceneName,
} from '../../components/WaitingScene/WaitingScene.tsx'
import { lockBallot, updateBallotCategory } from '../../lib/ballots.ts'
import type { Event } from '../../lib/data.ts'
import { reconnectFirestore } from '../../lib/firebase.ts'
import { reportError, reportSlow } from '../../lib/monitoring.ts'
import { useTakingLong } from '../../lib/useTakingLong.ts'
import { useTimedWait } from '../../lib/useTimedWait.ts'
import { recordChangeAfterSending } from '../../lib/voterStats.ts'
import type { VotableCategory } from './BallotFlow.tsx'
import { CategoryStep } from './CategoryStep.tsx'
import { placesIn, withFirstPlaces } from './ballotScreen.ts'
import { cameFromResults } from './fromResults.ts'
import { WhoMadeWhatPage } from './WhoMadeWhatPage.tsx'

const COPY: Record<WaitingSceneName, { title: string; text: string }> = {
  snowman: {
    title: 'Thanks for voting!',
    text: '',
  },
  globe: {
    title: 'Thanks for voting!',
    text: '',
  },
  oven: {
    title: 'Thanks for voting!',
    text: '',
  },
}

/**
 * After voting, until results open (VoterEventPage then moves on to them): one of the
 * festive scenes, picked afresh on each visit, and the voter's picks. Tapping a category
 * opens it (`?edit=<categoryId>`, so the phone's back button closes it) to change and
 * save, then comes back here.
 *
 * A late voter, who votes once results are already open, lands here too (owner decision
 * 2026-10-15): the same thanks and their picks, read-only, with a View results button.
 * While an admin has voting closed, the picks are read-only too and the page says so.
 *
 * Before results open, "See who made what" (`?who`) lists every cookie's baker without
 * votes (owner, 2026-12-13). Seeing it locks the voter's picks, after a warning, so
 * nobody changes a vote once they know whose cookie is whose.
 */
export function WaitingRoom({
  event,
  categories: allCategories,
  ballot,
  uid,
}: {
  event: Event
  categories: readonly VotableCategory[]
  ballot: { rankings: BallotRankings; lockedAt?: unknown }
  uid: string
}) {
  const [scene] = useState(
    () => WAITING_SCENES[Math.floor(Math.random() * WAITING_SCENES.length)] ?? 'snowman',
  )
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [draft, setDraft] = useState<{ categoryId: string; places: CategoryPlaces } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Changes the server has accepted this visit. The ballot listener reports them only once
  // its own connection catches up, which a stalled connection on a phone can hold up.
  const [savedEdits, setSavedEdits] = useState<Record<string, CategoryRanking>>({})
  const rankings: BallotRankings = { ...ballot.rankings, ...savedEdits }
  // Best overall offers the cookies the voter has 1st now, changes included.
  const categories = withFirstPlaces(allCategories, rankings)
  const [slow, restartWait] = useTakingLong(saving)
  useTimedWait(saving, 'save-category')
  const [reconnecting, setReconnecting] = useState(false)
  // Locked this visit: the ballot listener reports it once its connection catches up.
  const [lockedNow, setLockedNow] = useState(false)
  const locked = lockedNow || ballot.lockedAt != null
  const [confirmingLock, setConfirmingLock] = useState(false)
  const [locking, setLocking] = useState(false)
  const [lockError, setLockError] = useState<string | null>(null)

  // Arriving from the ballot's review screen keeps its scroll position, so the thanks
  // would start off screen and sending would look like it did nothing (COOKIE-VOTING-4).
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [])

  useEffect(() => {
    if (slow) reportSlow('save-category')
  }, [slow])

  const resultsOpen = areResultsOpen(event.status)
  // Picks can change only while voting is open (the rules deny it once results open, or
  // while an admin has closed voting to fix something).
  const canEdit = event.status === 'voting' && !locked
  const editing = canEdit ? categories.find((c) => c.id === params.get('edit')) : undefined
  const showingWho = locked && !resultsOpen && params.has('who')

  function open(categoryId: string) {
    setDraft(null)
    setError(null)
    setParams({ edit: categoryId }, { state: { fromWaitingRoom: true } })
    window.scrollTo({ top: 0 })
  }

  function openWho() {
    setParams({ who: '' }, { state: { fromWaitingRoom: true } })
    window.scrollTo({ top: 0 })
  }

  async function lockAndOpenWho() {
    setLocking(true)
    setLockError(null)
    try {
      await lockBallot(event.id, uid)
      setLockedNow(true)
      setConfirmingLock(false)
      openWho()
    } catch (e) {
      reportError(e, 'lock-ballot')
      setLockError('Your picks couldn’t be locked. Check your connection and try again.')
    } finally {
      setLocking(false)
    }
  }

  function close() {
    setDraft(null)
    // Opened from here: step back, so the back button doesn't reopen it.
    if ((location.state as { fromWaitingRoom?: boolean } | null)?.fromWaitingRoom) {
      void navigate(-1)
    } else {
      setParams({}, { replace: true })
    }
    window.scrollTo({ top: 0 })
  }

  async function save(category: VotableCategory, places: CategoryPlaces) {
    setSaving(true)
    setError(null)
    const ranking = places.filter((id) => id !== null)
    try {
      await updateBallotCategory(event.id, uid, category.id, ranking)
      recordChangeAfterSending(event.id, uid)
      setSavedEdits((edits) => ({ ...edits, [category.id]: ranking }))
      close()
    } catch (e) {
      const code = (e as { code?: string }).code
      // Voting closing first is expected; anything else is a change that didn't save.
      if (code !== 'permission-denied') reportError(e, 'save-category')
      setError(
        code === 'permission-denied'
          ? 'Voting has closed, so your picks can’t be changed now.'
          : 'Your change didn’t save. Check your connection and try again.',
      )
    } finally {
      setSaving(false)
    }
  }

  // The change stays queued while Firestore reconnects, and is resent on the new connection.
  async function reconnect() {
    setReconnecting(true)
    try {
      await reconnectFirestore()
    } finally {
      setReconnecting(false)
      restartWait()
    }
  }

  if (editing) {
    const places = draft?.categoryId === editing.id ? draft.places : placesIn(rankings, editing)
    return (
      <div className="space-y-3">
        {error && (
          <Alert tone="danger" title="Not saved">
            {error}
          </Alert>
        )}
        {slow && (
          <SlowNotice
            title="Still saving your change"
            onRetry={() => void reconnect()}
            retrying={reconnecting}
          >
            This is taking longer than it should. Check your connection, then try again.
          </SlowNotice>
        )}
        <CategoryStep
          eventName={event.name}
          eyebrow="Change your picks"
          category={editing}
          places={places}
          onChange={(next) => setDraft({ categoryId: editing.id, places: next })}
          onBack={close}
          doneLabel="Save my picks"
          onDone={() => void save(editing, places)}
          busy={saving}
        />
      </div>
    )
  }

  if (showingWho) {
    return (
      <WhoMadeWhatPage
        eventId={event.id}
        eventName={event.name}
        categories={categories}
        onBack={close}
      />
    )
  }

  const copy = COPY[scene]
  return (
    <div className="space-y-4">
      <Card tone="festive" flush>
        <WaitingScene scene={scene} className="h-72 sm:h-90" />
        <div className="space-y-1 px-5 pt-4 pb-5 text-center sm:px-8 sm:pt-6 sm:pb-7">
          {resultsOpen ? (
            <>
              <h1 className="text-3xl sm:text-4xl">Thanks for voting!</h1>
              <p className="text-ink-muted">Your votes are in, and so are the results.</p>
              <Link
                to="results"
                viewTransition
                onClick={(e) => {
                  // Came from the results to vote: go back to them (see `fromResults.ts`).
                  if (!cameFromResults(location.state)) return
                  e.preventDefault()
                  void navigate(-1)
                }}
                className={`mt-3 ${buttonClasses({ size: 'lg', fullWidth: true })}`}
              >
                View results
              </Link>
            </>
          ) : event.status !== 'voting' ? (
            <>
              <h1 className="text-3xl sm:text-4xl">Your votes are in</h1>
              <p className="text-ink-muted">
                The organisers have paused voting for a moment. This page updates by itself, so you
                can leave it open.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-3xl sm:text-4xl">{copy.title}</h1>
              <p className="text-ink-muted">
                {copy.text} The results will show here once voting ends. Check back soon!
              </p>
            </>
          )}
        </div>
      </Card>
      {!resultsOpen && (
        <button
          type="button"
          onClick={() => (locked ? openWho() : setConfirmingLock(true))}
          className={buttonClasses({ variant: 'secondary', size: 'lg', fullWidth: true })}
        >
          See who made what
        </button>
      )}
      <PicksSummary
        categories={categories}
        rankings={rankings}
        onEdit={canEdit ? open : undefined}
        note={locked && !resultsOpen ? 'Locked in, since you’ve seen who made what.' : undefined}
      />
      <ConfirmDialog
        open={confirmingLock}
        title="Lock in your picks?"
        confirmLabel="Lock my picks"
        cancelLabel="Not yet"
        busy={locking}
        onConfirm={() => void lockAndOpenWho()}
        onCancel={() => {
          setConfirmingLock(false)
          setLockError(null)
        }}
      >
        <p>
          To keep the voting fair, seeing who made each cookie locks your picks. You won’t be able
          to change them after.
        </p>
        {lockError && <p className="mt-2 font-semibold text-danger">{lockError}</p>}
      </ConfirmDialog>
    </div>
  )
}
