import { useId } from 'react'
import { BottomSheet } from '../BottomSheet/BottomSheet.tsx'
import type { PhotoCookie } from '../CookieImage/CookieImage.tsx'
import { CookieThumb } from '../CookieThumb/CookieThumb.tsx'

export interface CookiePhotosProps {
  /** Shown while set; `null` closes it. */
  photos: {
    /** E.g. the baker's name. */
    title: string
    /** A smaller line under the title, e.g. "3 cookies" or the category. */
    subtitle?: string
    /** Each cookie with a caption under it, e.g. its category; '' for none. */
    cookies: readonly { cookie: PhotoCookie; caption: string }[]
  } | null
  onClose: () => void
}

/**
 * One or more cookies as big as the pop-up allows (owner, 2026-12-13), e.g. every cookie
 * a baker made in "Who made what". A `BottomSheet`, so the ✕, a swipe down, the backdrop
 * and Back close it; the title stays put while the photos scroll.
 */
export function CookiePhotos({ photos, onClose }: CookiePhotosProps) {
  const titleId = useId()
  return (
    <BottomSheet
      open={photos !== null}
      onClose={onClose}
      labelledBy={titleId}
      header={
        photos && (
          <div className="pr-10">
            <h2 id={titleId} className="truncate text-3xl text-primary">
              {photos.title}
            </h2>
            {photos.subtitle && <p className="font-bold text-ink-muted">{photos.subtitle}</p>}
          </div>
        )
      }
    >
      {photos && (
        <ul className="grid gap-4">
          {photos.cookies.map(({ cookie, caption }) => (
            <li key={cookie.id} className="grid gap-1.5">
              <CookieThumb
                photo={cookie.photo}
                cookie={cookie}
                alt={caption ? `${photos.title}'s ${caption} cookie` : `${photos.title}'s cookie`}
                className="w-full"
              />
              {caption && <p className="text-center font-bold">{caption}</p>}
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  )
}
