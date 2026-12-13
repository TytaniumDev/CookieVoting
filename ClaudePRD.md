# Product Requirements Document (PRD): CookieVoting

## 1. Introduction

**CookieVoting** is a web application for running cookie competitions. Admins create events, upload photos of cookie plates, run AI-based cookie detection, assign bakers to detected cookies, and control voting status. Voters join via a shared URL, rank their favourite cookies per category, and can view live results once the admin opens them.

The voting experience should be fun, festive, mobile-first, and responsive on desktop. The admin experience should be linear, guided, and low-friction.

---

## 2. Goals & Objectives

- **Streamline Competition Management**: Guided admin flow from event creation to results.
- **Accurate Cookie Identification**: AI detects individual cookies from plate photos, with admin correction tools.
- **Fair & Fun Voting**: Simple, ordered ranked-choice voting using Borda Count scoring.
- **Live Results**: Real-time aggregation and display of results as votes come in.

---

## 3. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend Framework | Next.js (React + TypeScript) | App Router |
| Hosting | Vercel | Free tier, zero-config deploys from GitHub |
| Database | Firebase Firestore | Real-time listeners, NoSQL |
| Auth | Firebase Auth | Google Sign-In (admins) + Anonymous Auth (voters) |
| File Storage | Firebase Storage | Plate images + cropped cookie images |
| AI Detection | Gemini Vision API (`gemini-2.0-flash` or latest equivalent) | Prompted to return bounding boxes/polygons |
| Cloud Functions | Firebase Cloud Functions | Server-side image cropping and Gemini API calls to avoid Vercel timeouts |
| Styling | Tailwind CSS | |
| Testing | Playwright | End-to-end and component testing |
| UI Explorer | Storybook | Deployed automatically to GitHub Pages |

All services should be used within their free tiers where possible.

---

## 4. User Roles

### 4.1 Admin
- Authenticated via Google Sign-In through Firebase Auth.
- Allowlisted by email address in Firestore (a `admins` collection containing allowed email addresses). Only emails on the allowlist are granted admin access after signing in.
- Can create and manage events, upload images, run detection, correct detections, assign bakers, manage the baker roster, and control event status.

### 4.2 Voter
- Joins via a shared event URL: `[domain]/event/[eventId]`
- Authenticated via Firebase Anonymous Auth. The anonymous User ID is used to enforce one submission per event per browser session.
- If a voter clears their browser or uses a different device, they can vote again. This is acceptable behaviour.
- Does not need to create an account or log in.

---

## 5. Data Models

### `admins` (collection)
```
{
  email: string
}
```
Document ID is the email address itself.

### `bakers` (collection) — Global
```
{
  id: string,         // Firestore auto ID
  name: string
}
```
Persists across events. This is the global baker roster.

### `events` (collection)
```
{
  id: string,         // Firestore auto ID
  name: string,
  status: "setup" | "voting" | "results",
  createdAt: timestamp,
  bakerIds: string[]  // Subset of global bakers assigned to this event
}
```

### `events/{eventId}/categories` (subcollection)
```
{
  id: string,
  name: string,
  order: number,      // For manual reordering
  plateImageUrl: string,      // Original uploaded plate image
  detectionStatus: "pending" | "running" | "complete" | "error",
  cookies: Cookie[]   // Array embedded in the category document
}
```

### `Cookie` (embedded in Category)
```
{
  id: string,         // UUID generated at detection time
  croppedImageUrl: string,
  boundingBox: { x: number, y: number, width: number, height: number },  // Normalised 0–1
  polygon: { x: number, y: number }[] | null,
  bakerId: string | null
}
```

### `events/{eventId}/userVotes` (subcollection)
```
{
  id: string,         // Firebase Anonymous User ID
  submittedAt: timestamp,
  votes: {
    [categoryId: string]: string[] // Array of ranked cookieIds: [firstChoiceId, secondChoiceId, thirdChoiceId]
  }
}
```

---

## 6. Admin Flow (Linear, Guided)

