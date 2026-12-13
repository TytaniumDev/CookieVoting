# PRD coverage

Every requirement in [`ClaudePRD.md`](../ClaudePRD.md), what exists on `main`,
and where the rest gets built. Remaining work is listed in build priority, which
is the phase order in [`ROADMAP.md`](./ROADMAP.md).

- **ROADMAP.md is the work queue.** Agents tick boxes there, not here. This file
  is the cross-check that nothing in the PRD falls through the cracks.
- **ARCHITECTURE.md wins** where it deliberately changes the PRD (see its
  _Deviations from the PRD_ table). Those rows say "changed" below.
- **Keep it current:** when a phase ships, flip its rows to ✅. When the PRD or a
  decision changes, add or edit rows.

Status: ✅ built on `main` · ⬜ planned (roadmap phase) · 🔁 changed by ARCHITECTURE.md · ❓ needs an owner decision

_Last updated for phase 12 (phone-to-laptop handoff), 2026-10-14._

## Snapshot

Built so far (phase 1): the app shell with every PRD route as a lazy placeholder
page, the festive design tokens, Borda scoring with tied ranks and the
tap-to-rank ballot rules in `packages/shared` (unit tested), Storybook with
story tests, Playwright smoke tests, and CI that publishes Storybook to GitHub
Pages.

