# Roadmap

The build is split into phases, each sized for one agent session. Work top to
bottom: a phase starts only when the ones before it are done, unless it says
otherwise. Design context lives in [`ARCHITECTURE.md`](./ARCHITECTURE.md);
product requirements in [`../ClaudePRD.md`](../ClaudePRD.md).
[`PRD-COVERAGE.md`](./PRD-COVERAGE.md) maps every PRD requirement to the phase
that builds it; flip its rows to ✅ when a phase ships.

**How to use this file (agents):** pick the first phase that isn't ✅, do it,
tick its boxes, set its status, and add an entry to the session log at the
bottom: what shipped, anything deferred, and notes for the next session. If a
phase is too big, finish a coherent slice, mark it 🚧 and list what remains.

Status: ✅ done · 🚧 in progress · ⬜ not started

---

## Phase 0 — Decisions ✅

- [x] Choose stack under free-tier constraints (see ARCHITECTURE.md → Decisions)
- [x] Record PRD deviations

## Phase 1 — Foundation ✅

- [x] npm workspaces: `apps/web`, `packages/shared`
- [x] Vite + React + TS app with PRD routes (lazy-loaded pages), Tailwind v4 design tokens
- [x] `packages/shared`: domain types, ballot selection rules, Borda scoring with competition ranks (unit tested)
- [x] Storybook 10 with story tests (render + play + axe) via Vitest browser mode
- [x] Playwright E2E smoke tests on mobile + desktop profiles
- [x] CI: format, lint, typecheck, unit, build, story tests, E2E; Storybook → GitHub Pages on `main`

## Phase 2 — Firebase backend foundation ✅

Build and test everything against the emulators with the `demo-cookie-voting`
project ID. Production is the existing `cookie-voting` project (see
ARCHITECTURE.md → Firebase project and environments, and `docs/SETUP.md`).

