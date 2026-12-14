import {
  cookieBakers,
  cookiesByCategory,
  eventPlates,
  importedBallots,
  inDisplayOrder,
  isBonus,
  isFromFirstPlaces,
  type BallotRankings,
  type CategoryDoc,
  type ImportedResponse,
  type PlateDoc,
  type SetupDoc,
  type TallyInput,
} from '@cookie-voting/shared'

export interface EventSnapshot {
  /** Categories with their ids, in any order. */
  categories: ReadonlyArray<{ id: string; data: CategoryDoc }>
  /** Plate photos with their ids, in any order. */
  plates: ReadonlyArray<{ id: string; data: PlateDoc }>
  setup: SetupDoc | undefined
  /** bakerId -> name, for the bakers on the roster that still exist. */
  bakerNames: ReadonlyMap<string, string>
  ballots: readonly BallotRankings[]
  /** Votes imported from a past year's Google Form, if any (`ImportedVotesDoc`). */
  importedResponses?: readonly ImportedResponse[]
}

/** Turns raw Firestore data into the input `tallyResults` expects. */
export function buildTallyInput(snapshot: EventSnapshot): TallyInput {
  const categories = inDisplayOrder(snapshot.categories.map(({ id, data }) => ({ ...data, id })))
  const plates = eventPlates(
    snapshot.plates.map(({ id, data }) => ({ ...data, id })),
    categories,
  )
  const byCategory = cookiesByCategory(plates, categories)

  const bakers: Record<string, string> = {}
  for (const bakerId of snapshot.setup?.bakerIds ?? []) {
    const name = snapshot.bakerNames.get(bakerId)
    if (name !== undefined) bakers[bakerId] = name
  }

  return {
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      cookieIds: (byCategory.get(category.id) ?? []).map((cookie) => cookie.id),
      ...(isBonus(category) && { bonus: true, inTotal: category.bonus?.inTotal === true }),
      ...(isFromFirstPlaces(category) && { fromFirstPlaces: true }),
    })),
    cookieBakers: cookieBakers(snapshot.setup),
    bakers,
    ballots: [...snapshot.ballots, ...importedBallots(snapshot.importedResponses ?? [], plates)],
  }
}