Phase 2 added the Firebase backend: security rules with emulator tests, the
results Cloud Functions, the web client and live data hooks, seed data, and CI
deploys. Phase 3 added admin sign-in, the dashboard, event creation and the
bakers step. Phase 4 added categories with plate photos, phase 5 the plate editor and phase 6 tap-to-select, and phase 7 baker assignment and the voting controls. Not built yet: the voter screens and results, and every voter screen. Nothing in the PRD is unplanned; the gaps this
review found were small and have been added to ROADMAP.md (see
[Gaps found](#gaps-found-in-this-review)).

## Prioritized checklist

### P1 — Backend foundation (roadmap phase 2)

Everything else reads or writes Firebase, so this comes first.

| PRD | Requirement                                                               | Status                                            |
| --- | ------------------------------------------------------------------------- | ------------------------------------------------- |
| §12 | `admins` readable for the allowlist check, writable only by admins        | ✅ `firestore.rules` + tests                      |
| §12 | `bakers` admin-only                                                       | ✅                                                |
| §12 | Events and categories public read, admin write                            | ✅                                                |
| §12 | Ballot create-once when `auth.uid == userId`, no update/delete            | ✅                                                |
| §5  | Data model (events, categories, cookies, ballots)                         | 🔁 ballots private, roster and assignments hidden |
| §8  | Borda 3/2/1 per category, baker totals across categories (0 where absent) | ✅ `tallyResults` + `recomputeResults` function   |
| §9  | Results update live as votes arrive                                       | ✅ 2 recompute + `useResults` · ⬜ 9 UI           |
| §14 | Listeners unsubscribed on unmount                                         | ✅ `useSubscription` (tested)                     |
| §3  | Firebase Auth, Firestore, Storage, Functions                              | ✅ · 🔁 Firebase Hosting instead of Vercel        |
| §14 | Free tier at <200 voters, <20 categories, <50 cookies                     | ✅ budgeted in ARCHITECTURE.md · ⬜ 10 verify     |
| —   | Bucket CORS so the in-browser model can read uploaded photos              | ✅ `storage-cors.json`, applied on deploy         |

### P2 — Admin sign-in, dashboard, events, bakers (phase 3)

| PRD  | Requirement                                                  | Status                          |
| ---- | ------------------------------------------------------------ | ------------------------------- |
| §4.1 | Google sign-in; only allowlisted emails get admin access     | ✅ `AdminGate`                  |
| §10  | Dashboard lists events (name, status, created date)          | ✅                              |
| §10  | Dashboard shows each in-progress event's current step        | ✅ `setupProgress`              |
| §6.1 | Create event with a name, status `setup`                     | ✅                              |
| §6   | Stepper / progress indicator for the admin flow              | ✅ free order (Q1)              |
| §6.2 | Event baker list; search the global roster and add           | ✅ `BakerRoster`                |
| §6.2 | Create a new baker (saved globally and added to the event)   | ✅                              |
| §6.2 | Remove a baker from the event without deleting them globally | ✅ unassigns their cookies (Q4) |
| §6.2 | Skip the bakers step and come back later                     | ✅                              |
| §13  | E2E: admin creates an event                                  | ✅ `e2e/admin.spec.ts`          |

### P3 — Categories and plate photos (phase 4)

| PRD  | Requirement                                            | Status                                    |
| ---- | ------------------------------------------------------ | ----------------------------------------- |
| §6.3 | Add categories by name                                 | ✅ `CategoriesStep`                       |
| §6.3 | Name suggestions from past events, ranked by frequency | ✅ `suggestCategoryNames`                 |
| §6.3 | Upload a JPEG/PNG plate photo to Storage               | ✅ with progress                          |
| §6.3 | Compress photos over 5 MB                              | 🔁 always downscale to 2048 px, JPEG 0.85 |
| §6.3 | Drag-and-drop reorder, persisting `order`              | ✅ dnd-kit (touch, keyboard)              |
| §6.3 | Delete a category only while no votes exist            | 🔁 always allowed, warns (Q2)             |
| §14  | Cropped images stored as JPEG ~85%                     | 🔁 crops rendered from photo + box        |

### P4 — Identifying cookies (phases 5, 6, optional 11)

| PRD  | Requirement                                                 | Status                                                                |
| ---- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| §6.4 | "Run Detection" per category via Gemini in a Cloud Function | 🔁 in-browser tap-to-select ✅; "find all" measured, not shipped (11) |
| §6.4 | `detectionStatus` pending/running/complete/error            | 🔁 not needed without server detection                                |
| §6.4 | Plate photo with boxes overlaid                             | ✅ `PlateEditor`                                                      |
| §6.4 | Delete a wrong cookie                                       | ✅                                                                    |
| §6.4 | Add a cookie by drag-selecting a rectangle                  | ✅ plus move, resize, pinch-zoom                                      |
| §6.4 | Merge two cookies                                           | 🔁 dropped; move/resize boxes instead ✅                              |
| §6.4 | Rectangles only, no polygons                                | ✅                                                                    |

### P5 — Baker assignment and opening voting (phase 7)

| PRD  | Requirement                                                               | Status                                                                          |
| ---- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| §6.5 | Each cookie crop gets a type-to-filter baker picker from the event roster | 🔁 tap-to-tag with the highlighted baker; `CookieMenu` to reassign (2026-10-14) |
| §6.5 | Previous baker not pre-selected                                           | 🔁 the next untagged baker is highlighted instead (owner, 2026-10-14)           |
| §6.5 | Every cookie must have a baker before voting opens                        | ✅ checklist gates Open voting                                                  |
| §6.6 | "Open Voting" sets status `voting` and shows the voter URL                | ✅ `SharePanel` + QR code                                                       |
| §6.6 | Live count of submissions                                                 | ✅ `results/live.ballotCount`                                                   |
| §6.7 | "Open Results" sets status `results`; voting continues after              | ✅ asks first                                                                   |
| §10  | The **dashboard** itself shows count, URL and "Open Results" while live   | ✅                                                                              |
| —    | Moving an event backwards (reopen setup, hide results)                    | ✅ Pause voting / Hide results (Q2)                                             |
| —    | Close voting for good: results open, voting link goes straight to results | ✅ status `closed` (owner, 2026-12-11)                                          |

### P6 — Voter flow (phase 8)

| PRD  | Requirement                                                       | Status                                             |
| ---- | ----------------------------------------------------------------- | -------------------------------------------------- |
| §4.2 | Anonymous sign-in on load; one ballot per anonymous user          | ✅                                                 |
| §7.1 | Landing: event name, ordered categories, "Start Voting"           | Dropped (owner, 2026-12-12): link opens on cat. 1  |
| §7.1 | Already voted → waiting or results by status                      | ✅                                                 |
| §7.2 | One category at a time, "Category 2 of 5", Back and Next          | ✅                                                 |
| §7.2 | One cookie at a time, as big as fits; swipe or arrows (Spotlight) | ✅ `CookieCarousel` + `CookieStrip` (phase 16)     |
| §7.2 | 1st/2nd/3rd medal buttons, any order; tap again to take back      | ✅ `awardPlace` + `MedalButtons` (phase 16)        |
| §7.2 | Fewer than 3 cookies → fewer picks                                | ✅ `maxPicksFor` + `CategoryBallot`                |
| §7.2 | Selections kept in memory across categories until submit          | ✅                                                 |
| §7.3 | Review screen, then submit; duplicate submit rejected             | ✅ rules + `BallotReview` · Q3: all picks required |
| §7.4 | Waiting screen that jumps to results when status changes          | ✅                                                 |
| §7.4 | Festive scene (random of 3) and your picks; change a category     | ✅ `WaitingScene` + `PicksSummary` (phase 17)      |
| §13  | E2E: voter submits a vote                                         | ✅ `e2e/voter-event.spec.ts`                       |

### P7 — Results (phase 9)

| PRD | Requirement                                                                   | Status                                                                  |
| --- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| §9  | Results at `/event/:id` once status is `results`, and at `/event/:id/results` | ✅ `ResultsPage`                                                        |
| §9  | Per category: rank, crop, baker name, score; ties share a rank                | ✅ `CategoryResults`                                                    |
| §9  | Overall baker leaderboard with ties                                           | ✅ `BakerLeaderboard`; tap a baker for their cookies (`BakerBreakdown`) |
| —   | Festive ornaments with a timed reveal, swipe between categories (2026-10-14)  | ✅ `Ornaments`                                                          |
| —   | A cookie's 1st/2nd/3rd vote counts on tap (2026-10-14)                        | ✅ `VoteBreakdown`                                                      |
| —   | `/results` visited before results open shows a friendly "not yet" state       | ✅                                                                      |

### P8 — Launch polish (phase 10)

| PRD | Requirement                                              | Status                                   |
| --- | -------------------------------------------------------- | ---------------------------------------- |
| §14 | Christmas palette defined centrally so it can be swapped | ✅ `theme.css`                           |
| §14 | Subtle snow animation, festive imagery                   | ✅ `Snowfall`, `Confetti`, festive cards |
| §14 | Every voter screen usable at 375 px                      | ✅ `e2e/voter-a11y.spec.ts`              |
| §1  | Desktop responsive                                       | ✅                                       |

### P9 — Phone-to-laptop handoff (phase 12, owner requirement 2026-10-13)

| Source | Requirement                                                                             | Status                                        |
| ------ | --------------------------------------------------------------------------------------- | --------------------------------------------- |
| Owner  | Upload many plate photos at once from the admin's phone                                 | ✅ `PlatePhotoUpload`, "Plate N" categories   |
| Owner  | Carry on any admin step on a laptop or another device, in sync                          | ✅ live listeners; URL carries step and plate |
| Owner  | Several admins on one event at once without losing edits                                | ✅ `mergeCookieEdits`, `e2e/handoff.spec.ts`  |
| Owner  | Box and tag cookies in one step; Next plate, no auto-advance (2026-10-14)               | ✅ `CookiesStep`, `TagChips`, `CookieMenu`    |
| Owner  | Photos separate from categories; tag each cookie's category like its baker (2026-12-12) | ✅ `plates`, `WholePhoto`, `plateTagging`     |
| §1     | Admin flow works fully on a phone                                                       | ✅ phases 3–7, 375 px                         |

### Already done

| PRD | Requirement                                                                                       | Status                                     |
| --- | ------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| §11 | URL structure (`/`, `/admin/events/new`, `/admin/events/:id`, `/event/:id`, `/event/:id/results`) | ✅ lazy routes with placeholders           |
| §13 | Small reusable components with Storybook stories                                                  | ✅ setup + `Button` (each phase adds more) |
| §13 | Storybook deployed to GitHub Pages by CI                                                          | ✅                                         |
| §13 | Playwright E2E                                                                                    | ✅ smoke tests · each phase adds flows     |
| §13 | Playwright component tests                                                                        | 🔁 Storybook story tests in Chromium       |
| §3  | Tailwind CSS                                                                                      | ✅ v4                                      |

## Gaps found in this review

These weren't on the roadmap yet and have been added to ROADMAP.md:

1. **Bucket CORS (phase 2).** ARCHITECTURE.md says the bucket needs a CORS
   config so the tap-to-select model can read pixels from uploaded photos, but
   no roadmap item or owner step set it. Phase 2 now commits the config and the
   deploy workflow (or a SETUP.md step) applies it.
2. **Dashboard while live (phase 7).** PRD §10 puts the vote count, voter URL
   and "Open Results" on the dashboard itself, not only the event page.
3. **Results not open yet (phase 9).** Someone opening `/event/:id/results`
   early needs a friendly state; the results doc is unreadable until then.
4. **Placeholder pages named the wrong phases.** Fixed in this change (voter
   page → 8, results → 9, event setup → 3–7).

## Owner decisions

These were open product questions; the owner answered them on 2026-10-13.

| #   | Question                                                                                                                       | Decision                                                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q1  | PRD §6 says the admin flow is strictly linear, but also lets admins skip bakers. Lock later steps until earlier ones are done? | **Free.** Every step is reachable; the stepper shows which are done, and only **Open Voting** is gated.                                             |
| Q2  | Can admins move an event backwards (voting → setup, results → voting)?                                                         | **Yes, with no locks.** Any status in any order, and cookies stay editable after votes exist; everything live-updates. Correctness is on the admin. |
| Q3  | Must voters rank something in every category before submitting?                                                                | **Yes.** Every category needs a 1st, 2nd and 3rd pick (fewer only when it has fewer than 3 cookies).                                                |
| Q4  | Removing a baker from the event when cookies are already assigned to them                                                      | **Allowed.** Those cookies become unassigned again, and Open Voting stays blocked until they're reassigned.                                         |
| Q5  | (2026-10-13) How do plate photos taken on a phone get in: one per category, a photo tray, or many at once?                     | **Bulk upload.** Pick them all at once; each becomes "Plate N", renamed later on any device.                                                        |
| Q6  | (2026-10-14) How do more people become admins: added by email, or ask and get approved? Email notifications?                   | **Request + approve, no email.** They ask after signing in; any admin approves on the Admins page (or adds them by email).                          |
| Q8  | (2026-12-12) War room: how precise should vote locations be, and what's stored?                                                | **City dots from the internet address**, storing everything the lookup gives (no address, no voter id). Ballots without a location still count.     |
| Q7  | (2026-12-12) Can a cookie be in more than one category? Do bonus categories count toward the baker leaderboard?                | **Yes, through bonus categories** (Bonus step) picked from tagged cookies. They count toward bakers' totals only if "Include in total" is ticked.   |
