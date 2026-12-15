/**
 * Shapes of the Firestore documents described in docs/ARCHITECTURE.md → Data model.
 * Timestamps are generic so this package stays free of Firebase SDK types: the web
 * app and Cloud Functions plug in their own SDK's `Timestamp`.
 */
import type { ImportedResponse } from './formsImport.ts'
import type {
  BakerStanding,
  BallotRankings,
  CategoryResult,
  Cookie,
  EventStatus,
  WhoMadeWhat,
} from './types.ts'

/** Collection and document paths, so callers don't spell them out by hand. */
export const paths = {
  admins: 'admins',
  admin: (email: string) => `admins/${email.toLowerCase()}`,
  adminRequests: 'adminRequests',
  adminRequest: (email: string) => `adminRequests/${email.toLowerCase()}`,
  bakers: 'bakers',
  baker: (bakerId: string) => `bakers/${bakerId}`,
  events: 'events',
  event: (eventId: string) => `events/${eventId}`,
  categories: (eventId: string) => `events/${eventId}/categories`,
  category: (eventId: string, categoryId: string) => `events/${eventId}/categories/${categoryId}`,
  plates: (eventId: string) => `events/${eventId}/plates`,
  plate: (eventId: string, plateId: string) => `events/${eventId}/plates/${plateId}`,
  setup: (eventId: string) => `events/${eventId}/private/setup`,
  importedVotes: (eventId: string) => `events/${eventId}/private/import`,
  ballots: (eventId: string) => `events/${eventId}/ballots`,
  ballot: (eventId: string, uid: string) => `events/${eventId}/ballots/${uid}`,
  results: (eventId: string) => `events/${eventId}/results/live`,
  whoMadeWhat: (eventId: string) => `events/${eventId}/whoMadeWhat/live`,
  votePins: (eventId: string) => `events/${eventId}/votePins`,
  votePinMarker: (eventId: string, uid: string) => `events/${eventId}/votePinMarkers/${uid}`,
  viewers: (eventId: string) => `events/${eventId}/viewers`,
  viewer: (eventId: string, viewerId: string) => `events/${eventId}/viewers/${viewerId}`,
  voterStats: (eventId: string) => `events/${eventId}/voterStats`,
  voterStat: (eventId: string, statsId: string) => `events/${eventId}/voterStats/${statsId}`,
  platePhoto: (eventId: string, fileName: string) => `events/${eventId}/plates/${fileName}`,
} as const

/** `admins/{email}`: the admin allowlist. */
export interface AdminDoc<T> {
  addedAt: T
  /** Email of the admin who added this one; absent for admins added in the console. */
  addedBy?: string
}

/**
 * `adminRequests/{email}`: a signed-in Google user asking to become an admin. An admin
 * approves (adds them to `admins/` and deletes this) or declines (deletes this).
 */
export interface AdminRequestDoc<T> {
  requestedAt: T
  /** Their Google display name, to help admins recognise them. */
  name?: string
}

/** `bakers/{bakerId}`: the global roster. */
export interface BakerDoc<T> {
  name: string
  createdAt: T
}

/** `events/{eventId}` */
export interface EventDoc<T> {
  name: string
  status: EventStatus
  createdAt: T
  updatedAt: T
}

export interface PlatePhoto {
  /** Storage path, e.g. `events/{eventId}/plates/{uuid}.jpg`. */
  path: string
  url: string
  width: number
  height: number
}

/**
 * `events/{eventId}/categories/{categoryId}`: what voters vote on. Its cookies are the
 * plates' cookies tagged with it.
 */
export interface CategoryDoc {
  name: string
  order: number
  /**
   * Events made before plates were separate from categories (2026-12) kept each
   * category's one plate photo and its cookies here. Opening such an event's setup
   * moves them to `plates` (`migrateLegacyEvent`); until then readers treat them as a
   * plate whose cookies are all in this category (`eventPlates`).
   */
  photo?: PlatePhoto | null
  /** Legacy, as `photo`. Display (reading) order. */
  cookies?: Cookie[]
  /**
   * Set on a bonus category: an extra prize (e.g. "Best overall") voted on with cookies
   * that are already in a normal category, so a cookie can be in several. Bonus
   * categories come after the normal ones and count toward the baker leaderboard only
   * when `inTotal` is set (owner, 2026-12-12). Absent: a normal category, whose cookies are the ones
   * tagged with it on the plates.
   */
  bonus?: BonusDetails
}

