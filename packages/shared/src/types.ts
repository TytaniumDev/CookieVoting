/**
 * Core domain types. These mirror the Firestore documents described in
 * docs/ARCHITECTURE.md; Firestore-specific details (Timestamps, refs) stay in
 * the web app and Cloud Functions so this package remains dependency-free.
 */

/**
 * - `setup`: admins are building the event (or have paused voting); voters wait.
 * - `voting`: ballots are open; results are hidden.
 * - `results`: results are public and late voters can still vote.
 * - `closed`: voting is over for good; results are public and no new ballots are taken.
 */
export type EventStatus = 'setup' | 'voting' | 'results' | 'closed'

/** A rectangle normalised to the plate photo: every value is in the range 0..1. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

/** A single cookie identified on a plate photo. */
export interface Cookie {
  id: string
  box: Box
}

/** A voter's ranked picks for one category: [1st, 2nd, 3rd] cookie ids. */
export type CategoryRanking = readonly string[]

/** A voter's full ballot: category id -> ranked cookie ids. */
export type BallotRankings = Readonly<Record<string, CategoryRanking>>

/** The minimum a tally needs to know about a category. */
export interface TallyCategory {
  id: string
  name: string
  /** Cookie ids in display order. */
  cookieIds: readonly string[]
  /** A bonus category (see `CategoryDoc.bonus`). */
  bonus?: boolean
  /** False when its points don't count toward the baker leaderboard (default true). */
  inTotal?: boolean
  /**
   * Best overall: voters are offered the cookies they put 1st in the other categories, or
   * choose their own from all of `cookieIds`; either counts.
   */
  fromFirstPlaces?: boolean
}

export interface TallyInput {
  /** Categories in display order. */
  categories: readonly TallyCategory[]
  /** cookieId -> bakerId. Unassigned cookies are simply absent. */
  cookieBakers: Readonly<Record<string, string>>
  /** Every baker on the event roster: bakerId -> display name. */
  bakers: Readonly<Record<string, string>>
  ballots: readonly BallotRankings[]
}

export interface CookieStanding {
  cookieId: string
  bakerId: string | null
  bakerName: string | null
  points: number
  /** Competition rank: ties share a rank and the next rank is skipped (1, 2, 2, 4). */
  rank: number
  /**
   * How many voters put this cookie 1st, 2nd and 3rd. Missing from results computed
   * before vote breakdowns were added; they reappear on the next recompute.
   */
  votes?: PlaceVotes
}

/** Vote counts by place: [1st, 2nd, 3rd]. */
export type PlaceVotes = readonly [number, number, number]

export interface CategoryResult {
  categoryId: string
  name: string
  /** Set on a bonus category (see `CategoryDoc.bonus`). */
  bonus?: true
  /** False when its points don't count toward the baker leaderboard. */
  inTotal?: false
  /** Voters who ranked at least one cookie in this category. Missing on older results. */
  ballotCount?: number
  /** Sorted by rank, then by display order. */
  standings: CookieStanding[]
}

export interface BakerStanding {
  bakerId: string
  name: string
  points: number
  rank: number
}

export interface EventResults {
  ballotCount: number
  categories: CategoryResult[]
  bakers: BakerStanding[]
}

/** Which baker made each cookie, without any votes (see `WhoMadeWhatDoc`). */
export interface WhoMadeWhat {
  /** bakerId -> display name, for every baker on the event roster. */
  bakers: Record<string, string>
  /** cookieId -> bakerId, only for cookies whose baker is on the roster. */
  cookieBakers: Record<string, string>
}