> **Change history (owner decisions; ARCHITECTURE.md has the details):**
> - **2026-10-13: bulk photo upload.** Plate photos are uploaded many at once, usually
>   from the admin's phone. Each photo becomes a category named "Plate N", renamed later
>   on any device; work carries on across phones, laptops and co-admins, kept in sync.
> - **2026-10-14: categories are photo cards.** Uploading photos is the only way to add a
>   category. Each is a card with its plate photo and an auto-saving name field; a wrong
>   photo is fixed by deleting the category and uploading again (no "Replace photo").
>   Hovering a photo enlarges it; tapping opens it full size.
> - **2026-10-13: no automatic detection.** Cookies are boxed by tapping them
>   (in-browser tap-to-select) or dragging a box; Step 4's Gemini detection is not built.
> - **2026-10-14: boxing and baker assignment are one step.** Steps 4 and 5 below are
>   merged into one **Cookies** step: tapping a cookie boxes it and tags it with the
>   highlighted baker (see Step 4–5 below). The admin stepper is now Bakers, Categories,
>   Cookies, Voting, Results; every step is reachable at any time (owner decision Q1).

The admin flow is strictly linear. Each step must be completed before proceeding to the next. A stepper/progress indicator in the UI reflects the current stage.

```
Create Event
    ↓
Manage Bakers (for this event)
    ↓
Add Categories (one or more; upload plate images)
    ↓
Box cookies and tag each with its baker (per plate; was "Run Detection" + "Assign Bakers")
    ↓
Open Voting
    ↓
Open Results
```

### Step 1: Create Event
- Admin enters an event name.
- A new event document is created in Firestore with `status: "setup"`.

### Step 2: Manage Event Bakers
- Admin sees a list of all bakers currently assigned to this event (initially empty).
- Admin can search/browse the global `bakers` collection and add bakers to the event's `bakerIds` array.
- Admin can also create a new baker here; new bakers are saved to the global `bakers` collection and immediately added to the event.
- Admin can remove bakers from the event (does not delete from global list).
- Admin can also skip this step and return to it later (before the Assign Bakers step, baker assignment must be complete).

### Step 3: Add Categories
- Admin enters a category name. The name input auto-suggests from category names used in previous events, ranked by frequency of use.
- Admin uploads a plate image. Accepted formats: JPEG, PNG. No strict size limit, but images are compressed on upload if over 5 MB.
- The original plate image is stored in Firebase Storage.
- Multiple categories can be added. Categories can be reordered via drag-and-drop (updates the `order` field).
- A category can be deleted if no votes have been cast yet.

### Step 4: Run Detection & Correct (per category)
- Each category has a **"Run Detection"** button. Detection does not run automatically on upload.
- When detection runs:
  1. A Firebase Cloud Function is triggered. The plate image is sent to the Gemini Vision API with a prompt asking it to identify individual cookies. The prompt must enforce `response_mime_type: "application/json"` and return an array of normalized bounding boxes (e.g., `[ymin, xmin, ymax, xmax]`).
  2. The Firebase Cloud Function processes the bounding boxes, crops each detected cookie from the original image, and saves the cropped images to Firebase Storage. This offloads the intensive cropping from the client/Vercel to a dedicated backend.
  3. The `cookies` array in the category document is populated with detected cookies and their `croppedImageUrl` and `boundingBox`/`polygon`.
  4. `detectionStatus` is set to `"complete"` on success or `"error"` on failure.
- **Correction UI**:
  - Admin sees the original plate image with bounding boxes/polygons overlaid.
  - Admin can **delete** a false detection (removes it from the `cookies` array).
  - Admin can **add** a new cookie by drag-selecting a rectangular region on the plate image; this creates a new cookie entry with a cropped image.
  - Admin can **merge** two cookies by selecting both and confirming; the merged result uses the bounding union of both and regenerates the crop.
  - No drawing of arbitrary polygons is required; rectangles are sufficient for all correction operations.

### Step 4–5: Box and tag cookies (per plate), as built since 2026-10-14
Replaces the two steps around it; kept above for history.
- The plate photo sits under a row of the event's bakers, with one baker highlighted.
- Tapping a cookie boxes it and tags it with the highlighted baker; the highlight then
  moves to the next baker (in roster order) without a cookie on this plate.
- Once every baker has a cookie on the plate, nothing is highlighted and nothing
  advances. The admin can tap extra cookies (a baker with more than one entry); each one
  opens the baker list so they pick who baked it.
- Tapping an existing box opens a list of bakers with its current baker marked; picking
  another reassigns it. The highlight follows: a baker left without a cookie on this
  plate becomes next again.
- Tapping a baker in the row makes them next, e.g. to skip someone who didn't enter
  this category.