export interface BonusDetails {
  /** The cookies picked for it, in no particular order (shown in plate order). */
  cookieIds: string[]
  /**
   * Every cookie in a normal category is in it, including ones tagged later, and
   * `cookieIds` is ignored (kept so turning this off restores the picks). Default off.
   */
  allCookies?: boolean
  /** Its points count toward the bakers' totals, as a normal category's do. Default off. */
  inTotal?: boolean
  /**
   * Best overall (owner, 2026-12-13): each voter is offered the cookies they put 1st in
   * the other categories, or can choose their own from every cookie, and it's always the
   * last vote. Its cookies are every cookie in a
   * normal category, as with `allCookies`; `cookieIds` is ignored. Default off.
   */
  fromFirstPlaces?: boolean
}

/** `events/{eventId}/plates/{plateId}`: one photo of cookies, from any categories. */
export interface PlateDoc {
  /** Upload order: the plate's place in the Cookies step and its number ("Photo 3"). */
  order: number
  photo: PlatePhoto
  /** Display (reading) order. */
  cookies: Cookie[]
  /** cookieId -> categoryId. A cookie without one isn't in any category yet. */
  cookieCategories: Record<string, string>
  /**
   * Set when the whole photo is one category's plate: new cookies on it get this
   * category, and the Cookies step only asks for bakers. Null or absent: mixed.
   */
  categoryId?: string | null
  /**
   * Set on a photo imported from a past year's Google Form: the labels drawn by its
   * cookies (1, 2… or A, B…), which the form's votes name. The admin picks each cookie's label from its menu
   * (`relabelCookie`).
   */
  formLabels?: string[]
  /** cookieId -> its label from `formLabels`, on an imported photo. */
  cookieLabels?: Record<string, string>
}

/** `events/{eventId}/private/setup`: hidden from voters until results open. */
export interface SetupDoc {
  /** The event roster. */
  bakerIds: string[]
  /** cookieId -> bakerId */
  cookieBakers?: Record<string, string>
  /**
   * plateId -> bakerId for photos of one artist's plate: new cookies on it get this
   * baker, and the Cookies step only asks for categories. Absent: mixed.
   */
  plateBakers?: Record<string, string>
  /**
   * Legacy (see `CategoryDoc.photo`): categoryId -> cookieId -> bakerId. Read through
   * `cookieBakers()`, which merges it in.
   */
  assignments?: Record<string, Record<string, string>>
}

/**
 * `events/{eventId}/private/import`: the votes of a past year imported from Google Forms
 * (`PastEventImport`). The results count each response as a ballot (`importedBallots`).
 */
export interface ImportedVotesDoc {
  /** One per form response: plateId -> the label picked on that photo. */
  responses: ImportedResponse[]
}

/** `events/{eventId}/ballots/{uid}` */
export interface BallotDoc<T> {
  rankings: BallotRankings
  submittedAt: T
  /** Set when the voter changes a category from the waiting screen. */
  updatedAt?: T
  /**
   * Set when the voter locks their picks to see who made what (owner, 2026-12-13). Rules
   * refuse any change to the picks after that.
   */
  lockedAt?: T
}

/** `events/{eventId}/results/live`: written by Cloud Functions only. */
export interface ResultsDoc<T> {
  ballotCount: number
  categories: CategoryResult[]
  bakers: BakerStanding[]
  updatedAt: T
  /** Snapshot time of the data these results were computed from; newer wins. */
  sourceReadTime: T
}

/**
 * `events/{eventId}/whoMadeWhat/live`: which baker made each cookie, with no votes or
 * points. Written by Cloud Functions with the results; readable by anyone who has voted,
 * even before results open (owner, 2026-12-13: "See who made what" on the waiting page).
 */
export interface WhoMadeWhatDoc<T> extends WhoMadeWhat {
  updatedAt: T
}

