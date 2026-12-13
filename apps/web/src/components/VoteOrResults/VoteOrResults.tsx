import { useState } from 'react'
import { Button } from '../Button/Button.tsx'
import { Card } from '../Card/Card.tsx'
import { ConfirmDialog } from '../ConfirmDialog/ConfirmDialog.tsx'

export interface VoteOrResultsProps {
  eventName: string
  onVote: () => void
  /** Called once the person has confirmed they won't be able to vote. */
  onSkipToResults: () => void
}

/**
 * Closing the warning takes its Back entry off with a `history.back()`, which would undo a
 * navigation made at the same moment. So close it first and carry on once that has landed.
 */
function afterDialogCloses(then: () => void) {
  let done = false
  const run = () => {
    if (done) return
    done = true
    window.removeEventListener('popstate', run)
    then()
  }
  window.addEventListener('popstate', run)
  window.setTimeout(run, 300)
}

/**
 * The vote link once results are open but voting isn't closed, for someone who hasn't
 * voted: they can vote, or go to the results, which locks them out of voting (after a warning).
 */
export function VoteOrResults({ eventName, onVote, onSkipToResults }: VoteOrResultsProps) {
  const [confirming, setConfirming] = useState(false)
  return (
    <Card tone="festive" className="space-y-4 text-center">
      <h1 className="text-3xl">{eventName}</h1>
      <p className="text-ink-muted">The results are in! Would you like to vote too?</p>
      <div className="grid gap-2">
        <Button size="lg" fullWidth onClick={onVote}>
          Vote
        </Button>
        <Button variant="secondary" size="lg" fullWidth onClick={() => setConfirming(true)}>
          Continue to results
        </Button>
      </div>
      <ConfirmDialog
        open={confirming}
        title="Skip voting?"
        confirmLabel="Continue to results"
        cancelLabel="Go back"
        onConfirm={() => {
          setConfirming(false)
          afterDialogCloses(onSkipToResults)
        }}
        onCancel={() => setConfirming(false)}
      >
        <p>Once you go to the results, you won’t be able to vote on this device.</p>
      </ConfirmDialog>
    </Card>
  )
}
