import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { atFromParams, type BallotHistoryState } from './ballotScreen.ts'

/**
 * Once the voter's ballot is in, the ballot's screens (`?category=`, `?step=review`) are
 * done with. Leaves the one in the address, whether just sent or reached later with
 * Forward: steps back past the ballot's history entries (`BallotFlow`), so Back from the
 * thank-you leaves the event instead of revisiting each category. A screen opened from a
 * link, with no entries before it, is just dropped from the address. Returns whether
 * it's leaving one.
 */
export function useLeaveBallotScreens(voted: boolean): boolean {
  const location = useLocation()
  const navigate = useNavigate()
  const leaving = voted && atFromParams(new URLSearchParams(location.search)) !== null
  // Once per entry: strict mode runs effects twice, and going back takes a moment.
  const left = useRef<string | null>(null)

  useEffect(() => {
    if (!leaving || left.current === location.key) return
    left.current = location.key
    const depth = (location.state as BallotHistoryState | null)?.depth
    if (depth) void navigate(-depth)
    else void navigate({ search: '' }, { replace: true })
  }, [leaving, location, navigate])

  return leaving
}