/**
 * Where a ballot came from, as the IP lookup (ipwho.is) gives it: its guess for the
 * voter's internet address, never the address itself. Coordinates are the middle of the
 * guessed city or ZIP, not the voter's spot. Every field is optional because the lookup
 * sometimes knows only the country.
 */
export interface VoteLocation {
  latitude?: number
  longitude?: number
  city?: string
  /** State or province name, e.g. "Texas". */
  region?: string
  /** ISO 3166-2 subdivision code without the country, e.g. "TX". */
  regionCode?: string
  postalCode?: string
  country?: string
  /** ISO 3166-1 alpha-2, e.g. "US". */
  countryCode?: string
  /** IANA time zone, e.g. "America/Chicago". */
  timeZone?: string
}

/**
 * `events/{eventId}/votePins/{autoId}`: one per ballot sent, for the admin war room map.
 * Written by Cloud Functions only; no voter id, and not on the ballot, so a pin can't be
 * tied to anyone's picks (owner, 2026-12-12). `location` is null when the lookup found
 * nothing (no database, a private address, an unknown range).
 */
export interface VotePinDoc<T> {
  createdAt: T
  location: VoteLocation | null
}

/**
 * `events/{eventId}/viewers/{viewerId}`: a voter or results page open on some device, for
 * the war room's "Voting now" and its "here now" dots (owner, 2026-12-13). Cloud Functions
 * create it, with a random id that only that browser knows (not the voter's uid, so it
 * can't be tied to a ballot), and where the page's address roughly is. The page refreshes
 * `lastSeen` every minute while it's visible; one not seen for a while has left.
 */
export interface ViewerDoc<T> {
  location: VoteLocation | null
  lastSeen: T
}

/** What kind of device a voter used, from its browser (`describeDevice` in the web app). */
export interface VoterDevice {
  kind: 'phone' | 'tablet' | 'computer'
  /** `iOS`, `iPadOS`, `Android`, `Windows`, `macOS`, `ChromeOS`, `Linux` or `Other`. */
  os: string
  /**
   * `Safari`, `Chrome`, `Firefox`, `Edge`, `Samsung Internet`, `In-app` (a link opened
   * inside Facebook, Instagram, …) or `Other`.
   */
  browser: string
  /** Opened from the home screen (an installed web app) rather than in a browser tab. */
  installed: boolean
  /** Screen width in CSS pixels. */
  screenWidth: number
}

/**
 * `events/{eventId}/voterStats/{statsId}`: how one voter got through the ballot, for the
 * admins' Voting stats page (owner, 2026-12-14: see next year how long voting took, where
 * people stopped and which devices they used). One per voter and browser, under a random
 * id that only that browser knows (not the voter's uid, so it can't be tied to a ballot).
 * Admins read it; nobody else can.
 */
export interface VoterStatsDoc<T> {
  /** When the voter first opened the ballot (or chose the results instead). */
  startedAt: T
  updatedAt: T
  device: VoterDevice
  /** Page loads that showed the ballot, counting reloads and coming back later. */
  visits: number
  /**
   * Milliseconds from opening the link to the first ballot screen, on the first visit.
   * Absent when the voter came from another page of the app.
   */
  loadMs?: number
  /**
   * Milliseconds on screen per ballot screen, by category id, plus `review`
   * (`REVIEW_SCREEN`). A screen is listed once the voter has seen it. Time with the page in
   * the background doesn't count.
   */
  screenMs: Record<string, number>
  /** Times the voter went back to a category from the review. */
  reviewEdits: number
  /** Sends that failed (connection trouble or voting closed first). */
  sendFailures: number
  /** Set once the ballot was sent. */
  sentAt?: T
  /** Milliseconds sending took (until the server had the ballot). */
  sendMs?: number
  /** Bonus categories the voter skipped, as sent. */
  bonusSkipped?: number
  /** In Best overall, the voter chose a cookie with "Choose your own". */
  choseOwn?: boolean
  /** The voter chose the results instead of voting (results were already open). */
  choseResults?: boolean
  /** Categories the voter changed from the waiting room after sending. */
  changesAfterSending: number
}