- The plate never changes by itself. A **Next plate** button moves on; on the last plate
  it reads **Next: Voting**.
- Boxes can still be dragged, resized and deleted; a box with no baker (drawn before
  bakers were added, or whose baker left the event) is marked "Who baked this?".
- Every cookie must have a baker before voting opens.

### Step 5: Assign Bakers (per category) — superseded 2026-10-14, see Step 4–5
- For each category, admin sees all detected cookie crops.
- Each cookie has a baker assignment dropdown populated with the bakers on the event's baker list.
- The dropdown supports type-to-filter.
- Baker assignment is **mandatory** for all cookies before the event can move to voting. The UI should prevent advancing if any cookie is unassigned.
- One baker can be assigned to multiple cookies in the same category, but the default UX assumes one baker per cookie (e.g. the previously assigned baker is not pre-selected to nudge the admin to make an explicit choice).

### Step 6: Open Voting
- Admin clicks "Open Voting" on the dashboard.
- Event `status` changes to `"voting"`.
- Admin sees the shareable event URL: `[domain]/event/[eventId]`
- The dashboard shows a live count of total vote submissions for this event.

### Step 7: Open Results
- Admin clicks "Open Results" on the dashboard.
- Event `status` changes to `"results"`.
- Voting can still continue after this point; results update in real time.

---

## 7. Voter Flow (Wizard)

Voters access the app at `[domain]/event/[eventId]`. Firebase Anonymous Auth is initialised on page load; the anonymous User ID is used to track submission.

### Step 1: Landing
- _Owner change 2026-12-12: there is no start page. The voter link opens straight on the first category; the event name is in the app bar._
- If the voter has already submitted for this event (User ID found in `userVotes`), they are directed to the Waiting or Results screen depending on event status.

### Step 2: Voting Session
- One category is shown at a time, on a festive cranberry backdrop with falling snow. The voter moves between categories with Back and Next. A progress indicator shows which category they are on (e.g. "Category 2 of 5").
- Cookies have no numbers on the voter screens or the results page; the results show each cookie's photo and baker instead (owner decision 2026-10-14).
- Each voter sees a category's cookies in their own random order, which stays the same for them on every visit (so the first cookie isn't always the same one).
- Within each category, cookies are shown one at a time and as large as the screen allows ("Spotlight", owner decision 2026-10-14). Under the category name is a row of small photos of every cookie; tapping one shows it. The voter can also swipe the big photo sideways on a phone, or use the arrow buttons beside it, to move between cookies.
- Under the photo are three medal buttons: 1st, 2nd and 3rd place. Tapping one gives that medal to the cookie on screen, in any order. Each button says where its medal is: "Not given yet", "On another cookie" (tapping moves it to this cookie) or "Tap to take back". The cookie's medal shows in the corner of its photo and on its small photo.
- The Next button says how many medals are still to give ("Give out 1 more medal to go on") until every medal in the category is given. Confetti falls when the last one is.
- If a category has fewer than 3 cookies, the maximum selections adjusts to the number of cookies available.
- Votes are stored locally (React state) until final submission. Navigating between categories does not lose selections.
- A voter can go back and change their selections for any category before submitting.

### Step 3: Submission
- A review screen shows the voter's selections across all categories before final submission.
- On "Submit", the full vote object is written to `events/{eventId}/userVotes/{userId}`.
- If a document already exists for this User ID, submission is rejected (enforced by Firestore security rules).

### Step 4: Waiting
> **Change history (owner decision, 2026-10-14):** the waiting screen is festive: one of
> a dancing snowman, a snow globe or an oven of cookies, picked at random on each visit,
> each reacting when tapped (a surprise, no hint). Under it, "Your picks" shows the
> voter's picks as small cookie photos with medals. Tapping a category opens it to
> change the picks; saving returns to the waiting screen. Picks can be changed until
> results open, so the "no updates" rule in Step 3 and §9 now applies only from then.

- If event `status` is `"voting"` after submission, voter sees a waiting screen indicating results aren't available yet.
- The screen uses a Firestore real-time listener on the event document. When `status` changes to `"results"`, the voter is automatically navigated to the Results screen.

### Step 5: Results
- Voter sees the results screen (same as the public results view described in Section 9).

---

## 8. Scoring

Scoring uses the **Borda Count** method.

