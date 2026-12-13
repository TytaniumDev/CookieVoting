import type { WhoMadeWhat as WhoMadeWhatData } from '@cookie-voting/shared'
import { useId } from 'react'
import { Card } from '../Card/Card.tsx'
import type { PhotoCookie } from '../CookieImage/CookieImage.tsx'
import { CookieThumb } from '../CookieThumb/CookieThumb.tsx'
import { StandingRow } from '../StandingRow/StandingRow.tsx'
import { bakersWithCookies, type WhoMadeWhatCategory } from './bakersWithCookies.ts'

export interface WhoMadeWhatProps {
  /** Categories as the voter saw them; bonus ones are left out (their cookies repeat). */
  categories: readonly WhoMadeWhatCategory[]
  whoMadeWhat: WhoMadeWhatData
}

const MAX_STACK = 3
const cookiesText = (n: number) => `${n} ${n === 1 ? 'cookie' : 'cookies'}`

const thumb = (cookie: PhotoCookie) => (
  <CookieThumb photo={cookie.photo} cookie={cookie} alt="" round className="w-14 shrink-0" />
)

/**
 * The results page's All results without any votes (owner, 2026-12-13): a Bakers card
 * with each baker's cookies, then each category's cookies with who made them. Shown from
 * the waiting page, so people can see who made what before results open.
 */
export function WhoMadeWhat({ categories, whoMadeWhat }: WhoMadeWhatProps) {
  const bakersId = useId()
  const bakers = bakersWithCookies(categories, whoMadeWhat)
  return (
    <div className="space-y-4">
      <Card tone="festive">
        <section aria-labelledby={bakersId}>
          <h2 id={bakersId} className="text-2xl">
            Bakers
          </h2>
          {bakers.length === 0 ? (
            <p className="text-ink-muted">No bakers yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {bakers.map((baker) => (
                <StandingRow
                  key={baker.bakerId}
                  title={baker.name}
                  subtitle={cookiesText(baker.cookies.length)}
                  image={
                    // Up to three of their cookies, overlapping, in a fixed width so the
                    // names line up; the count says how many in all.
                    <span className="flex w-[5.75rem] shrink-0 -space-x-5">
                      {baker.cookies.slice(0, MAX_STACK).map(({ cookie }) => (
                        <CookieThumb
                          key={cookie.id}
                          photo={cookie.photo}
                          cookie={cookie}
                          alt=""
                          round
                          className="w-11 shrink-0 rounded-full ring-2 ring-surface"
                        />
                      ))}
                    </span>
                  }
                />
              ))}
            </ul>
          )}
        </section>
      </Card>
      {/* Wide screens fill the column with two categories side by side. */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {categories
          .filter((category) => !category.bonus)
          .map((category) => (
            <CategoryMakers key={category.id} category={category} whoMadeWhat={whoMadeWhat} />
          ))}
      </div>
    </div>
  )
}

function CategoryMakers({
  category,
  whoMadeWhat: { bakers, cookieBakers },
}: {
  category: WhoMadeWhatCategory
  whoMadeWhat: WhoMadeWhatData
}) {
  const headingId = useId()
  return (
    <Card>
      <section aria-labelledby={headingId}>
        <h2 id={headingId} className="text-2xl">
          {category.name}
        </h2>
        {category.cookies.length === 0 ? (
          <p className="text-ink-muted">No cookies in this category.</p>
        ) : (
          <ul className="divide-y divide-border">
            {category.cookies.map((cookie) => {
              const bakerId = cookieBakers[cookie.id]
              const name = bakerId === undefined ? undefined : bakers[bakerId]
              return (
                <StandingRow key={cookie.id} title={name ?? 'No baker'} image={thumb(cookie)} />
              )
            })}
          </ul>
        )}
      </section>
    </Card>
  )
}
