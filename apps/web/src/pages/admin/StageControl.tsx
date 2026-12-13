import { canChangeStatus, type EventStatus } from '@cookie-voting/shared'
import { StageSlider } from '../../components/StageSlider/StageSlider.tsx'
import type { Event } from '../../lib/data.ts'
import { useStatusChange } from './useStatusChange.tsx'

type LiveStatus = Exclude<EventStatus, 'setup'>

const STAGES: readonly { id: LiveStatus; label: string }[] = [
  { id: 'voting', label: 'Voting open' },
  { id: 'results', label: 'Results open' },
  { id: 'closed', label: 'Voting closed' },
]

/**
 * Moves a live event between voting, results and closed with a slider that has to be
 * dragged, then confirmed (Tyler, 2026-12-13: buttons were too easy to press by
 * accident). The handle waits on the new stage while the confirmation is up.
 */
export function StageControl({ event, className }: { event: Event; className?: string }) {
  const status = useStatusChange(event.id, event.status)
  if (event.status === 'setup') return null
  const value = status.pending && status.pending !== 'setup' ? status.pending : event.status
  return (
    <>
      <StageSlider
        label="Event stage"
        stops={STAGES.map((stage) => ({
          ...stage,
          allowed: stage.id === event.status || canChangeStatus(event.status, stage.id),
        }))}
        value={value}
        onChange={status.change}
        disabled={status.busy}
        className={className}
      />
      {status.dialog}
    </>
  )
}
