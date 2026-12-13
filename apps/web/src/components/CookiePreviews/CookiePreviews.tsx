import type { Cookie, PlatePhoto } from '@cookie-voting/shared'
import { CookieThumb } from '../CookieThumb/CookieThumb.tsx'

export interface CookiePreviewsProps {
  photo: Pick<PlatePhoto, 'url' | 'width' | 'height'>
  /** The photo's cookies, in reading order (the order of their boxes' numbers). */
  cookies: readonly Cookie[]
  /** A caption under each cookie by id, e.g. "Ann · Stars"; none when missing or ''. */
  captions?: Readonly<Record<string, string>>
  className?: string
}

/**
 * Each boxed cookie cut out of the photo exactly as voters will see it, so the admin can
 * spot a box that cuts a cookie off. Beside the photo on wide screens: a column as tall
 * as the photo (its parent must stretch it) that scrolls when the cookies don't fit. On
 * phones it's a row under the photo that, like `Stepper`, scrolls sideways, edge to
 * edge, only when it doesn't fit. Nothing shows until a cookie is boxed.
 */
export function CookiePreviews({ photo, cookies, captions, className = '' }: CookiePreviewsProps) {
  if (cookies.length === 0) return null
  return (
    <section aria-label="Cookies as voters see them" className={`relative ${className}`}>
      <div className="flex flex-col gap-1 lg:absolute lg:inset-0">
        <h3 className="text-xs font-bold text-ink-muted">Voters see</h3>
        {/* Focusable, so a keyboard can scroll it too. */}
        <div
          tabIndex={0}
          className="-mx-(--gutter) overflow-x-auto overflow-y-hidden px-(--gutter) lg:mx-0 lg:min-h-0 lg:flex-1 lg:overflow-x-hidden lg:overflow-y-auto lg:px-0"
        >
          <ul className="flex w-max gap-2 lg:w-auto lg:flex-col lg:gap-3">
            {cookies.map((cookie, index) => {
              const caption = captions?.[cookie.id]
              return (
                <li key={cookie.id} className="w-16 lg:w-full">
                  <CookieThumb photo={photo} cookie={cookie} alt={`Cookie ${index + 1}`} />
                  {caption && (
                    <p className="mt-0.5 truncate text-center text-xs text-ink-muted">{caption}</p>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </section>
  )
}
