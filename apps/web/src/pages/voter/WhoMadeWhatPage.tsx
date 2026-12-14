import { AppBarTitle } from '../../app/AppBarSlot.tsx'
import { Alert } from '../../components/Alert/Alert.tsx'
import { Card } from '../../components/Card/Card.tsx'
import { Spinner } from '../../components/Spinner/Spinner.tsx'
import { WhoMadeWhat } from '../../components/WhoMadeWhat/WhoMadeWhat.tsx'
import type { WhoMadeWhatCategory } from '../../components/WhoMadeWhat/bakersWithCookies.ts'
import { useWhoMadeWhat } from '../../lib/data.ts'
import { FESTIVE_BOTTOM } from './festiveScreen.ts'

/**
 * "See who made what" from the waiting page: the results page's All results without the
 * votes, on the same festive cranberry page. Only listens while it's on screen. The voter
 * has locked their picks before getting here; rules refuse the read otherwise.
 */
export function WhoMadeWhatPage({
  eventId,
  eventName,
  categories,
  onBack,
}: {
  eventId: string
  eventName: string
  categories: readonly WhoMadeWhatCategory[]
  onBack: () => void
}) {
  const whoMadeWhat = useWhoMadeWhat(eventId)
  return (
    // `data-festive` turns the page cranberry, with snow (AppLayout).
    <section
      data-festive
      aria-labelledby="who-made-what-heading"
      className={`flex flex-col gap-3 ${FESTIVE_BOTTOM} text-on-primary [&_:focus-visible]:outline-focus-inverse`}
    >
      <AppBarTitle>{eventName}</AppBarTitle>
      <div className="flex items-end gap-3">
        <h1 id="who-made-what-heading" className="min-w-0 text-3xl sm:text-4xl">
          Who made what
        </h1>
        <button
          type="button"
          onClick={onBack}
          className="ml-auto min-h-11 min-w-11 shrink-0 rounded-control px-3 font-display font-semibold hover:bg-primary-hover"
        >
          <span aria-hidden="true">←</span> Back
        </button>
      </div>
      <div className="text-ink">
        {whoMadeWhat.status === 'error' ? (
          <Alert tone="danger" title="Something went wrong">
            We couldn't load the artists. Check your connection and try again.
          </Alert>
        ) : whoMadeWhat.status === 'loading' ? (
          <Card>
            <Spinner layout="section" label="Loading the artists" />
          </Card>
        ) : whoMadeWhat.data === null ? (
          // Events from before this feature get the list with their next vote.
          <Card className="text-center">
            <p className="text-ink-muted">The artists aren't listed yet. Check back in a moment.</p>
          </Card>
        ) : (
          <WhoMadeWhat categories={categories} whoMadeWhat={whoMadeWhat.data} />
        )}
      </div>
    </section>
  )
}
