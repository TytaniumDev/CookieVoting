import { Link } from 'react-router'
import { Button } from '../../../components/Button/Button.tsx'
import { buttonClasses } from '../../../components/Button/buttonClasses.ts'
import { Card } from '../../../components/Card/Card.tsx'
import type { Event } from '../../../lib/data.ts'
import { StageControl } from '../StageControl.tsx'
import { useStatusChange } from '../useStatusChange.tsx'

const summaries = {
  voting:
    'Results are hidden. When everyone has voted, slide to Results open. Late voters can still vote until you slide to Voting closed.',
  results: 'Results are open: everyone with the voting link sees them. Voting is still open.',
  closed:
    'Results are open and voting is closed, so the voting link goes straight to them. To hide the results, reopen voting first.',
} as const

/**
 * Opening (or hiding) the results with the same stage slider as the Voting step; voting
 * carries on until it's closed. Before voting opens, a plain button can show results
 * from the ballots already in.
 */
export function ResultsStep({ event }: { event: Event }) {
  const status = useStatusChange(event.id, event.status)

  return (
    <Card className="space-y-4">
      <h2 className="text-2xl">Results</h2>
      {event.status === 'setup' ? (
        <>
          <p className="text-ink-muted">
            Voting isn&apos;t open yet. Results show the winners from the ballots already in.
          </p>
          <Button
            variant="secondary"
            onClick={() => status.change('results')}
            loading={status.busy}
          >
            Open results
          </Button>
          {status.dialog}
        </>
      ) : (
        <>
          <p className={event.status === 'voting' ? 'text-ink-muted' : ''}>
            {summaries[event.status]}
          </p>
          <StageControl event={event} />
          {event.status !== 'voting' && (
            <Link to={`/event/${event.id}/results`} className={buttonClasses()}>
              See results
            </Link>
          )}
        </>
      )}
    </Card>
  )
}
