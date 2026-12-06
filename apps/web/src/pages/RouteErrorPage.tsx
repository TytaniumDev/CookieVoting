import { useEffect, useState } from 'react'
import { useRouteError } from 'react-router'
import { Button } from '../components/Button/Button.tsx'
import { Card } from '../components/Card/Card.tsx'
import { Spinner } from '../components/Spinner/Spinner.tsx'
import { reportError } from '../lib/monitoring.ts'
import { isChunkLoadError, isReloading, reloadOnce } from '../lib/staleChunk.ts'

/** Shown when a page fails to load or render, in place of the router's developer error screen. */
export function RouteErrorPage() {
  const error = useRouteError()
  // A page's code went missing in a deploy (or a reload for one has started): load the new
  // build instead of showing an error. Decided once, before the first paint, so the error
  // card never flashes; reloadOnce stops a loop if the new build fails too.
  const [reloading] = useState(() => isReloading() || (isChunkLoadError(error) && reloadOnce()))
  useEffect(() => {
    if (reloading) return
    console.error(error)
    reportError(error, 'Page failed')
  }, [error, reloading])

  if (reloading) return <Spinner layout="screen" label="Loading" />

  return (
    <Card className="mx-auto max-w-readable space-y-3 text-center">
      <p className="text-5xl" aria-hidden="true">
        🍪
      </p>
      <h1 className="text-3xl">Oh, crumbs!</h1>
      <p className="text-ink-muted">
        {isChunkLoadError(error)
          ? "This page didn't load. Check your connection, then try again."
          : 'Something went wrong showing this page. Reloading usually fixes it.'}
      </p>
      <Button variant="secondary" onClick={() => window.location.reload()}>
        Try again
      </Button>
    </Card>
  )
}
