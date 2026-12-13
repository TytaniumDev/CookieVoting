import { allPlacesGiven, awardPlace, type CategoryPlaces } from '@cookie-voting/shared'
import { useState, type ReactNode } from 'react'
import { buzz } from '../../lib/haptics.ts'
import { Confetti } from '../Confetti/Confetti.tsx'
import { CookieChooser } from '../CookieChooser/CookieChooser.tsx'
import type { PhotoCookie } from '../CookieImage/CookieImage.tsx'
import { CookieCarousel } from '../CookieCarousel/CookieCarousel.tsx'
import { CookieStrip } from '../CookieStrip/CookieStrip.tsx'
import { MedalButtons } from '../MedalButtons/MedalButtons.tsx'

export interface CategoryBallotProps {
  /** In display order. Screen readers number them 1…n; no number is shown. */
  cookies: readonly PhotoCookie[]
  /** The voter's medals so far (`emptyPlaces` to start). */
  places: CategoryPlaces
  onChange: (places: CategoryPlaces) => void
  /**
   * Every cookie the voter may choose from, when it's more than `cookies` (Best overall):
   * the row starts with "Choose your own", which shows them all in a big grid. Choosing one
   * gives it 1st place and shows it (owner, 2026-12-13). The parent then adds it to `cookies`.
   */
  choices?: readonly PhotoCookie[]
  /** Under "Choose your own" in its pop-up, e.g. "Any cookie can be your Best overall." */
  choicesHint?: string
  /** Shown beside the medal buttons on wide screens and under them on phones, e.g. Next. */
  footer?: ReactNode
  className?: string
}

/**
 * One category's cookies to give medals to, one cookie at a time and as big as fits:
 * the plate's cookies in a row, the cookie on screen, then a button per medal. Meant for
 * a brand-coloured backdrop. Give it a height; the photo takes what the rest leaves.
 * Confetti falls when the last medal is given.
 */
export function CategoryBallot({
  cookies,
  places,
  onChange,
  choices,
  choicesHint,
  footer,
  className = '',
}: CategoryBallotProps) {
  // Kept by id, so the cookie on screen stays put when `cookies` changes around it (a
  // cookie chosen in Best overall comes and goes), or comes into view once it's added.
  const [currentId, setCurrentId] = useState(cookies[0]?.id)
  const [celebrations, setCelebrations] = useState(0)
  const [choosing, setChoosing] = useState(false)
  // Admins can delete cookies while people vote: then it's back to the first.
  const shown = Math.max(
    0,
    cookies.findIndex((c) => c.id === currentId),
  )
  const cookie = cookies[shown]
  const setCurrent = (index: number) => setCurrentId(cookies[index]?.id)
  if (!cookie) return null
  const numberOf = (id: string | null) =>
    id === null ? null : cookies.findIndex((c) => c.id === id) + 1 || null

  function award(cookieId: string, place: number) {
    const next = awardPlace(places, cookieId, place)
    buzz()
    if (!allPlacesGiven(places) && allPlacesGiven(next)) setCelebrations((n) => n + 1)
    onChange(next)
  }

  function choose(cookieId: string) {
    setChoosing(false)
    setCurrentId(cookieId)
    // Choosing the cookie that already has 1st keeps it, rather than taking it back.
    if (places[0] !== cookieId) award(cookieId, 1)
  }

  return (
    <div className={`flex flex-col gap-3 ${className}`}>
      <CookieStrip
        cookies={cookies}
        places={places}
        current={shown}
        onSelect={setCurrent}
        start={
          choices && (
            <button
              type="button"
              onClick={() => setChoosing(true)}
              className="grid h-13 min-w-13 place-content-center rounded-control bg-surface px-2 text-xs leading-tight font-extrabold text-primary ring-2 ring-primary-hover sm:h-15 sm:text-sm"
            >
              <span aria-hidden="true" className="text-lg leading-none">
                ＋
              </span>
              Choose
              <br />
              your own
            </button>
          )
        }
      />
      <CookieCarousel
        cookies={cookies}
        places={places}
        current={shown}
        onCurrentChange={setCurrent}
        className="min-h-0 flex-1"
      />
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_18rem]">
        <MedalButtons
          current={shown + 1}
          holders={places.map(numberOf)}
          onAward={(place) => award(cookie.id, place)}
        />
        {footer}
      </div>
      {choices && (
        <CookieChooser
          open={choosing}
          onClose={() => setChoosing(false)}
          title="Choose your own"
          subtitle={choicesHint}
          cookies={choices}
          chosen={places[0] ?? null}
          onChoose={choose}
        />
      )}
      {celebrations > 0 && <Confetti key={celebrations} count={40} />}
    </div>
  )
}