For each category, each voter selects up to 3 cookies in ranked order. Points awarded per voter per category:
- 1st choice: **3 points**
- 2nd choice: **2 points**
- 3rd choice: **1 point**

A cookie's total Borda score for a category is the sum of all points it received from all voters.

For the **overall baker score**, each baker's Borda points are summed across all categories they appear in. If a baker does not appear in a category, they receive 0 points for that category.

---

## 9. Results Page

Accessible at `[domain]/event/[eventId]` when event `status` is `"results"`. Also accessible to voters who have already submitted.

The page uses Firestore real-time listeners and updates live as new votes come in.

### Per-Category Rankings
- All categories are shown.
- Within each category, all cookies are ranked by Borda score (descending).
- Each entry shows: rank, cropped cookie image, baker name, Borda score.
- Ties are displayed at the same rank (e.g. two cookies tied for 2nd both show "2nd").
- Layout (owner decision 2026-10-14): festive, like the voting page. Voters swipe between categories (or tap a category's name). Each category's top three hang from a garland as ornaments showing the cookie's photo and baker. The first time a category is shown, a timed reveal of about 5 seconds opens 3rd, then 2nd, then 1st, with confetti for the winner. The last page lists every category's cookies in one scrolling list.
- Tapping a winner's ornament, or any cookie in the full list, shows its votes: how many voters put it 1st, 2nd and 3rd, how many left it out of their top 3, and the points each place earned.

### Overall Baker Leaderboard
- A single leaderboard shows all bakers ranked by their total Borda score across all categories.
- Each entry shows: rank, baker name, total score.
- Ties are shown at the same rank.

---

## 10. Admin Dashboard

The dashboard is the central hub after login. It shows:
- A list of all events (name, status, created date).
- Ability to navigate into any event to manage it.
- The current step in the admin flow for each in-progress event.

While an event is in `"voting"` or `"results"` status:
- Shows the live count of total vote submissions.
- Shows the shareable voter URL.
- Shows buttons to advance event status ("Open Results").

---

## 11. URL Structure

| Route | Description |
|---|---|
| `/` | Admin login / dashboard |
| `/admin/events/new` | Create event |
| `/admin/events/[eventId]` | Event management (stepper) |
| `/event/[eventId]` | Voter-facing landing + voting flow |
| `/event/[eventId]/results` | Public results page |

---

## 12. Security Rules (Firestore)

- **`admins` collection**: Read-only by authenticated users (to check allowlist). Write only by existing admins.
- **`bakers` collection**: Read/write by admins only.
- **`events` collection and subcollections**: Read by anyone (for voter flow). Write/update by admins only, except:
  - `events/{eventId}/userVotes/{userId}`: A user may **create** a document only if `request.auth.uid == userId` and no document already exists. No updates or deletes allowed.

---

## 13. Testing & Component Strategy

- **Component-Driven Development**: The web application must be built using small, isolated, and reusable UI components.
- **Storybook**: All UI components must be visualised and documented using Storybook. A CI/CD pipeline should deploy the Storybook instance to GitHub Pages.
- **Playwright Testing**: Playwright will be used for both end-to-end (E2E) testing of critical user flows (admin creating an event, voter submitting a vote) and visual/functional testing of individual components.

---

## 14. Non-Functional Requirements

- **Design Aesthetics & Theming**: The application must feature a fun, festive, Christmas theme. The design should utilize appropriate colours (reds, greens, golds), subtle snow animations, and festive emojis or imagery where appropriate. The design system must be built for easy iteration, meaning colors and core styles must be defined globally (e.g., as CSS variables or centralized Tailwind theme variables) so they can be easily swapped out across the entire application without needing to update individual component files.
- **Mobile-first**: All voter-facing screens must be fully usable on a 375px wide screen. Admin screens should be responsive but may be optimised for desktop.
- **Free tier**: The application must remain within the free tiers of Vercel, Firebase (Spark plan), and Gemini API usage under normal event loads (assumed: <200 voters per event, <20 categories, <50 cookies per category).
- **Infrequent use**: No expectation of continuous traffic. Firebase Firestore listeners should be properly unsubscribed to avoid unnecessary reads.
- **Image handling**: Plate images larger than 5 MB should be compressed client-side before upload. Cropped cookie images should be stored as JPEG at reasonable quality (e.g. 85%).
