import { useId } from 'react'
import { BottomSheet } from '../BottomSheet/BottomSheet.tsx'
import type { PhotoCookie } from '../CookieImage/CookieImage.tsx'
import { CookieThumb } from '../CookieThumb/CookieThumb.tsx'

export interface CookieChooserProps {
  open: boolean
  onClose: () => void
  /** E.g. "Choose your own". */
  title: string
  /** A smaller line under the title, e.g. "Any cookie can be your Best overall." */
  subtitle?: string
  /** Every cookie to choose from, in display order. */
  cookies: readonly PhotoCookie[]
  /** The cookie chosen now, if any: it has a tick. */
  chosen: string | null
  onChoose: (cookieId: string) => void
}

/**
 * Every cookie as a big grid of photos in a pop-up, to choose one: Best overall's "Choose
 * your own" (owner, 2026-12-13). A tap chooses; the caller closes it. A `BottomSheet`, so
 * the ✕, a swipe down, the backdrop and Back close it without choosing.
 */
export function CookieChooser({
  open,
  onClose,
  title,
  subtitle,
  cookies,
  chosen,
  onChoose,
}: CookieChooserProps) {
  const titleId = useId()
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      wide
      header={
        <div className="pr-10">
          <h2 id={titleId} className="text-3xl text-primary">
            {title}
          </h2>
          {subtitle && <p className="font-bold text-ink-muted">{subtitle}</p>}
        </div>
      }
    >
      <ul className="grid grid-cols-3 gap-2.5 pt-1 sm:grid-cols-4 sm:gap-3">
        {cookies.map((cookie, index) => {
          const isChosen = cookie.id === chosen
          return (
            <li key={cookie.id}>
              <button
                type="button"
                aria-pressed={isChosen}
                aria-label={`Cookie ${index + 1}`}
                onClick={() => onChoose(cookie.id)}
                className={`relative block w-full rounded-control transition-shadow ${
                  isChosen ? 'ring-4 ring-primary' : 'hover:ring-3 hover:ring-border'
                }`}
              >
                <CookieThumb photo={cookie.photo} cookie={cookie} alt="" />
                {isChosen && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 grid size-8 place-items-center rounded-full bg-primary font-bold text-on-primary"
                  >
                    ✓
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
    </BottomSheet>
  )
}
