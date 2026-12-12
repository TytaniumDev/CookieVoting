import {
  isBonus,
  isLegacyEvent,
  SETUP_STEP_LABELS,
  SETUP_STEPS,
  setupProgress,
  type SetupStep,
} from '@cookie-voting/shared'
import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { AppBarContent, AppBarTitle } from '../../app/AppBarSlot.tsx'
import { Alert } from '../../components/Alert/Alert.tsx'
import { RenameButton } from '../../components/RenameDialog/RenameButton.tsx'
import { Spinner } from '../../components/Spinner/Spinner.tsx'
import { Stepper } from '../../components/Stepper/Stepper.tsx'
import { useCategories, useEvent, useEventPlates, useSetup } from '../../lib/data.ts'
import { migrateLegacyEvent } from '../../lib/mutations.ts'
import { BakersStep } from './steps/BakersStep.tsx'
import { BonusStep } from './steps/BonusStep.tsx'
import { CategoriesStep } from './steps/CategoriesStep.tsx'
import { CookiesStep } from './steps/CookiesStep.tsx'
import { ResultsStep } from './steps/ResultsStep.tsx'
import { VotingStep } from './steps/VotingStep.tsx'
import { useRenameEvent } from './useRenameEvent.tsx'

function isStep(value: string | null): value is SetupStep {
  return SETUP_STEPS.includes(value as SetupStep)
}

export function EventSetupPage() {
  const { eventId = '' } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const event = useEvent(eventId)
  const categories = useCategories(eventId)
  const plates = useEventPlates(eventId, categories)
  const setup = useSetup(eventId)
  const legacy =
    categories.status === 'ready' &&
    setup.status === 'ready' &&
    isLegacyEvent(categories.data, setup.data)
  const [migration, setMigration] = useState<Error | null>(null)
  // An event made before photos were separate from categories moves over once, here.
  useEffect(() => {
    if (legacy) migrateLegacyEvent(eventId).catch((e: unknown) => setMigration(e as Error))
  }, [eventId, legacy])
  // Without ?step, open the first unfinished step and stay there: finishing a step
  // shouldn't yank the admin to the next one mid-task.
  const [pinnedStep, setPinnedStep] = useState<SetupStep | null>(null)
  const rename = useRenameEvent({
    id: eventId,
    name: event.status === 'ready' ? (event.data?.name ?? '') : '',
  })

  if (
    event.status === 'loading' ||
    categories.status === 'loading' ||
    plates.status === 'loading' ||
    setup.status === 'loading' ||
    (legacy && !migration)
  ) {
    return <Spinner layout="screen" label="Loading the event" />
  }
  if (
    event.status === 'error' ||
    categories.status === 'error' ||
    plates.status === 'error' ||
    setup.status === 'error' ||
    migration
  ) {
    return (
      <Alert tone="danger" title="Couldn't load this event">
        Check your connection and reload the page.
      </Alert>
    )
  }
  if (event.data === null) {
    return (
      <Alert tone="warning" title="Event not found">
        It may have been deleted. <Link to="/">Back to your events</Link>
      </Alert>
    )
  }

  const progress = setupProgress({
    status: event.data.status,
    setup: setup.data,
    categories: categories.data,
    plates: plates.data,
  })
  // Bonus categories have a step of their own; the others never see them.
  const normal = categories.data.filter((c) => !isBonus(c))
  const bonuses = categories.data.filter(isBonus)
  const openingStep = pinnedStep ?? progress.current ?? 'results'
  if (pinnedStep === null) setPinnedStep(openingStep)
  const requested = searchParams.get('step')
  const selected: SetupStep = isStep(requested) ? requested : openingStep

  return (
    <section className="space-y-4">
      {/* The event's name sits in the red bar, where the cookie leads back to all events. */}
      <AppBarTitle pageHeading>{event.data.name}</AppBarTitle>
      <AppBarContent>
        {/* No text, so it centres on the bar's line; the negative margin keeps the bar's height. */}
        <RenameButton
          tone="bar"
          aria-label={`Rename ${event.data.name}`}
          onClick={rename.open}
          className="-my-2.5 self-center"
        />
      </AppBarContent>
      {rename.dialog}
      <Stepper
        steps={SETUP_STEPS.map((id) => ({
          id,
          label: SETUP_STEP_LABELS[id],
          done: progress.done[id],
        }))}
        selected={selected}
        // Each step is a history entry, so Back returns to the step before (owner decision
        // 2026-12-08), like the voter's ballot.
        onSelect={(step) => setSearchParams({ step })}
      />
      {selected === 'bakers' ? (
        <BakersStep eventId={eventId} setup={setup.data} />
      ) : selected === 'categories' ? (
        <CategoriesStep eventId={eventId} categories={normal} plates={plates.data} />
      ) : selected === 'cookies' ? (
        <CookiesStep
          eventId={eventId}
          categories={normal}
          plates={plates.data}
          setup={setup.data}
        />
      ) : selected === 'bonus' ? (
        <BonusStep eventId={eventId} categories={normal} bonuses={bonuses} plates={plates.data} />
      ) : selected === 'voting' ? (
        <VotingStep
          event={event.data}
          progress={progress}
          categoryName={(id) => categories.data.find((c) => c.id === id)?.name ?? 'A category'}
        />
      ) : (
        <ResultsStep event={event.data} />
      )}
    </section>
  )
}