- [x] `firebase.json`, `.firebaserc` (default project `cookie-voting`), emulator config (auth, firestore, storage, functions, hosting); emulator scripts pass `--project demo-cookie-voting`
- [x] `firebase/firestore.rules` + `firebase/storage.rules` per ARCHITECTURE.md → Security model
- [x] Rules unit tests with `@firebase/rules-unit-testing` (admin vs voter vs anonymous; ballot create-once; results visibility by status)
- [x] `functions/` workspace (region `us-west1`): 2nd-gen triggers calling `recomputeResults(eventId)` → `tallyResults`; bundled with esbuild so `@cookie-voting/shared` is inlined
- [x] Function integration tests on the emulator (ballot → results doc; assignment change → recompute; concurrent ballots don't regress `ballotCount`)
- [x] Storage bucket CORS config (`firebase/storage-cors.json`), applied by the deploy job
- [x] `apps/web/src/lib/firebase.ts`: typed client init; production config from Hosting's `/__/firebase/init.json` instead of a committed copy (see ARCHITECTURE.md); auto-connect to emulators in dev/test
- [x] Typed Firestore converters/hooks layer (`useEvent`, `useCategories`, …) with listener cleanup
- [x] Seed script: an event with categories using `fixtures/plates` photos, bakers, assignments, ballots
- [x] CI job running rules + functions tests under `firebase emulators:exec`
- [x] Emulator JARs pre-fetched in `.claude/hooks/session-start.sh`
- [x] Deploy jobs in CI: on `main`, deploy rules, indexes, functions (`--force`) and hosting to `cookie-voting`, then bucket CORS; hosting preview channel per PR. Skipped with a notice while the deploy secret isn't configured
- [x] Replaced `docs/SETUP.md` section 4 with the deploy-credential steps

**Done when:** `npm run test:emulators` passes locally and in CI; the web app can read seeded data from the emulators.

## Phase 3 — Admin sign-in, dashboard, events, bakers ✅

- [x] Google sign-in (popup); allowlist check against `admins/{email}`; friendly "not an admin" state
- [x] Route guard for `/admin/**` and the dashboard at `/` (`AdminGate` layout route)
- [x] Dashboard: event list (name, status, created date, current setup step) → event page
- [x] Create event (`/admin/events/new`)
- [x] Event setup page with a stepper whose steps are **derived from data** (`setupProgress` in `packages/shared`), each step reachable; the opening step stays put while the admin works
- [x] Bakers step: event roster from the global list (type-to-search), create new baker (saved globally + added), remove from event (unassigns their cookies, Q4)
- [x] Stories for every new component (Stepper, EventCard, BakerRoster, SignInPanel); E2E: admin signs in (auth emulator), creates an event, adds and removes bakers; non-admin turned away

## Phase 4 — Categories & plate photos ✅

- [x] Add / rename / delete categories (owner decision Q2: delete always works, the dialog warns with the ballot count)
- [x] Name suggestions ranked by frequency of use across past events
- [x] Drag-to-reorder that works with touch (e.g. dnd-kit), persisting `order`
- [x] Photo capture/upload from phone camera or gallery: EXIF-aware decode, downscale to 2048 px, JPEG 0.85, upload with progress (replacing a photo was dropped 2026-10-14: delete and re-upload)
- [x] `CookieImage` component: renders a cookie from plate photo + normalised box (ARCHITECTURE.md → Rendering a cookie)
- [x] Stories + E2E (upload a fixture photo on the mobile profile)

## Phase 5 — Plate editor (manual, mobile-first) ✅

- [x] Photo with box overlay; pinch-zoom and pan on phones
- [x] Draw box by dragging; select; move; resize via handles sized for fingers; delete
- [x] Save sorts cookies into reading order; show numbers `#1…#n`
- [x] Cookies stay editable in every status (owner decision Q2: no locks; results recompute live)
- [x] Label ground truth (checked on overlays) for every `fixtures/plates/*.jpg` → `fixtures/plates/*.json` (boxes), for measuring detection in phases 6 and 11
- [x] Geometry helpers in `packages/shared` (clamp, normalise, reading order, IoU) with unit tests
- [x] Stories + E2E on the mobile profile (draw, resize, delete)

## Phase 6 — Tap-to-select ✅

- [x] Spike: MediaPipe Interactive Segmenter (`magic_touch`) vs SlimSAM (Transformers.js) (SlimSAM not measured: Hugging Face is unreachable from the sandbox; MediaPipe met the bar). Tap each ground-truth cookie centre in `fixtures/plates`, then measure box IoU, model download size, first-tap latency and per-tap latency. Record results in ARCHITECTURE.md
- [x] Watch for cookies with toppings (e.g. candies on a cookie): a tap may select only the topping. Prefer the mask that best matches a whole cookie (multi-mask output / largest plausible region)
- [x] Integrate the winner as a lazy-loaded, admin-only module; tap a cookie → box added; tap a box → select it
- [x] Graceful fallback to manual drawing if the model fails to load (old phone, offline)
- [x] E2E on fixture photos: tapping centres yields boxes with IoU ≥ 0.8 against ground truth

## Phase 7 — Baker assignment & opening voting ✅

- [x] Per category: cookie crops with a type-to-filter baker picker (no pre-selection of the previous baker)
- [x] Validation gating: every category has a photo and ≥ 1 cookie, every cookie has a baker
- [x] Open voting → share panel with the voter URL, copy button and QR code
- [x] Live ballot count on the dashboard (from `results/live.ballotCount`)
- [x] Open results button
- [x] Dashboard rows for events in `voting`/`results` show the live count, voter URL and Open results too (PRD §10)

## Phase 8 — Voter flow ✅

- [x] Anonymous sign-in on load; "already voted" detection → waiting/results
- [x] Landing: event name, ordered category list, "Start voting"
- [x] One category at a time, progress indicator, forward/back + swipe
- [x] Adaptive grid that fits all cookies on screen where possible; tap to rank (badges 1/2/3), tap again to unrank with renumbering (`toggleRanking`); 🔍 zoom modal
- [x] Every category needs all its picks before moving on to review (owner decision Q3)
- [x] Review screen → submit (create-once ballot) → waiting screen that follows event status live
- [x] Voting closed / event not found states
- [x] Stories + E2E: full vote on the mobile profile against the emulators, double-submit rejected

## Phase 9 — Results ✅

- [x] `/event/:eventId/results` and in-flow results from `results/live` (live listener)
- [x] Per-category rankings with tied ranks, crop, baker name, points
- [x] Overall baker leaderboard with ties
- [x] Friendly "results aren't open yet" state when `/results` is visited early
- [x] Celebration moment (confetti or similar, respecting `prefers-reduced-motion`)
- [x] E2E: votes → results reflect Borda scores

## Phase 10 — Launch 🚧

- [x] Festive polish: subtle snow animation (reduced-motion aware), imagery, empty states, copy
- [x] Accessibility and 375 px layout pass on every voter screen (`e2e/voter-a11y.spec.ts`)
- [x] Desktop: the voting grid widens so a plate fits on a laptop screen too
- [x] Production check of the deploy workflow (every merge to `main` deploys green); no workflow uses the old `FIREBASE_TOKEN` / `VITE_*` secrets any more
- [x] App Check (reCAPTCHA Enterprise) in the web app, on when `RECAPTCHA_SITE_KEY` exists
- [x] App Check key registered and enforced on Cloud Firestore (2026-10-16)
- [ ] Owner: delete the old secrets, then a dry-run event on real phones (Owner actions below)

## Phase 11 — Optional: pre-outline all cookies ✅ (measured, not shipped)

Can start any time after phase 5 (it needs the ground truth).

- [x] Spike: in-browser grid of tap-to-select taps, scored against `fixtures/plates/*.json` (Gemini skipped: needs console setup and shares photos with Google)
- [x] Decision: 90.5% recall but ~3 wrong boxes per plate and ~14 s+ per plate, so no button; tap-to-select stays (ARCHITECTURE.md → Identifying cookies)

## Phase 12 — Phone-to-laptop handoff ✅

Owner requirement (2026-10-13): photograph and upload plates from a phone, then
carry on with any admin step on a laptop or another admin's device, kept in sync.

- [x] Bulk upload: pick every plate photo at once; each becomes "Plate N" to rename anywhere (owner chose this over a photo tray)
- [x] Plate edits from two devices or admins merge instead of overwriting (`mergeCookieEdits`, transactional `saveCookies`)
- [x] E2E: phone and laptop, two admins, one event (`e2e/handoff.spec.ts`)

## Phase 13 — Adding admins ✅

Owner decision (2026-10-14): request + approve, no email.

- [x] Admins page: list, add by Google email, remove (not yourself)
- [x] Non-admins tap "Ask to be an admin"; admins see a dashboard banner and approve or decline on the Admins page; the asker is let in live
- [x] Rules + tests for `admins/` writes and `adminRequests/`; E2E in `e2e/admins.spec.ts`

## Phase 14 — One Cookies step: box and tag ✅

Owner feedback (2026-10-14): the Cookies step jumped to the next plate after the
first box and didn't show what a tap did. Owner asked for boxing and baker
assignment in one step; picked from mocks (baker chips above the photo).

- [x] Baker chips row with the next baker highlighted; a tap boxes and tags (`BakerChips`, `nextBaker`)
- [x] Tap a box to reassign or delete (`BakerMenu`); extra cookies ask who baked them
- [x] No auto-advance: Next plate / Next: Voting; the Assign bakers step is gone
- [x] PRD updated, with the bulk upload and category card changes recorded

## Phase 15 — Cookies step fits a 1080p screen ✅

Owner feedback (2026-10-14): no vertical scrolling on a 1080p laptop. Mocks of
four header layouts are in the Artifact "Cookies Step Header Mocks".

- [x] Remove the zoom row (−, +, Fit, Add cookie), the cookie count and the Delete cookie button
- [x] A tap adds a box where tap-to-select can't; the scroll wheel zooms and dragging pans
- [x] Event name in the red bar, steps as a progress stepper, plates as photo thumbnails, prompt on the photo, Next plate under it; the photo fills the rest of the window

## Phase 16 — Festive Spotlight ballot ✅

Owner feedback (2026-10-14): the voting page was "really bland"; make it
festive, with the cookie photos as large as the screen allows. Mocks are in the
Artifacts "Festive Voting Mockups" (four directions) and "Spotlight Voting
Mockup" (three rounds on the one picked).

- [x] Cranberry page with snow while voting (`data-festive` on the page; `AppLayout` does the rest)
- [x] Cookie thumbnails under the category name (`CookieStrip`), centred, scrolling sideways only when they don't fit
- [x] One cookie at a time, as big as fits, swiped or stepped with arrows (`CookieCarousel`, CSS scroll snap)
- [x] 1st/2nd/3rd medal buttons that say where each medal is (`MedalButtons`); medals in any order (`awardPlace`)
- [x] Next says how many medals are left; confetti when the last is given
- [x] The 🔍 zoom modal, the cookie grid and category swiping are gone (`CookieCard`, `CookieZoom`, `useSwipe`, `toggleRanking`)

## Phase 17 — Festive waiting room ✅

Owner feedback (2026-10-14): make the "waiting for results" screen fun and
festive; the old app had a dancing snowman. From five mocks (Artifact "Waiting
Room Mockups") the owner kept three, shown at random, plus the voter's picks
with photos and a way to change a category.

- [x] Dancing snowman, snow globe and cookie oven scenes (`WaitingScene`), one at random per visit; tapping makes them react, no hint
- [x] "Your picks" with cookie photos and medals (`PicksSummary`, `CookieThumb`)
- [x] Tap a category to change it, save, and come back (`WaitingRoom`, `CategoryStep`, `updateBallotCategory`)
- [x] Rules allow a ballot update by its owner while `voting`; results recompute on any ballot write (`onBallotWritten`)
- [x] "See who made what" before results open, which locks the voter's picks first (2026-12-13, `WhoMadeWhat`, `lockBallot`)

---

## Phase 18 — Photos separate from categories ✅

- [x] Photos are `events/{id}/plates` docs; categories are names only (Categories step)
- [x] Each cookie gets a category (`cookieCategories`) and a baker (`cookieBakers`)
- [x] "Whole photo is" category and baker, or Mixed (`WholePhoto`); chip rows only for what's mixed (`TagChips`, `plateTagging`)
- [x] Upload moves to the Cookies step (+ Add photos); photos are "Photo N"
- [x] Old events read as before and migrate when an admin opens their setup
- [x] Ballots, results and the results function read cookies by category across photos

## Phase 19 — Bonus categories ✅

- [x] `CategoryDoc.bonus` (`cookieIds`, `inTotal`); `cookiesByCategory` and `inDisplayOrder` handle them
- [x] Optional Bonus step between Cookies and Voting (`BonusStep`, `BonusPicker`): Select all, Add all per category, tap per cookie
- [x] "Include in total vote results" per bonus category (off by default); tally and `bakerCookies` respect it
- [x] Voters see bonus categories last ("⭐ Bonus · Category N of M"); results tabs marked ⭐
- [x] Bonus categories can be added before any photos; they get cookies once cookies are tagged (voting waits)
- [x] "Every cookie" bonus option (`bonus.allCookies`) includes cookies tagged later

## Phase 20 — War room ✅

Owner request (2026-12-12): a festive admin view for right after the voting links go out.

- [x] `/admin/events/:id/war-room`: Ballots in, Voting now, States, a US map with a dot per city, latest ballots, ballots by state
- [x] `recordVoteLocation` callable: looks up the sender's address with ipwho.is (no key) and stores the full result as an anonymous pin (`votePins`), never the address, once per ballot
- [x] "Voting now" and "here now" dots: each tab gets a random-id visit with its location (`joinWarRoom`) and keeps `lastSeen` fresh every minute while visible
- [x] Links from the dashboard's live card and the Voting step

## Owner actions

Things only the repo owner can do, in the existing `cookie-voting` project.
Step-by-step instructions and the current status are in [`SETUP.md`](./SETUP.md).
Adding admins needs no owner step: see SETUP.md §9.

- [ ] Check the basics (SETUP.md §1): Blaze and Google + Anonymous sign-in confirmed; $1 budget alert and bucket location not confirmed yet
- [x] Clear out the previous attempt: old functions, Firestore data, photos (SETUP.md §2), done 2026-10-13
- [x] Add your email to `admins/` (SETUP.md §3), done 2026-10-13
- [x] Deploy credentials for GitHub Actions: `FIREBASE_SERVICE_ACCOUNT` secret (SETUP.md §4), done 2026-10-13
- [x] GitHub Pages source set to "GitHub Actions" (SETUP.md §5)
- [ ] Delete the unused `FIREBASE_TOKEN` and `VITE_*` repository secrets (GitHub → Settings → Secrets and variables → Actions)
- [x] Storage service agent may read Firestore (SETUP.md §4e), done 2026-10-14
- [x] Sentry secrets in Doppler, synced to GitHub (SETUP.md §6), done 2026-10-15
- [x] App Check: reCAPTCHA key, `RECAPTCHA_SITE_KEY` in Doppler, enforced on Cloud Firestore (SETUP.md §7), done 2026-10-16 from the owner's Mac
- [x] GitHub auto-merge and `main` branch protection (SETUP.md §8), done 2026-10-16
- [ ] Dry run: create a small event, vote from two or three real phones, open results

---

## Session log

### Session 1 — 2026-09-30

- Chose the stack with the owner: Firebase Blaze + React/Vite/TS; in-browser
  tap-to-select for cookies; scoring in Cloud Functions. Rationale and rejected
  alternatives are in ARCHITECTURE.md.
- Shipped phases 0 and 1.
- Restored real plate photos from git history into `fixtures/plates/` (3–8
  cookies each, 12 MP, parchment on a tray). Some photos have hand-drawn numbers
  beside the cookies, and one cookie is covered in candy toppings, which is a
  tap-to-select edge case.
- Environment notes: TypeScript stays on 6.0 (the current Vite template
  default); the Go-based TS 7 compiler can be evaluated later. An npm
  `overrides` entry in the root `package.json` works around oxlint's optional
  `vite-plus` peer pinning an old `@vitest/browser-playwright`.
- Added a SessionStart hook (`.claude/hooks/session-start.sh`) for cloud
  sessions: runs `npm install` and exports `CHROMIUM_PATH`.
- The owner chose to **reuse the existing `cookie-voting` project**. Found in git
  history and on the live site: old functions in `us-west1`
  (`processCookieImage` calls Cloud Vision, plus three callables), old data in
  the same `events/` paths, bucket `cookie-voting.firebasestorage.app`.
  Documented the cleanup in `docs/SETUP.md`, and moved the deploy workflow from
  phase 10 into phase 2 so the owner can try each phase on a real phone.
- Owner asked for the old project to be cleaned up. The session has no
  Google Cloud credentials and reading production data was blocked by the
  permission policy, so **deletion is still pending** (SETUP.md §2). Before
  that, saved the 9 unique plate photos that weren't already fixtures from the
  bucket's public `shared/cookies/` folder: 2048 px, metadata and GPS
  stripped. They're catalogued in `fixtures/plates/README.md`, and the old
  category names are useful for seed data.
- **Next:** phase 2.

### Session 2 — 2026-10-07

- Planning only: checked every PRD requirement against `main` and wrote
  [`PRD-COVERAGE.md`](./PRD-COVERAGE.md), a prioritized checklist mapping each
  one to its phase.
- Added the gaps it found: bucket CORS (phase 2), dashboard controls while an
  event is live (phase 7), early-visit state for results (phase 9). Fixed the
  placeholder pages that named the wrong phases.
- Four product questions are open for the owner (PRD-COVERAGE.md → Open
  questions). Until answered, build their recommended defaults.
- **Next:** phase 2.

### Session 3 — 2026-10-07 (design system)

- Owner asked for a Christmas-themed design system that is easy to read and
  modern. Offered three directions (Classic cozy, Modern Nordic, Candy cane)
  and built on **Classic cozy**, the recommendation. Changing direction later
  is a `theme.css` + font import swap.
- Expanded tokens (subtle tints, `on-*` pairs, status, focus, shadows, snow
  animation) with WCAG contrast unit tests; self-hosted Fredoka + Nunito.
- New components with stories: Alert, Badge, Card, ProgressBar, RankBadge,
  Snowfall, Spinner, TextField; Button gained `danger`, `loading` and
  `fullWidth`. Storybook has a _Foundations_ page (colours, type, showcase)
  and autodocs pages. Details in ARCHITECTURE.md → Design system.
- Phase 2 is untouched; later phases should build on these components (e.g.
  RankBadge for phase 8, Snowfall for phase 10) rather than new one-offs.

### Session 4 — 2026-10-13 (phase 2)

- Owner answered the four open questions: free stepper; no locks on status
  changes or cookie edits after votes ("everything live updates, it's the
  admin's responsibility"); every category needs all 3 picks; removing an
  assigned baker is allowed. Recorded in PRD-COVERAGE.md → Owner decisions and
  ARCHITECTURE.md; phase 5 and 8 items updated to match.
- Shipped phase 2: rules + 20 rules tests, `recomputeResults` functions with
  emulator tests (triggers on ballots, setup, categories and status; snapshot
  guard so concurrent recomputes can't regress), web client + `useSubscription`
  hooks, seed script (`npm run seed`), E2E now runs on the seeded emulators, CI
  emulator job, and deploy/preview jobs gated on `FIREBASE_SERVICE_ACCOUNT`.
- Deviation: the web config isn't committed. Sessions can't reach
  cookie-voting.web.app through the egress proxy, so production loads
  `/__/firebase/init.json` from Hosting at startup instead.
- Seeded cookie boxes are a placeholder grid until phase 5 labels real ground
  truth.
- Cloud sessions must unset the proxy variables when starting emulators (see
  CLAUDE.md → Sandboxed / cloud sessions).
- The deploy jobs haven't run for real yet: they need the owner's secret
  (SETUP.md §4). The role list there is best-effort; check the first run.
- **Next:** phase 3.

### Session 4, continued — phase 3

- Shipped phase 3. Admin pages sit under an `AdminGate` layout route. Auth uses
  `initializeAuth` without the popup resolver (smaller voter bundle); Google
  sign-in passes `browserPopupRedirectResolver` to `signInWithPopup`. Popup,
  not redirect, because the auth domain (firebaseapp.com) differs from the
  site (web.app).
- E2E signs in through `window.signInForTests(email)`, defined only in
  emulator builds, which hands the auth emulator an unsigned Google token.
- Writes live in `apps/web/src/lib/mutations.ts`. Later steps show a
  "coming in phase N" card until built.
- Deploy credentials: the owner chose to have Claude set them up on his Mac via
  Remote Control and to delete the old project's leftovers. Track whether
  `FIREBASE_SERVICE_ACCOUNT` exists before relying on deploys.
- **Next:** phase 4.

### Session 4, continued — phase 4

- Shipped phase 4: the categories step (`pages/admin/steps/CategoriesStep.tsx`;
  the bakers step moved to `steps/BakersStep.tsx`), `CategoryNameForm`,
  `CategoryList` (dnd-kit, handle-only drag), `ConfirmDialog` (native
  `<dialog>`) and `CookieImage`. Storybook serves `fixtures/plates` at `/plates`.
- Fixed a phone bug from phase 3: screen-reader-only text inside the stepper's
  sideways scroller escaped it (absolute position, non-positioned scroller), so
  phones laid the setup page out 700 px wide and zoomed out. The stepper is now
  `relative`, and the categories E2E asserts the page doesn't scroll sideways.
- E2E reorders with the keyboard and waits on dnd-kit's live-region
  announcements between keys; without that, keys get dropped.
- **Next:** phase 5.

### Session 4, continued — phase 5

- Shipped phase 5: `PlateEditor` (pointer events: one finger draws, moves and
  resizes; two fingers pinch-zoom and pan; keyboard arrows, Shift + arrows,
  Delete; **Add cookie** button) and the Cookies step, which reuses `Stepper`
  as its category picker and keeps the open category in `?category=`. Geometry
  helpers (`clampBox`, `moveBox`, `resizeBox`, `iou`, `readingOrder`) are in
  `packages/shared/src/geometry.ts`.
- Ground truth: `fixtures/plates/*.json` holds hand-checked boxes for all 17
  photos (labelled from overlays rather than in the editor; edges within about
  1%, soft or shadowed edges and the two ~1000 px photos are the least sure).
  `firebase/scripts/plates.test.ts` checks counts, bounds and reading order, and
  the seed now uses these boxes instead of a grid.
- Phase 6 note: Hugging Face is blocked by this sandbox's egress proxy, but
  MediaPipe's `magic_touch.tflite` (6.2 MB, storage.googleapis.com) downloads.
  The SlimSAM half of the spike may need to run in CI or on the owner's machine.
- **Next:** phase 6.

### Session 4, continued — phase 6

- Shipped tap-to-select with MediaPipe `magic_touch`: 92 of 95 fixture cookies
  box at IoU ≥ 0.8 when the model sees a crop of 60% of the long edge around
  the tap (results table in ARCHITECTURE.md → Tap-to-select). The model file
  is committed and served from Hosting; `lib/cookieFinder/` holds the lazy
  loader, `useCookieFinder` and the tested mask-to-box logic.
- `PlateEditor` takes a `tapToSelect` prop (loading / ready / unavailable), so
  stories use a fake finder and the component stays model-free.
- E2E "tapping each cookie boxes it" taps the five candy canes on the real
  photo and checks every box against ground truth.
- The spike harness (static server + Playwright, tapping ground-truth centres)
  lived in the session scratchpad; rebuild it from the description in
  ARCHITECTURE.md if the model changes.
- **Next:** phase 7.

### Session 4, continued — phase 7

- Shipped the Assign bakers, Voting and Results steps and live dashboard rows.
  New components: `BakerPicker`, `SharePanel`, `QrCode`. `EventCard` takes
  children for the live controls under its link.
- Opening results from setup is allowed (Q2: any order); only Open voting is
  gated by the checklist.
- E2E "an admin assigns bakers, opens voting and then results" covers the
  gate, the picker, the share panel and Open results from the dashboard.
- **Next:** phase 8 (voter flow; Q3: every category needs all its picks).

### Session 4, continued — phase 8

- Shipped the voter flow at `/event/:id`: anonymous sign-in, landing, one
  category per screen with progress, Back/Next and swipe, review, submit.
  New components: `CookieCard`, `CookieZoom`, `CategoryBallot`, `BallotReview`.
- Next stays disabled until a category has all its picks (Q3). The grid uses
  2 columns up to 4 cookies, 3 up to 9 and 4 above that.
- Ballot writes live in `lib/ballots.ts` rather than `lib/mutations.ts` so the
  voter chunk doesn't pull in Storage.
- After submitting, the voter sees "Thanks for voting!" (also after a reload).
  When results open, the page moves to `/event/:id/results`. While results are
  open, people who haven't voted can still vote, and a banner links to the
  results.
- A second submit is rejected by the rules (tested in phase 2). The UI shows
  "already voted" if one gets through.
- E2E: a full vote across 6 categories with a change from review and a reload,
  swipe (mobile), voting not open, unknown event.
- **Owner check:** Anonymous sign-in must be enabled in Firebase Auth for
  production (SETUP.md §1).
- **Next:** phase 9 (results page).

### Session 4, continued — phase 9

- Shipped the results page at `/event/:id/results`: the overall "Top bakers"
  leaderboard first, then every category's cookies with crop, cookie number,
  baker and points. Ties share a place and say "Tied 2nd". It updates live.
- New components: `StandingRow` (shared by both tables), `CategoryResults`,
  `BakerLeaderboard` and `Confetti` (hidden under reduced motion).
- `useResults(null)` subscribes to nothing. The page only listens once the
  event's status is `results`, because before that the rules deny the read and
  a denied listener ends. Before then it shows "The results aren't out yet",
  plus a Go vote button while voting is open, and switches over by itself.
- E2E: a new ballot on bake-off-2024 adds 3/2/1 points to the picked cookies
  live (mobile project only, since it changes shared seed data), plus the
  "not out yet" and unknown-event states.
- **Next:** phase 10 (launch polish).

### Session 4, continued — phase 10

- The voting grid gets more columns from the `sm` breakpoint (4 / 5 / 6), so a
  whole plate fits on laptops, tablets and phones held sideways.
- The 404 page is a card with a clearer hint for mistyped voting links.
- New `e2e/voter-a11y.spec.ts` runs axe (WCAG 2.1 AA + best practice) and a
  no-sideways-scroll check on every voter screen at 375 px. `axe-core` is now
  a declared dev dependency (it was only there through the Storybook addon).
- Free-tier budget re-checked with real bundle sizes (see ARCHITECTURE.md).
- **Left:** App Check (owner's call) and the owner's dry run on real phones.

### Session 4, continued — phase 11 spike

- Measured an on-device "find all cookies" (grid of tap-to-select taps). It found
  86/95 cookies with ~3 wrong boxes per plate and took ~14 s per plate on a laptop.
  Tapping is quicker, so nothing shipped; numbers are in ARCHITECTURE.md.
- Every phase is now done. What's left is the owner's: App Check decision,
  Anonymous sign-in check, and a dry run on real phones (Owner actions).

### Session 4, continued — phase 12

- New owner requirement: phone-to-laptop handoff across devices and admins. Live
  sync already held (every admin screen listens to Firestore, and the URL carries
  the step and plate). Two gaps fixed: plate edits now merge in a transaction, and
  bulk upload turns each photo into a "Plate N" category.
- Seed data has a second admin, `elf@example.com`, for two-admin tests.
- The E2E can't make two saves truly race on the emulators; the merge itself is
  unit tested in `packages/shared/src/cookies.test.ts`.

### Session 5 — 2026-10-14 (owner feedback)

- Errors show in a sticky banner at the top of the page and go to Sentry
  (`lib/monitoring.ts`; off unless `VITE_SENTRY_DSN` is set). Step tabs wrap
  instead of scrolling on wider screens.
- Voters see "Thanks" only once the server has their ballot (`watchSavedDoc`).
- Category cards (owner feedback): the name is an auto-saving text field, a trash
  icon deletes, and "Add a category", "Rename" and "Replace photo" are gone.
  Categories come only from uploaded photos. `CategoryNameForm` was removed; the
  E2E helpers for this live in `e2e/categories.ts`.
- Wide screens (owner feedback): pages span the screen with side padding; text,
  forms and lists stop at a readable width; tab rows never wrap and scroll only
  when they don't fit. The rule is in CLAUDE.md → Conventions.
- Phase 13: admins page and request + approve (see above).
- CI: owner chose to keep every check blocking; story tests and E2E now run as
  separate parallel jobs.

### Session 5, continued — category photo cards (owner feedback)

- Owner picked the photo-card grid from three mocked layouts (bigger rows, photo
  cards, big photo beside the name list). Each category is a card with the plate
  photo across it and the name field below; one column on phones, two or three
  where the list has room (container queries, so it follows the column, not the
  window). Reordering uses dnd-kit's `rectSortingStrategy`; arrow keys move
  spatially, so on wide screens a card moves left/right.
- Hovering a plate photo with a mouse shows it up to 720 px wide beside the card
  (`PhotoZoom`, placement in `previewPlacement.ts`, kept inside the window);
  clicking or tapping opens the full photo in a dialog.
- E2E: reloads in `admin.spec.ts` go through `reloadWhenSaved` (waits on
  Firestore's pending writes via an emulator-only `window.writesSavedForTests`);
  a plain reload sometimes dropped a rename or reorder still in flight.
- Seen once locally under load, not fixed: "an admin boxes the cookies on a plate"
  can miss the box-resize width check (admin.spec.ts, the `second.boundingBox` poll).

### Session 5, continued — one Cookies step (owner feedback)

- Mocked two layouts (baker chips above the photo; baker list with thumbnails) across
  every state; built the chips (recommended). `AssignStep` and `BakerPicker` are gone;
  `SETUP_STEPS` no longer has `assign`, and `setupProgress` adds `boxed` for the
  Voting checklist. Old `?step=assign` links fall back to the opening step.
- Fixed the jump: with no `?category`, the step used to pick "the first plate with no
  cookies", which changed as soon as one was boxed. It now pins the opening plate.
- E2E: `admin.spec.ts` tags with the chips and reassigns through the menu;
  `handoff.spec.ts` reads the plate tabs as "Plates".
- Not done: type-to-filter in `BakerMenu` (it scrolls past ~6 bakers); add it if
  rosters get long. A plate counts as done once every boxed cookie has a baker,
  even if some cookies on it aren't boxed yet (the app can't tell).

### Session — 2026-10-14 (condense the Cookies step)

- Shipped the removals the owner asked for: `PlateEditor` is now just the photo.
  Drag-to-draw is gone: a tap adds a box to fit by hand when tap-to-select finds
  nothing, and dragging empty photo pans. Hints float over the photo. A
  focus-only Add cookie button keeps a keyboard way to add a box.
- Two rounds of mocks ("Cookies Step Header Mocks", then "Cookies Step
  Navigation Mocks"). The owner mixed them: event name in the red bar (D),
  prompt on the photo (C), photo fits the window (A), steps as a progress
  stepper (round 2, option 2) and plates as photo thumbnails (round 2, option 1).
  He found steps, plates and bakers sharing one chip style "a big mess", and
  didn't want Next plate in the plate row.
- `AppBarContent` portals page content into the red bar; `Stepper` is now the
  progress line (phones show only the current step's name); `PlateTabs` is new.
  At 1920 × 960 the photo is 596 px tall and nothing scrolls; at 375 px the
  whole step fits in 740 px.

### Session — 2026-10-14 (festive Spotlight ballot)

- Four mock directions (gallery, spotlight, tap-the-plate, feed); the owner
  picked Spotlight for its photo size and found the first version's voting
  "clunky". Round two moved the thumbnails above the photo, added finger
  swiping, and tried two kinds of vote buttons; the owner chose three medal buttons
  whose text updates ("Not given yet", "Now on #2", "Tap to take back").
  Round three dropped the line under the photo and kept medals from being
  clipped; round four centred the laptop thumbnails on their own row.
- Medals are now places, not an ordered list: `CategoryPlaces` has a slot per
  medal with gaps until all are given (`awardPlace`, `allPlacesGiven`). The
  ballot sent is unchanged.
- The page fills the window: at 375 × 740, 1366 × 680 and 1920 × 960 nothing
  scrolls (screenshots in the project's `screenshots/spotlight-ballot`).
- Swiping now moves between cookies, so swiping between categories is gone;
  Back and Next do that. Phones show an icon-only Back so long category names fit.
- Notes for next time: the carousel ignores the cookies it passes while the
  arrows or thumbnails scroll it (`target` in `CookieCarousel`); without that a
  smooth scroll reported cookies on the way and undid the move.

### Session — 2026-10-14 (festive waiting room)

- Five clickable mocks (snowman, snow globe, oven, gingerbread dance party,
  catch-the-cookies game); the owner kept the first three, shown at random and
  re-picked on refresh, and dropped the "Tap Frosty" hint so the reactions are
  a surprise.
- Voters can now change a category after sending their ballot, until results
  open: rules allow an update while `voting`, keeping `submittedAt` and setting
  `updatedAt`. `onBallotCreated` became `onBallotWritten` (the CI deploy's
  `--force` removes the old function).
- The category screen moved out of `BallotFlow` into `CategoryStep` so the
  ballot and the waiting room share it. `BallotReview` now says votes can be
  changed until results open.
- Scene animations are theme keyframes (`--animate-snowman-*`, `globe-shake`,
  `oven-*`, …) plus four illustration colours (`carrot`, `dough`,
  `gingerbread`, `gingerbread-shade`). The snow globe's flakes are a small
  requestAnimationFrame loop that stops once the snow settles.
- Notes for next time: the voter a11y E2E can catch the carousel's swipe hint
  mid-fade (`color-contrast: .bottom-5`); it passed on the re-run.

### Session — 2026-10-14 (shuffle cookies per voter)

- Each voter sees every category's cookies in their own order: `stableShuffle`
  in `packages/shared`, applied in `VoterEventPage` so the ballot, review and
  waiting room all agree. Seeded by uid + category id, so it's stable across
  reloads and edits from the waiting room; ordered by a hash of each cookie id,
  so admin edits mid-vote don't reshuffle.
- Voter numbers `#1…#n` follow the shuffled order, so they don't match the
  results page's plate numbers. The results E2E now checks a category's total
  points (+6) instead of specific cookies.

### Session — 2026-10-14 (no cookie numbers for voters or results)

- Owner: "not even bother numbering the cookies". The big photo's `#n` badge
  and the results' "Cookie #n" subtitle are gone; medal buttons say "On another
  cookie" instead of "Now on #2" (owner picked this over a tiny photo).
- Screen-reader labels ("Show cookie 3", "Cookie 3") stay, by position on the
  voter's screen, so E2E selectors are unchanged. Admin plate editor keeps its
  numbers.

### Session — 2026-10-14 (no flash after changing a category)

- Bug: "Save my picks" in the waiting room flashed the ballot's start page.
  `watchSavedDoc` reported the ballot as missing while the change was a pending
  write, so `VoterEventPage` briefly showed `BallotFlow`. It now keeps the last
  server-accepted version during a pending write (still `null` for a ballot
  that's never been accepted, so "Thanks" still waits for the first send).
- The waiting-room E2E watches the DOM while saving and fails if "Start voting"
  appears at all.

### Session — 2026-10-14 (festive results: ornaments)

- Owner picked "Ornaments" from three mocks (artifact "Ornament Results Mockup"):
  one slide per category, top three hanging from a garland, swipe or tap a
  category; then Top bakers; then All results, one scrolling list replacing the
  per-category "See all" idea.
- Timed reveal (owner: no tapping to open, about 5 s): drop on unrolling strings
  hooked onto the garland, then 3rd, 2nd, 1st with drumrolls, confetti for the
  winner. Plays once per slide; leaving or Skip opens it; reduced motion starts open.
- Tapping an open ornament or a row in All results shows the cookie's votes. The
  tally now stores `votes` per cookie and `ballotCount` per category.
- E2E: the ornaments sway forever, so specs switch on reduced motion
  (`page.emulateMedia`) before clicking one.
- Deferred to its own thread ("Bakers list on results"): All results' baker card
  listing every baker, tapping one to list their cookies and points.

### Session — 2026-10-14 (bakers on All results)

- Owner approved the mock "Baker Results Mockup" (option B, with the points bar).
  All results now opens with the **Bakers** card (renamed from "Every baker"): each
  baker's best cookie, rank, cookie count and total. Tapping a baker, or their Top
  bakers ornament, opens `BakerBreakdown`: their cookies best first with category,
  place and points, under a points bar split per cookie.
- The bar is interactive (owner asked for it to be delightful): hovering or tapping a
  piece grows it, fades the rest, shows a bubble with the category, points and share,
  and lights up the row, whose colour dot springs open into a glowing side strip.
  Hovering a row lights up its piece.
- A cookie row opens its `VoteBreakdown` on top of the baker's pop-up (both are native
  modal dialogs, so they stack). Results from before vote counts were kept show the
  rows without buttons.
- New shared helper `bakerCookies`; `Ornaments`/`RevealSlide` take a `selectHint` so
  the Top bakers slide says "Tap a baker to see their cookies".

### Session — 2026-10-15 (cookie loading spinner)

- Owner reported spinners sitting in the top-left corner and asked for a festive one.
  Cause: `Spinner` was an inline element, so the pages' `mx-auto mt-12` did nothing.
- Four options mocked up ("Cookie Spinner Options" artifact); built **Nom nom**: bites
  are masked out of a chocolate-chip cookie one by one, crumbs fall, it pops back whole.
  Under reduced motion it's a still cookie with one bite.
- `Spinner` gained `layout`: `inline` (buttons, hints), `section` (centred in its
  container, label shown) and `screen` (centred in the screen under the app bar).
  Every loading state uses it, including the pre-route `LoadingScreen` (was a bouncing
  emoji). New `nom-*` keyframes in theme.css.

### Session — 2026-10-15 (late voters see their picks first)

- Owner asked for stragglers to vote after results open; that already worked (rules
  accept ballots in `results`, the ballot shows a "Results are open" banner). The ask
  that remained: a late voter lands on a summary with a **View results** button
  instead of jumping straight to the results.
- `VoterEventPage` remembers a ballot sent during `results` in this visit and shows
  `WaitingRoom`, which in `results` says "Thanks for voting!", links to the results
  and shows `PicksSummary` read-only (`onEdit` is now optional). Earlier voters still
  move on to the results by themselves; a reload goes straight to the results.
- Results page: someone with no ballot sees a gold "Haven't voted yet? Vote now" link
  under the heading (owner said yes). It calls `useVoter`, so visiting the results
  link signs a browser in anonymously, like the voting link does.
- E2E: the late-vote test in `results.spec.ts` now starts from Vote now, goes through
  the summary, and checks the link is gone once they've voted.

### Session — 2026-10-15 (cookie arrow buttons)

- Ballot carousel arrows: the `‹`/`›` text glyphs sat low and left in the circle, so
  they're now an SVG chevron on a 24×24 grid, centred by construction. They tint to
  `primary-subtle` on hover and shrink a little when pressed.
- App-wide: Tailwind v4 dropped `cursor: pointer` on buttons, so a base rule in
  `index.css` puts the hand back on every enabled `button` and `[role=button]`.
- Story `CookieCarousel/ArrowIsCentred` checks the chevron's centre against the
  button's and the pointer cursor.

### Session — 2026-10-15 (stale chunks after a deploy)

- Bug: a voting tab opened before a deploy showed React Router's "Unexpected Application
  Error! Failed to fetch dynamically imported module …AdminHomePage-….js" when the app
  title was tapped, because that build's chunk was gone from Hosting.
- Lazy routes now reload the page once on a chunk-load error (`lib/staleChunk.ts`);
  other page errors get a friendly "Oh, crumbs!" card (`RouteErrorPage`) instead of the
  developer screen. Hosting sends `no-cache` for everything but hashed assets.
- The app title on voter pages (`/event/:id/…`) now goes back to that event instead of
  the admin sign-in at `/`.
- Unit tests now unmount between tests (`afterEach(cleanup)` in `src/test/setup.ts`);
  before, renders piled up in one document.
- Considered making missing `/assets/**` return a real 404 (`"source": "!/assets/**"`
  on the SPA rewrite works in the emulator) but left it: if production Hosting read the
  glob differently, every voter link would 404. The reload handles both cases.

### Session — 2026-10-15 (alignment audit)

- Owner spotted the voting page's event name sitting off the "Cookie Voting" baseline
  and asked for an audit. Screenshotted every page at 375, 1024 and 1500 px and fixed:
  - App bar: items share a baseline; one `AppBarTitle` (› + name, one style) replaces
    three hand-styled titles.
  - `Button`: labels that wrap stay centred and balanced.
  - Ballot: the Next button is as tall as the medal buttons.
  - `EventCard` badge on the title's baseline; `Stepper`'s first circle on the column
    edge; baker/admin list rows have even insets.
  - `ConfirmDialog` renders into `<body>`: a closed dialog at the end of a `space-y`
    card gave the Results and Voting steps a doubled bottom gap.
  - Results ornaments keep 72 px for the 1st-place tag, which overlapped the slide
    dots on short phones.
- Added an alignment checklist to CLAUDE.md → Conventions.
- Owner rejected three proposed changes as intentional spacing: narrowing the app bar
  to the voter column, pulling ghost buttons ("Sign out", ballot Back) flush with the
  edge, and centring category-card controls on the name field alone. Reverted.

### Session — 2026-10-15 (feedback button)

- Owner asked for a way to leave feedback or report a bug with screenshots. Picked
  Sentry's feedback widget (already used for errors) with session replay for phones,
  where Sentry offers no screenshots; no GitHub issue copying. See ARCHITECTURE.md →
  Errors → Feedback.
- 💬 _Feedback_ in the app bar (`FeedbackButton`, icon only under 640 px), only in
  deploy builds. Form and replay load lazily from Sentry's CDN.
- To read reports: Sentry connector, org `tytaniumdev`, project `cookie-voting`,
  query `issue.category:feedback`; a report links its replay.

### Session — 2026-10-15 (bot protection)

- Owner asked whether bots could flood the voting link. Today a script can mint
  anonymous accounts and cast one ballot each; the only brake is Firebase Auth's default
  sign-up limit of about 100 new accounts per IP per hour.
- Added App Check with invisible reCAPTCHA Enterprise (`lib/firebase.ts`), on in
  production and preview builds when the `RECAPTCHA_SITE_KEY` secret exists; never on
  the emulators. Enforcement is the owner's console switch (SETUP.md §7), Firestore
  only: photos load as plain download URLs that would fail under Storage enforcement.
- Considered and not built: an admin tool to void a burst of suspicious ballots.
  Revisit if bogus votes ever get through.

### Session — 2026-10-15 (link previews)

- Owner asked for nicer cards when sharing links in
  iMessage and Signal (they showed a bare title and a compass icon). Added Open Graph +
  Twitter tags, a festive 1200×630 card image, an apple-touch-icon and a drawn cookie
  favicon (the emoji favicon didn't render for crawlers). Images come from
  `apps/web/scripts/render-share-images.mjs`. Per-event cards deferred (see
  ARCHITECTURE.md → Design system). iMessage caches previews per link, so a link shared
  before this deploy may keep its old card on that phone.

### Session — 2026-10-15 (stuck on submitting)

- Two iPhone voters reported (Sentry feedback) the ballot stuck on "Submit my votes" and
  the results stuck loading. Cause: the page moved on only when the ballot listener saw
  the ballot as saved, and Firestore counts a write as saved only once the listen
  connection catches up as well as the write's own answer. A stalled listen connection
  (phones, iOS especially) left the spinner forever with no error. Reproduced in E2E by
  holding every listen request; now the submit moves on when the write is accepted, and
  saved category changes show straight away.
- Anything still sending or loading after 10 s shows a "Still sending/loading" notice
  with Try again (reconnects Firestore) or Reload, and sends a Sentry warning
  (`Still waiting: …`), so stalls are visible and counted. Check those warnings
  if reports continue; forcing long polling (`experimentalForceLongPolling`) is the next
  lever if stalls turn out to be common.
- Not App Check: the builds the reports came from didn't initialise it, and it
  wasn't enforced.

### Session — 2026-10-15 (results on phones)

- Sentry feedback (COOKIE-VOTING-3, iPhone): the winner's tag was cut off by the slide
  dots under the results. Owner agreed: removed the dots from `SlideShow`. The tab row
  above (which scrolls, with the next tab peeking at the edge), swiping and the arrows
  on wider screens still show there are more slides.
- Also fixed on phones: the 3rd-place tag sat under the 1st-place ornament's cap and
  crown. The tall ornament layout now hangs 1st below the side tags (`SIDE_TAG_HEIGHT`,
  reserved in px like `TAG_HEIGHT`), shrinking the balls on short screens to fit.
- Owner noticed the results slides could be panned freely on a phone, which fought
  swipes and pull-to-refresh: the slide track scrolled up and down by the 12 px the
  ornaments' swing overflowed. Every sideways scroller (`SlideShow`, `CookieCarousel`,
  tab and chip rows) now sets `overflow-y-hidden`; rule added to CLAUDE.md.

### Session — 2026-10-16 (Sentry feedback round 2)

- COOKIE-VOTING-4 (iPhone): after "Submit my votes" the waiting room kept the review
  screen's scroll position, so the thanks started off screen and it looked like nothing
  happened. The app has no `ScrollRestoration`, and submitting swaps the page in place;
  `WaitingRoom` now scrolls to the top when it appears. E2E asserts it (failed before).
- COOKIE-VOTING-2 (results stuck loading) was already fixed by the stuck-submitting work
  above; marked resolved in Sentry.
- COOKIE-VOTING-5: a tester kept trying to pull the results pop-ups down to close them.
  The owner tried both mockups on a preview and picked a bottom sheet. New `BottomSheet`
  component: slides up from the bottom on phones, with a grab handle, and drags down to
  close (`useSwipeToClose`: touch only, and only when nothing under the finger is
  scrolled down). Wider screens keep the centred card. `BakerBreakdown` and
  `VoteBreakdown` use it. The owner also asked that only the baker's cookie list scroll:
  the sheet's `header` (name, rank, points bar) stays pinned. A mobile E2E drags the
  sheet with CDP touch events.

### Session — 2026-10-16 (browser toolbars match the page)

- Owner's iPhone screenshot showed cream Safari bars around the cranberry ballot. Safari 26
  ignores theme-color and tints from the html/body background, which was always cream.
  html/body now turn cranberry on `data-festive` pages; theme-color stays for Android
  Chrome and older Safari. Added safe-area insets and `color-scheme: light`. Details in
  ARCHITECTURE.md → Design system → Browser toolbars.
- `Confetti` now unmounts after it falls (Safari samples empty fixed layers).
- Fixed a pre-existing flake in `voter-a11y.spec.ts`: axe sometimes checked the swipe hint
  mid-fade; the test now waits for its animation to finish.
- Can't be verified in CI: check on a real iPhone (Safari 26) after deploy, with a fresh
  load. Owner then asked for all the app-like features offered (next session).

### Session — 2026-10-16 (app-like touches)

- Owner asked for all five ideas offered: web app manifest and home-screen icons, pinned
  app bar, screen wake lock on the results page, view transitions between ballot screens
  and voter pages, and a buzz on giving a medal (Android only). See ARCHITECTURE.md →
  Design system → App-like touches.
- Ballot and results heights now subtract the safe-area insets, for the standalone app.
- Two E2E steps scrolled before the next ballot screen rendered (the view transition makes
  the swap async); they now wait for the new screen's heading.
- Check on real phones after deploy: Add to Home Screen on iPhone and Android, the reveal
  keeping the screen on, and Safari 26's top bar on cream pages with the pinned bar.

### Session — 2026-10-16 (reliable auto-merge)

- PR #76 stalled: #77 merged a minute after its last push and left it conflicted, and
  GitHub runs no CI on a conflicted PR, so the waiting thread never woke.
- Repo now allows auto-merge, and `main` requires the five CI checks (not strict, admins
  enforced). Threads turn on squash auto-merge when they open a PR; see CLAUDE.md →
  Pull requests and merging. A two-hourly sweep fixes quiet PRs left conflicted or red.

### Session — 2026-10-16 (results cut off at the bottom on phones)

- The festive pages (ballot, results) stopped 1.5rem short of the screen's bottom edge, so
  the All results list was cut off mid-row above a red band. They now run to the edge
  (`festiveScreen.ts`) and keep that space inside instead: the list scrolls under it.
- Ornament tags assumed one height: a tie's "Tied 1st" line and "pts in all" wrapping on
  a ball-wide tag pushed the winner's tag off the bottom. Tags are now one line per row
  (wider than the ball if needed, never past the edge) and the layout reserves the tie
  line (`layoutOrnaments` `ties`).

### Session — 2026-12-05 (event-readiness tests)

- Owner asked for an end-to-end test of every flow before the first big event. New
  `e2e/event-day.spec.ts` runs a whole event on the emulators: an admin builds it from an
  empty dashboard (bakers, two plates, tap to box and tag), three voters on their own
  phones (two at once), the live ballot count, one ballot per phone, each voter's own
  shuffle (checked against their stored ballot), opening results (the waiting voter moves
  over by themselves), a late voter (picks first, then results), fixing a mis-tagged
  baker mid-event, hiding results and closing voting. Every number on All results is
  checked against a tally worked out in the test from the stored ballots
  (`e2e/emulatorData.ts` reads the emulator over REST).
- Shared E2E helpers: `e2e/ballot.ts` (medals, voting every category, voter uid) and
  `e2e/resultsPage.ts` (All results rows and points).
- Production is never written to (CLAUDE.md). `npm run test:live` checks the live site
  read-only (config, sign-in, App Check loads, 404, manifest, link preview) and runs in
  the deploy job after each deploy. It never opens an event page, because that signs in
  anonymously and would create a user.
- No app bugs turned up. Test gotcha: wait for the Bakers step to render after creating
  an event before typing a name, or the field remounts and drops it.

### Session — 2026-12-06 (picks survive a reload)

- Event-readiness audit finding: a voter's picks lived only in React state, so a reload
  before submit (iOS dropping the tab, pull-to-refresh, a deploy's stale-chunk reload)
  lost them. `lib/ballotDraft.ts` now keeps the unsubmitted picks and the current screen
  in `localStorage` per event and voter; `BallotFlow` restores them on load and clears
  them once the server has the ballot. A restored review whose picks are no longer
  complete (an admin removed a cookie) opens the first incomplete category instead.
- Tests: `ballotDraft.test.ts` (per event and voter, bad data, blocked storage) and the
  E2E `picks survive a reload before the ballot is sent`.

### Session — 2026-12-06 (setup docs brought up to date)

- SETUP.md opens with what's done and what's open; each done section says so with its
  date. ROADMAP owner actions ticked to match. Verified from the repo and live checks:
  deploys, Storybook on Pages and auto-merge settings; the rest from earlier sessions.
- New SETUP.md §8 (auto-merge and branch protection, done) and §9 (adding admins: ask +
  approve in the app, or add by Google email; no console work).
- Still open for the owner: budget alert and bucket location, the old `FIREBASE_TOKEN` /
  `VITE_*` secrets (agents can't list repo secrets through the proxy, so unconfirmed),
  optional Cloud Vision API off, and a real-phone dry run.

### Session — 2026-12-06 (no error screen during deploys)

- Audit finding: a tab open during a deploy could flash "Oh, crumbs!" (Sentry
  COOKIE-VOTING-8). The `vite:preloadError` listener called `preventDefault()`, so the lazy
  `import()` resolved to `undefined` and `loadChunk` saw a TypeError, not a chunk error.
- Now the listener only reloads, `loadChunk` waits out any error once a reload has started,
  `RouteErrorPage` reloads on a chunk error instead of showing the card, and the reload
  lands on the page the link was heading to rather than the one it was tapped from.
- New E2E `deploy-reload.spec.ts` fakes the deploy by serving `index.html` for one chunk.

### Session — 2026-12-07 (multi-admin live sync check)

- Owner asked whether one admin can upload photos while another, on another device, boxes
  and tags cookies and finishes setup, with near-real-time updates. Audit: every admin
  screen reads through `onSnapshot` hooks in `lib/data.ts`; plate edits merge in a
  transaction; baker tags, roster and status are field-level writes. No gaps found.
- `e2e/handoff.spec.ts` now also covers the roster, baker tagging and opening voting across
  the two devices. Setup doesn't jump an admin to another step when someone else finishes
  one (by design); the stepper ticks update live instead.

### Session — 2026-12-08 (QA pass)

- Owner asked for a QA-team style pass: a written test plan (Claude Doc "CookieVoting QA
  test plan", 28 cases across admin, voter and navigation) run with scripted Chromium at
  375 and 1440 px on the seeded emulators.
- Fixed: ballot screens are history entries, so a phone's Back no longer leaves the site
  mid-ballot (and a category deleted mid-ballot no longer shifts the voter along); a
  category changed from the review returns to the review; the waiting room is read-only and
  says voting is paused while an admin has voting closed (it used to offer changes the rules
  then refused); a voter mid-ballot sees "paused, picks saved" instead of "not open yet";
  removing a baker with tagged cookies asks first; a file that isn't a photo gets a plain
  error; `/admin` goes to the dashboard; "Give out both medals" for 2-cookie categories.
- Left as is (noted in the plan): an iPhone's swipe-back with a results pop-up open leaves
  the results page (Android's back closes the pop-up); the voter "Event not found" page has
  no button (there's nowhere useful to send them); results can be opened from setup with no
  cookies (owner decision Q2: any status, any order).
- `e2e/admin.spec.ts` "adds categories" (drag reorder announcer) fails locally in the cloud
  container on `main` too; CI is the judge.

### Session — 2026-12-08 (Back navigation sweep)

- Owner asked to catch every bug like the QA pass's "Back leaves the site mid-ballot".
  Audited Back, Forward, reload and deep links on every route, step, sheet and dialog with
  scripted Chromium (Pixel 7 and 1440 px) on the seeded emulators. Rules now in
  ARCHITECTURE.md → Back, Forward and reload.
- Fixed: Back over any pop-up (results cookie/baker sheets, including stacked ones; photo
  zoom; confirm dialogs) closed nothing and left the page, on iPhone and laptops
  (`useBackToClose`); Back after creating an event showed an empty New event form; Forward
  after sending a ballot reopened a sent category's address; a late voter's Back from the
  results went to the event page, which only bounced them back to the results; admin step
  and plate changes now push history entries (owner decision), so Back returns to the
  previous step instead of the dashboard.
- Tests: `e2e/back-navigation.spec.ts`, `src/lib/useBackToClose.test.tsx`.
- Not changed: the `BakerMenu` popover in the plate editor doesn't take a Back entry
  (it's a menu, not a page-covering pop-up).

### Session — 2026-12-11 (close voting for good)

- Owner asked for a final "close voting" separate from opening results: results can open
  while late voters keep voting for a day or two, then closing voting makes it official and
  the voting link goes straight to the results for everyone.
- New event status `closed` (`packages/shared/src/status.ts`: `isVotingOpen`,
  `areResultsOpen`, `canChangeStatus`). Close voting opens results too; while closed, results
  can't be hidden (UI and rules), only **Reopen voting** (back to `results`). The old
  Close voting (back to `setup`) is now **Pause voting**.
- Tests: status unit tests, rules tests for `closed`, event-day E2E pauses, reopens and
  closes voting.

### Session — 2026-12-11 (rename events)

- Owner asked to rename an event from the admin pages and picked **both places**: a pencil
  on each card on Your events, and a pencil beside the event's name in the app bar inside
  the event. Both open `RenameDialog` (name field, Save, Cancel; Enter saves, Back/Escape
  close), wired through `pages/admin/useRenameEvent.tsx` and `renameEvent` in
  `lib/mutations.ts`. The rules already allowed an admin to change `name`.
- Voters' screens and the results show the new name live (they read the event doc).
- Tests: `RenameDialog`, `RenameButton` and `EventCard` stories; E2E renames from both
  places. Existing E2E `getByLabel('Name')` now uses `exact: true` (the pencil's
  "Rename …" label also matched).

### Session — 2026-12-12 (full-width results tabs and garland)

- Owner asked for the results page's category tabs and garland to run the full width of
  wide screens, 24 px from the edges, fading out instead of a hard cut; ornaments stay put.
- `SlideShow` (sm+): tabs row and slide track reach the screen edges (`mx-[calc(50%-50vw)]`);
  slide content and arrows stay in the `max-w-5xl` column. Tabs fade over their 24 px
  padding when they scroll. `AppLayout` clips sideways overflow (100vw counts a scrollbar).
- `Ornaments` `bleed` prop: garland drawn `100vw - 3rem` wide, faded ends; `layoutOrnaments`
  takes the garland's width so strings still start on its curve (unit test added).

### Session — 2026-12-12 (photos separate from categories)

- Owner asked to separate category creation from photo upload: a photo may be one baker's
  plate, and each cookie gets its category the same easy way it gets its baker. From the
  "Category Tagging Mocks" canvas they picked **B: say what the whole photo is**, and
  confirmed one category per cookie and migrating old events.
- Data: new public `plates` collection (`photo`, `cookies`, `cookieCategories`,
  `categoryId`), flat `cookieBakers` / `plateBakers` on `private/setup`; legacy category
  photos and `assignments` are read as before and moved over by `migrateLegacyEvent`.
  New `onPlateWritten` trigger recomputes results.
- UI: `BakerMenu` → `CookieMenu`, `BakerChips` → `TagChips`, new `WholePhoto`; voter
  components take each cookie's own photo (`PhotoCookie`).
- Tests: `plates.ts`, `plateTagging`, rules for plates, recompute when a cookie changes
  category, E2E for a baker's photo asking each cookie's category.
- Notes: category chips use pine; the mock's per-category colours were dropped (no tokens).

### Session — 2026-12-12 (bonus categories)

- Owner asked for a cookie to be in several categories via bonus categories, with a step
  that makes adding a normal category's cookies easy, a Select all button and an
  "Include in total vote results" option. Mocks: "Bonus Categories Mocks" canvas. Bonus
  points stay out of bakers' totals unless that option is ticked.
- Data: `bonus: { cookieIds, inTotal }` on the category doc; no rules or index changes.
- Tests: `cookiesByCategory`/`setupProgress`/scoring/tally input units, `BonusPicker`
  stories, E2E adds a bonus category with Select all in the admin flow.
- Deferred: reordering bonus categories (creation order for now); seed data has none.
- Note: `admin.spec.ts` "renames an event" is flaky in cloud sessions on `main` too
  (`page.reload` ERR_ABORTED).

### Session — 2026-12-13 (tags outside the boxes)

- Owner: the tag on a box covered the cookie, and boxes needn't show numbers. Each box is
  now a bare outline; its baker/category tag sits centred just below it (above when
  there's no room below on screen, inside only when neither fits), drawn over other
  boxes. The cookie menu says "Who baked this cookie?" / "Delete this cookie".
- Pinch zoom already worked (two fingers, trackpad pinch, wheel); added a guard that
  cancels Safari's `gesturestart`/`gesturechange` on the photo so an iPhone zooms the
  photo, not the page. Asked the owner which device pinch failed on.
- Tests: `TagsOutsideTheBox` story. Locally, `admin.spec.ts` category reorder and
  `setWholePhotoCategory` were flaky under parallel load (different ones each run).

### Session — 2026-12-13 (bonus categories before photos)

- Owner asked to make bonus categories before any cookie photos are in. "+ Add a bonus
  category" is no longer disabled; with no tagged cookies its card says to come back once
  cookies are tagged. Voting already waits for every bonus category to have cookies.
- Tests: E2E adds a bonus category on a new event with no photos.
- Owner then asked for an "Every cookie" option (`bonus.allCookies`): every cookie in a
  normal category is in it, including ones tagged later. Unit tests in `plates`/`setup`,
  E2E ticks it.

### Session — 2026-12-13 (faster CI and deploys)

- Owner asked to speed up deploys (run 49043093531 took 5 m 27 s from merge to live).
  Where it went: E2E desktop 3 m 45 s (npm ci 50 s, tests 2.1 min on 2 workers), then
  the deploy job 1 m 36 s (build 14 s, installing gcloud 20 s).
- Changes (no check dropped or made optional): `.github/actions/setup-deps` restores
  `node_modules` from a lockfile-keyed cache instead of running `npm ci` in every job;
  each E2E profile runs as two Playwright shards (`E2E_SHARD`), and two small
  "End-to-end tests (Chromium, …)" jobs keep the check names branch protection requires;
  on `main`, `build-production` builds the bundle while the checks run and `deploy` only
  uploads it; the bucket CORS update (and gcloud) moved to its own `storage-cors` job
  beside the deploy.
- Note: a red shard turns both E2E summary checks red (a matrix's result covers all its
  legs); the shard job names show which profile failed.

### Session — 2026-12-13 (cookie previews beside the photo)

- Owner asked to see the selected cookies cut out of the photo, ideally beside it, to
  catch boxes that cut a cookie off. New `CookiePreviews`: each box as voters see it
  (`CookieThumb`), captioned with its tag. A column as tall as the photo on its right from
  `lg` up (scrolls when full; the photo hugs it), a sideways-scrolling row under the photo
  on phones. Read-only for now.
- Tests: stories (row, beside photo, no captions, empty); E2E checks a preview per box.

### Session — 2026-12-13 (tap a cookie, then pick baker and category)

- Owner found the two chip rows on a mixed photo confusing and asked to tap a cookie, then
  pick its baker and category, with categories showing what that baker already has rather
  than what's on the tray. He chose to keep chips on one-baker/one-category photos.
- Mixed photos: no chip rows; a new box opens `CookieMenu`, baker first, then category
  with ticks for the baker's categories event-wide. Chip ticks and suggestions on the
  other photos count the whole event too. Done banners name the baker or category.
- Tests: `plateTagging` units, `CookieMenu` stories, E2E for the mixed photo menu.

### Session — 2026-12-13 (no ballot start page)

- Owner asked to drop the voter start page ("Start voting" and the category list) and go
  straight to the cookies. The voter link now opens on the first category (`screenFor(null)`
  is 0, no `LANDING`); the first category has no ← Back unless opened from the review.
- Owner chose (2026-12-12) that once results are open, someone who hasn't voted still goes
  straight into voting; the start page's "Results are open" banner went with it, so the
  voter reaches the results after voting. The Back edge noted in
  ARCHITECTURE.md (start page one Back later) is gone.
- Tests: `ballotScreen` units, routes test, E2E specs updated (no Start voting click).

### Session — 2026-12-13 (remove the Feedback button)

- Owner asked to remove the 💬 Feedback button from the app bar (and the results page's
  phone copy). `FeedbackButton` is gone, and so are Sentry's feedback and session-replay
  integrations, which only served it. Error reporting and tracing are unchanged.
- Results page on phones: the vote count is now a centred heading on its own.

### Session — 2026-12-13 (bonus categories on the ballot)

- Owner asked: Best overall shows each voter their 1st place picks and is always the last
  vote; bonus categories are optional (the button says Skip), have a single vote, and sit
  on a gold page.
- New `bonus.fromFirstPlaces` (tick box "Pick from each voter's 1st places", on by default
  for a new "Best overall"); `withFirstPlaces` narrows its cookies per voter, the tally only
  counts a pick that is one of that ballot's 1st places. `maxPicksFor(n, bonus)` gives bonus
  categories one pick; `isComplete` lets them be skipped. `MedalButtons` says "My pick" with
  one medal; review and picks say "Skipped"; `VoteBreakdown` shows one place for bonuses.
- Choices made for the owner: Best overall's choices include 1st picks from earlier bonus
  categories too; Best overall can be skipped like other bonuses; existing bonus
  categories named Best overall need the new tick box ticked by hand.
- Tests: shared units (picks, first places, order, tally), `ballotScreen` units, stories
  (one pick, skipped review/picks, one-pick breakdown), E2E event day votes and skips Best
  overall and checks the tally; admin E2E covers the new tick box.

### Session — 2026-12-13 (See who made what)

- Owner asked for a "See who made what" button on the waiting page that shows All results
  with no vote counts, so people see who made each cookie before results open. Owner chose
  (decision card) that looking **locks the voter's picks**, after a warning.
- New `whoMadeWhat/live` doc written by `recomputeResults` beside the results; rules let a
  voter read it only once their ballot has `lockedAt`, and refuse pick changes after that.
- UI: `WhoMadeWhat` (Bakers card + category cards, no places or points), `WhoMadeWhatPage`
  on the festive page, `StandingRow` rank/points now optional, `PicksSummary` `note`.
- Tests: shared + web units, stories, rules (`who made what`, `locking picks`), functions
  emulator test, E2E `seeing who made what locks the picks first`.
- Deferred: existing events get the doc on their next recompute (any vote or edit).

### Session — 2026-12-13 (Skip button and big photos in who made what)

- Owner asked for the bonus page's Skip button not to use the main colour: it's now the new
  `outline` Button variant (takes the page's text colour), and turns green once a pick is made.
- Who made what: tapping a baker shows all their cookies big with their categories, and
  tapping a cookie in a category shows it big, in the new `CookiePhotos` sheet (on
  `BottomSheet`, so Back, swipe and the backdrop close it). Still no votes or points.
- Tests: `CookiePhotos` and `WhoMadeWhat` `TapToEnlarge` stories, Button `Outline` story.

### Session — 2026-12-13 (Stage slider)

- Owner kept pressing Open results / Close voting by accident, and asked for a 3-step slider:
  Voting open, Results open, Voting closed. New `StageSlider` component (drag the handle or
  use arrow keys; tapping a stage does nothing) and `StageControl` (maps event status, keeps
  the handle on the new stage while the confirm pop-up is up). Owner picked "drag, then
  confirm" on a decision card.
- Replaces the buttons on the dashboard cards, the Voting step and the Results step. Pause
  voting stays a ghost button on the Voting step; See results shows once results are open.
  The Results step keeps a plain Open results button only before voting opens.
- Tests: `StageSlider` stories (drag, tap does nothing, keys, closed can't go back to
  voting, disabled); E2E `slideStage` helper (`e2e/stage.ts`) used by admin and event-day.

### Session — 2026-12-13 (Choose your own in Best overall)

- Owner asked for a "Choose your own" option in Best overall beside the voter's 1st places,
  opening a large grid of every cookie. It's the first tile in the cookie row (so phones see it without scrolling); the grid is
  the new `CookieChooser` (on `BottomSheet`, now with a `wide` size). Tapping a cookie gives
  it the vote, closes the grid and shows it big, at the end of the row.
- `withFirstPlaces` adds the voter's own choice after their 1st places and sets `choices`
  (every cookie); `CategoryBallot` keeps the cookie on screen by id. The tally now counts
  any Best overall cookie, not only the ballot's own 1st places.
- Choices made for the owner: the grid is one flat grid in the voter's shuffled order (no
  category headings, no numbers shown); choosing the cookie that already has the vote keeps it.
- Tests: `ballotScreen` and scoring units, `CookieChooser` and `CategoryBallot`
  `ChooseYourOwn` stories, E2E event day has a voter choose their own.

### Session — 2026-12-13 (war room)

- Owner asked for a fun "war room": live ballot count, where votes come from on a US map,
  and how many people have the site open, without logging anything sensitive. Owner picked
  city dots from the internet address and asked to store the most precise data the lookup
  gives, and for ballots without a location to keep working.
- Location: `recordVoteLocation` (onCall, 512 MiB) reads `X-Forwarded-For`, looks it up in a
  bundled GeoLite2 City `.mmdb` (`maxmind` reader) and writes `votePins/{auto}` with
  `{ createdAt, location }`, no uid; an empty `votePinMarkers/{uid}` (unreadable) makes it once
  per ballot, and it needs a ballot. The web calls it fire-and-forget after `submitBallot`,
  with the Functions SDK lazily imported. The deploy downloads the database when the MaxMind
  secrets exist (SETUP.md §10); without them pins have `location: null`.
- Voting now: Firestore heartbeat (`usePresenceHeartbeat`) rather than Realtime Database, so
  no new service or owner step; voter and results pages, every 60 s while visible, deleted
  when hidden; the war room counts `lastSeen` within 2.5 min.
- UI: `UsMap` (us-atlas Albers USA outlines + d3-geo, admin chunk only, ~44 KB gz) and
  `WarRoom` components with stories; `WarRoomPage` keeps the screen awake.
- Tests: shared `warRoom` units, `votePins` units against MaxMind's test database
  (`functions/test/fixtures`), emulator tests for pins, rules tests for pins/markers/presence,
  heartbeat hook unit test, E2E `war-room.spec.ts` (seeded pins, a voter shows up in Voting
  now, their ballot gets a pin).
- Next: once the MaxMind key is in, check a real ballot's dot after the deploy.

### Session — 2026-12-13 (war room locations without an account)

- Owner didn't want a MaxMind account and picked a keyless lookup API (ipapi.co). From a
  cloud machine ipapi.co rate-limits keyless calls on the first request (its docs ask for
  a trial account), so the function uses ipwho.is instead (keyless, HTTPS, 1,000 lookups a
  day per server address, commercial use allowed); owner asked on a decision card.
- `lookupLocation` sends only the address (skips private/loopback ones, so the emulators
  never call out), 3 s timeout, and any failure gives a pin with `location: null`.
  `VoteLocation` lost `accuracyRadiusKm` and `metroCode`, which ipwho.is doesn't give.
- Removed the `maxmind` dependency, its test database, the deploy download step and
  SETUP.md §10. Nothing for the owner to set up.
- Risk: the 1,000/day limit is per calling address, and Google's function servers share
  addresses, so another tenant could use it up; pins then just have no location.

### Session — 2026-12-13 (Cookies step laptop layout)

- Owner asked for a laptop layout that shows which baker is missing cookies. Mocks:
  https://claude.ai/artifact/4uBgzjRdn7awNVEAHDkMbt. From 1024 px wide (`lg`) the Cookies step has:
  - photos as a column of pictures down the left, no names, scrolling on its own, with
    Add photos pinned at its foot (`PlateTabs rail`) and Delete on the selected photo;
  - two centred rows over everything (`TaggingProgress`): every baker as "Name – N" (their
    cookies event-wide, gold at 0), then every category, filled in for the ones the selected
    baker has a cookie in;
  - each row starts with a dashed "This photo: …" chip (`WholePhotoChip`) for the whole
    photo's baker/category; it stays put while only the chips after it scroll.
- The selected baker is the suggested one on a one-category photo, else the chip tapped,
  the photo's baker, the last baker tagged, this photo's first baker, or the first on the
  roster. On a one-baker photo, tapping a category still picks the next one (dashed).
- Phones keep the old layout (`useMediaQuery(WIDE)` picks which controls render, so
  labels aren't duplicated in the DOM).

### Session — 2026-12-13 (iPhones stuck loading the voter page)

- Sentry COOKIE-VOTING-B: 18 "Still waiting: Loading the event" warnings from Dec 12,
  6:15 PM PT on, all iOS (Safari, Chrome and Firefox for iOS, one iPad); Android Chrome had
  similar traffic and none. Breadcrumbs: App Check, sign-in and Firestore's listen requests
  all answered 200, then nothing reached the page for 10 s.
- Cause: a WebKit bug with streamed answers (firebase-js-sdk#9789: Safari 26.4+ holds the
  end of a streamed answer until the next keep-alive). Firestore's browser build streams
  with fetch by default.
- Fix: `initializeFirestore` with `experimentalForceLongPolling` when `isWebKit(userAgent)`
  (`lib/webkit.ts`, unit-tested). Other browsers keep the default. New E2E
  `iphone-connection.spec.ts` runs a vote with an iPhone user agent and checks every listen
  answer is long polling (`CI=1`).
- Not changed: a few sessions signed in anonymously twice (second account a few seconds
  after the first, cause unknown), and a ballot read that fails still shows as loading.
  Watch COOKIE-VOTING-B after the next event; if stalls continue on iOS, look there next.

### Session — 2026-12-13 (catching problems that aren't crashes)

- Owner asked for monitoring that catches problems like Saturday's slow iPhone loads.
  Before: only crashes, admin save errors and 10 s "still waiting" warnings reached
  Sentry; failed votes, failed listener loads and admin sign-in/create/rename failures
  were shown but not reported, traces were sampled at 10%, and the one email alert was
  for high-priority issues (it fired for harmless view-transition AbortErrors).
- Now: `ux`-tagged reports for failed actions, failed loads and slow waits; `ui.wait`
  spans time every spinner and send; full tracing with web vitals; Firebase console
  warnings as Sentry logs; view-transition AbortErrors ignored. Details in
  ARCHITECTURE.md → Errors.
- Sentry alerts (made in Sentry, not in code; email the owner, production only): "new
  problem for voters", "voter problem keeps happening (5+ in an hour)", and "pages or
  waits getting slow" on two metric monitors (spinner p75 > 3 s, LCP p75 > 4 s).
- The slow iPhone load itself is fixed in its own PR, not here.
- Same day, after deploy: one test vote on an iPhone emailed three alerts. The LCP p75
  monitor fired on a single 6.9 s page load, the old high-priority alert emailed the same
  metric issue again, and the ballot listener reported "permission denied". That page
  signed in anonymously twice, 3 s apart, and the listener for the first account was
  denied once the second took over; the page recovered by itself. Changes: monitors now
  count slow loads and waits (3+ in an hour), the old alert skips `ux` and metric issues,
  and `useBallot` retries a denied read (`lib/retryDenied.ts`). Still open: why a voter
  page sometimes signs in anonymously twice.
- Later that morning, both monitors fired on real first visits (three Android, one iPhone):
  the event spinner ran 4–4.8 s and LCP 5–9 s. Traces show about 3 s waiting for App
  Check's reCAPTCHA token before Auth or Firestore send anything; return visits take
  0.5 s. Owner chose to keep App Check enforced: `index.html` now preconnects to the
  reCAPTCHA, App Check and Firestore hosts, and the monitors alert past 5 s (spinner) and
  6 s (LCP) instead of 3 s and 4 s.

### Session — 2026-12-13 (here now dots)

- Owner asked for people with the page open to show on the map too, not only ballots.
- New `joinWarRoom` callable: same ipwho.is lookup, creates `viewers/{randomId}`
  `{ location, lastSeen }` and returns the id; the tab keeps it in `sessionStorage` and
  refreshes `lastSeen` each minute while visible (`useWarRoomVisit`, replacing
  `usePresenceHeartbeat` and `presence/{uid}`). The random id keeps visits unlinkable to
  ballots. Rules: admins read; anyone signed in may only bump `lastSeen` to now.
- War room: Voting now counts fresh visits; `UsMap` draws them as soft green dots under
  the ballot dots, with a legend. `useViewers` only listens to visits seen recently.
- Tests: rules (viewers), emulator (`addViewer`), hook unit tests (join once, reload
  keeps the visit, not-found rejoins, hidden stops), stories (here-now dots), E2E (a
  voter's visit exists with a random id that isn't their uid).

### Session — 2026-12-13 (no PR hosting previews)

- Owner asked to stop the Firebase hosting preview on every PR: the link comments were
  noise and he doesn't use them. Removed the `preview` job from CI. Nothing depended on it
  (no test ran against the preview URL and it wasn't a required check), so every check,
  the live deploy on `main` and the live-site checks after it are unchanged.
- Existing preview channels weren't deleted; they expire on their own (7 days).

### Session — 2026-12-13 (pinch to zoom the war room map)

- Owner asked to pinch and zoom the war room map on phones, where it's small.
- New `usePanZoom` hook (`lib/usePanZoom.ts`) with pure math in `lib/panZoom.ts`; `UsMap`
  zooms one SVG group and shows Zoom out while zoomed. See ARCHITECTURE.md → War room →
  Zoom for the gesture rules.
- Tests: unit (`panZoom.test.ts`), story `UsMap/PinchToZoom` (synthetic touches: one
  finger at fit isn't claimed, a pinch zooms about its midpoint, one finger pans when
  zoomed, Zoom out resets), E2E mobile (real CDP touches zoom the map, not the page).
- Next time: `PlateEditor` has its own pinch and pan code (pointer events, pixel views);
  it could move onto `panZoom.ts` if it's ever reworked.

### Session — 2026-12-14 (slow loads after the iPhone fixes)

- Sunday afternoon's slow-load alerts were all on the build with every fix (long polling,
  preconnect). Firestore itself answered fast. Where time went: the first visit's App Check
  reCAPTCHA token (p75 2.6 s, Android tail 3–7 s), and on the results page the timed
  reveal, which holds the cookie photo back several seconds, so most LCP-over-6 s loads
  were the reveal, not a slow page.
- The iPhone left on "Loading the event" (COOKIE-VOTING-H, 4:52 PM PT) went to the
  background about 1 s into loading: nothing ran for 14 s, then the page loaded in under
  a second when the voter came back. The 10 s timer fired on return, so "Still loading"
  showed just as the page finished, and the spinner's `ui.wait` span was cut to 164 ms
  when Sentry ended the page load.
- Changes: `useTakingLong` and `useTimedWait` count only time on screen
  (`lib/usePageVisible.ts`), and `startWait` makes each wait its own transaction.
- Not changed: App Check stays enforced (owner decision, 2026-12-13).
- Owner chose to stop the slow-page (LCP) monitor counting results pages. Page loads that
  end on the results page are named `/event/:eventId/results` (`namePageLoad`), and the
  monitor skips that transaction.

### Session — 2026-12-14 (voting stats)

- Owner asked for analytics on the voting page for next year: time to vote, drop-offs,
  devices. Compared Google Analytics, PostHog, Sentry and Plausible; free plans keep event
  data 30 days to 14 months, so the owner picked Firestore records, which last.
- New `events/{id}/voterStats/{randomId}` (anonymous, not the uid), recorded by
  `lib/voterStats.ts` and `useScreenTime`; device from `lib/device.ts`. New admin page
  `/admin/events/:id/stats` (Voting step → Voting stats) with `VotingStats`. Summary logic
  in `packages/shared/src/voterStats.ts`. See ARCHITECTURE.md → Voting stats.
- Tests: unit (`voterStats.test.ts`, `device.test.ts`, `useScreenTime.test.tsx`), rules
  (voter stats block), stories `VotingStats/*`.
- Next time: stats start with this release, so this year's earlier ballots aren't in them.
  A year-over-year comparison could put two events side by side.

### Session — 2026-12-14 (past years from Google Forms)

- Owner asked to bring the 2023–2025 Google Forms contests in so their results show on the
  results page; the owner tags the cookies. See ARCHITECTURE.md → Scoring → Past years.
- A one-off for those three years, not a general tool (owner). New:
  `packages/shared/src/formsImport.ts` (file format, label assignment, imported ballots), admin
  page `/admin/import` (`PastYearImport` component, `lib/importPastEvent.ts`), trigger
  `onImportedVotesWritten`, label on each box of an imported photo.
- Tests: unit (`formsImport.test.ts`, `tallyInput.test.ts`),
  stories `PastYearImport/*`, E2E `import.spec.ts`.
- Responses are private to the form owner, so the import files are built in the session
  from the CSVs the owner downloads and handed over in project files, never committed (the
  repo is public).
- Next time: the 2025 form's free-text "favourite overall" answers aren't imported.

### Session: wording audit (2026-12-14)

- Owner: nobody tastes anything (friends decorate cookies, photograph them, remote friends
  vote). Removed taste language (link preview, meta tags, manifest, `og-image.png`, the
  "Best tasting" bonus idea → "Cutest") and renamed **baker → artist** in all user-facing text
  (steps, tags, pop-ups, results, errors). Jokes and scenes (oven, "Nom nom") stay.
- Code, Firestore fields and URLs (`bakers`, `?step=bakers`, `bakerId`) keep the old name on
  purpose. Write new user-facing copy with "artist", never "baker" or anything about taste.

### Session: delete event (2026-12-15)

- Owner couldn't remove a test event. Added a trash can beside the pencil on each dashboard
  card; it opens a `ConfirmDialog` (danger) before deleting.
- Rules forbid clients deleting ballots and results, so the page deletes the plate photo
  files, then calls the `deleteEvent` callable (admin-checked, `recursiveDelete` with the
  Admin SDK). `recomputeResults` now skips (`skipped-no-event`) when the event is gone so the
  deletion's own triggers don't recreate `results/live`.
- Tests: `DeleteButton`/`EventCard` stories, `results.emulator.test.ts`, E2E `admin.spec.ts`.
- Owner step: none, but the new function deploys with the next CI deploy to `main`.

### Session — 2026-12-15 (letter picker on imported photos)

- The 2023–2025 events are live (imported 2026-12-14 through the owner's Chrome). Labels
  that followed box order landed on the wrong cookies, so the owner asked for a picker: on
  an imported photo each cookie's menu asks "Which letter?" / "Which number?" first, then
  the artist. Picking a label another cookie has swaps them. New boxes no longer get a label
  by themselves (`labelNewCookies` removed; `relabelCookie`, `labelQuestion`,
  `setCookieLabel`).
- Tests: `formsImport.test.ts`, stories `CookieMenu/ImportedPhoto*`, E2E `import.spec.ts`.

### Session — 2026-12-15 (results page denied without an App Check token)

- Sentry COOKIE-VOTING-J/K/M (2026-12-14, one iPhone visit): the results page's event,
  categories and plates listeners were all "permission denied", though the rules let anyone
  read them. Both reCAPTCHA requests had failed, so App Check had no token and enforced App
  Check turned the reads down; the page showed "Something went wrong". App Check only tries
  again after 30 s, by which time the listeners had ended.
- `renewAppCheck()` (`lib/firebase.ts`) asks App Check for a token again; Firestore reopens
  its connection once one comes. `retryDenied` takes a `beforeRetry` step, and `data.ts`
  retries the voter pages' listeners with it (`retried`).
- Tests: `retryDenied.test.ts`. Not tested end to end: the emulators have no App Check.
