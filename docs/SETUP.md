# Setup — reusing the `cookie-voting` Firebase project

The new app reuses the existing Firebase / Google Cloud project **`cookie-voting`**
(hosting at <https://cookie-voting.web.app>) instead of creating a new one. The
project is already on the Blaze plan with Firestore, Storage, Auth and Hosting
set up, so the owner only needs to verify a few settings and clear out what the
previous attempt left behind.

## Where things stand (2026-12-06)

The app is live at <https://cookie-voting.web.app> and every merge to `main`
deploys it. Most of this file is a record of what was done; only these are open:

- [ ] **Budget alert** and **bucket location** check (§1). Not confirmed yet.
- [ ] **Delete the unused `FIREBASE_TOKEN` and `VITE_*` repository secrets** (§2d).
- [ ] Optional: disable the Cloud Vision API (§2d).
- [ ] **Dry run** on real phones: create a small event, vote from two or three
      phones, open results.

Done:

| Step                                                   | Done       | Where |
| ------------------------------------------------------ | ---------- | ----- |
| Blaze plan, Google + Anonymous sign-in                 | 2026-10-13 | §1    |
| Old functions, Firestore data and photos deleted       | 2026-10-13 | §2    |
| First admin (`admins/` in Firestore)                   | 2026-10-13 | §3    |
| `FIREBASE_SERVICE_ACCOUNT` deploy secret, first deploy | 2026-10-13 | §4    |
| Storage rules may read Firestore                       | 2026-10-14 | §4e   |
| Storybook on GitHub Pages                              | done       | §5    |
| Sentry secrets in Doppler, synced to GitHub            | by 10-15   | §6    |
| App Check key registered, enforced on Cloud Firestore  | 2026-10-16 | §7    |
| GitHub auto-merge and `main` branch protection         | 2026-10-16 | §8    |

To do:

| Step                                              | Needed for        | Where |
| ------------------------------------------------- | ----------------- | ----- |
| MaxMind GeoLite2 key in Doppler, synced to GitHub | War room map dots | §10   |

To give someone admin access, see [§9](#9-adding-more-admins); it needs no
console work.

This file lists the steps only the owner can do. Agent sessions never touch the
real project: they build and test against the Firebase emulators with the
`demo-cookie-voting` project ID, and changes reach `cookie-voting` only through
the deploy job in CI (see §4).

## Known facts about the project

| Item                 | Value                                                                     |
| -------------------- | ------------------------------------------------------------------------- |
| Project ID           | `cookie-voting`                                                           |
| Hosting              | <https://cookie-voting.web.app> (the new app since 2026-10-13)            |
| Storage bucket       | `cookie-voting.firebasestorage.app`                                       |
| Old functions region | `us-west1` (new functions use the same region)                            |
| Web config           | Public; readable at <https://cookie-voting.web.app/__/firebase/init.json> |

The web config (API key, app ID, …) identifies the project; it is not a secret,
so it gets committed to the repo in phase 2. Access is protected by Auth and
security rules, not by hiding the config.

## 1. Check the basics (~5 min)

Blaze and sign-in are confirmed: functions deploy, and admins sign in with
Google and voters anonymously on the live site. The budget alert and bucket
location haven't been confirmed.

- [ ] **Blaze plan still active.** Firebase console → ⚙️ → _Usage and billing_ →
      _Details & settings_ should show Blaze. (The old app's Cloud Functions
      required Blaze, so it should be.)
- [ ] **Budget alert.** Google Cloud console → _Billing_ → _Budgets & alerts_ →
      create a budget for `cookie-voting` of **$1** with email alerts. It's a
      tripwire; expected spend is $0.
- [ ] **Storage bucket location.** Firebase console → _Storage_ → the bucket's
      location. The free quota (5 GB stored, 100 GB/month downloads) only
      applies to **us-west1, us-central1 or us-east1**. The old functions ran
      in us-west1, so it's probably us-west1. If it's anything else, costs at
      this scale are still cents per year; tell the next agent session so
      ARCHITECTURE.md records it.
- [ ] **Sign-in providers.** Firebase console → _Authentication_ → _Sign-in
      method_: **Google** and **Anonymous** enabled. Under _Settings_ →
      _Authorized domains_, `cookie-voting.web.app`,
      `cookie-voting.firebaseapp.com` and `localhost` are listed.

## 2. Clear out the previous attempt

**Done 2026-10-13** (a–c, from the owner's Mac): old functions, all Firestore
data and all bucket files deleted. Still open from (d): the old repository
secrets and, optionally, the Cloud Vision API. Kept for reference, and for a
fresh project. Why it mattered:

- The old **Cloud Functions are still deployed**. `processCookieImage` runs on
  every Storage upload and calls the paid Cloud Vision API for files under
  `uploads/`.
- The old **Firestore data uses the same `events/…` paths** the new app reads,
  in an incompatible shape, so old events would show up broken on the new
  dashboard.
- The old **security rules** allow any signed-in user, including anonymous
  voters, to write to test collections. They are replaced when the new rules
  deploy.

Install the Firebase CLI and sign in once: `npm install -g firebase-tools`, then
`firebase login`.

**a) Delete the old functions.** List what's deployed first; the names below come
from the old code and should match.

```sh
firebase functions:list --project cookie-voting
firebase functions:delete processCookieImage addAdminRole removeAdminRole confirmCookieCrops \
  --region us-west1 --project cookie-voting
```

Delete anything else the list shows too. Later, the new deploy workflow also
removes functions that aren't in the repo.

**b) Delete the old Firestore data.** This is irreversible. If you want to keep
anything, export it first (Firestore console → _Import/Export_).

```sh
firebase firestore:delete --all-collections --project cookie-voting
```

That clears the old `events`, `images`, `test_events`, `cookie_batches` and
`test_system` collections.

**c) Delete the old photos.** The plate photos worth keeping (every unique
one in `shared/cookies/`) are already saved in `fixtures/plates/`, so the
bucket can be emptied. Firebase console → _Storage_ → select every folder →
_Delete_. The new app hasn't uploaded anything yet, so the bucket should end
up empty. (With the Google Cloud CLI:
`gcloud storage rm --recursive "gs://cookie-voting.firebasestorage.app/**"`.)

**d) Optional tidy-ups**

- Google Cloud console → _APIs & Services_: disable **Cloud Vision API**;
  nothing will use it.
- GitHub → repo _Settings_ → _Secrets and variables_ → _Actions_: the old
  `FIREBASE_TOKEN` and `VITE_*` secrets are unused by the new workflows. Remove
  them once the new deploy workflow is running (phase 2).
- Your Google account may still carry the old `admin: true` custom claim. It's
  harmless; the new app ignores it.

## 3. Make yourself an admin

**Done 2026-10-13:** `admins/tywholland@gmail.com` exists. Only needed again on a
fresh project, after step 2b (which would delete it). To add anyone else, use
[§9](#9-adding-more-admins) instead.

Firebase console → _Firestore_ → _Start collection_ → collection ID `admins` →
document ID = **your Google account email in lowercase** → add a field
`addedAt` (type _timestamp_, now) → _Save_. Only the first admin needs this:
everyone else signs in and taps **Ask to be an admin**, and you approve them on
the app's **Admins** page.

## 4. Deploy credentials for GitHub Actions

**Done 2026-10-13:** the `github-deploy@cookie-voting.iam.gserviceaccount.com`
service account has the roles below and its key is the
`FIREBASE_SERVICE_ACCOUNT` secret; every merge to `main` deploys. Kept for
reference, and for a fresh project.

CI (`.github/workflows/ci.yml`) deploys to `cookie-voting` on every push to
`main` once tests pass: Firestore rules and indexes, Storage rules, Cloud
Functions, hosting, and the photo bucket's CORS config. Pull requests get a
hosting preview URL (valid 7 days) posted as a comment. Until the secret below
exists, both jobs are skipped with a notice, so CI stays green.

Do steps 2a–2b first: the first deploy runs with `--force`, which deletes any
function that isn't in this repo (including the old ones).

**a) Create a service account.** Google Cloud console → _IAM & Admin_ →
_Service accounts_ (project `cookie-voting`) → _Create service account_.
Name it `github-deploy`. Grant these roles:

| Role                            | Needed for                                   |
| ------------------------------- | -------------------------------------------- |
| Firebase Admin                  | Rules, indexes, hosting and preview channels |
| Cloud Functions Admin           | Deploying functions                          |
| Cloud Run Admin                 | 2nd-gen functions run on Cloud Run           |
| Eventarc Admin                  | Firestore triggers for 2nd-gen functions     |
| Artifact Registry Administrator | Function images and their cleanup policy     |
| Service Account User            | Deploying functions as the runtime account   |
| Storage Admin                   | Applying the photo bucket's CORS config      |
| Service Usage Consumer          | Checking that the needed APIs are enabled    |

If a first deploy still fails with a permission error, the log names the
missing permission; add the matching role and re-run the workflow.

**b) Create a key.** Open the service account → _Keys_ → _Add key_ →
_Create new key_ → JSON. A file downloads. Treat it like a password.

**c) Add it to GitHub.** GitHub → repo _Settings_ → _Secrets and variables_ →
_Actions_ → _New repository secret_. Name: **`FIREBASE_SERVICE_ACCOUNT`**.
Value: the whole contents of the JSON file. Then delete the downloaded file.

**d) Deploy.** GitHub → _Actions_ → _CI_ → _Run workflow_ on `main` (or push
anything to `main`). The _Deploy to cookie-voting_ job should go green, and
<https://cookie-voting.web.app> then serves the new app.

**e) Let Storage rules read Firestore (one time).** Storage rules check the
admin list in Firestore, which needs a role the CLI can't grant from CI. Without
it, every photo upload fails with `storage/unauthorized`. Done on 2026-10-14;
on a new project run:

```sh
PN=$(gcloud projects describe cookie-voting --format='value(projectNumber)')
gcloud projects add-iam-policy-binding cookie-voting \
  --member="serviceAccount:service-${PN}@gcp-sa-firebasestorage.iam.gserviceaccount.com" \
  --role="roles/firebaserules.firestoreServiceAgent" --condition=None
```

**f) Tidy up (still open).** Once that works, delete the old `FIREBASE_TOKEN` and `VITE_*`
secrets (step 2d).

## 5. Storybook on GitHub Pages

GitHub → repo _Settings_ → _Pages_ → _Build and deployment_ → Source:
**GitHub Actions**. **Done:** the _Publish Storybook to GitHub Pages_ job runs
green on every merge, at <https://tytaniumdev.github.io/CookieVoting/>.

## 6. Error reporting with Sentry

**Done by 2026-10-15:** the secrets below are in Doppler and synced to GitHub;
errors reach the Sentry project `cookie-voting` (org
`tytaniumdev`).

The web app reports errors (crashes, failed saves and uploads) to Sentry. It's off in a build without these GitHub
Actions secrets; the owner keeps them in Doppler and syncs them to the repo.

| Secret              | Where it comes from                                                  | Needed for            |
| ------------------- | -------------------------------------------------------------------- | --------------------- |
| `SENTRY_DSN`        | Sentry → the React project → _Settings_ → _Client Keys (DSN)_        | Sending errors at all |
| `SENTRY_ORG`        | The organization slug in the Sentry URL (`https://<org>.sentry.io`)  | Readable stack traces |
| `SENTRY_PROJECT`    | The project's slug (_Settings_ → _General_)                          | Readable stack traces |
| `SENTRY_AUTH_TOKEN` | _Settings_ → _Developer Settings_ → _Organization Tokens_ → _Create_ | Uploading source maps |

**Doppler:** put the four in a `cookie-voting` project, then _Integrations_ →
_GitHub_ → sync that config to `TytaniumDev/CookieVoting` (Actions secrets).
The next deploy picks them up. Production errors are tagged `production`,
PR previews `preview`, and each with the deployed commit as the release.

## 7. Bot protection with App Check

Without this, a script can create anonymous accounts and cast a ballot from each.
App Check makes every request prove it comes from the real page in a real browser
(invisible reCAPTCHA Enterprise; voters see nothing). Free up to 10K checks a month,
and each voter costs about one per hour on the site. It's off until the key exists.

1. **Create the key.** [Google Cloud console](https://console.cloud.google.com/security/recaptcha?project=cookie-voting)
   → _Security_ → _reCAPTCHA_ → _Create key_. Type _Website_; domains
   `cookie-voting.web.app`, `cookie-voting.firebaseapp.com` and `web.app` (the last
   one lets PR preview links, `cookie-voting--pr…web.app`, pass too). Leave the
   checkbox challenge off. Copy the key ID.
2. **Register it.** Firebase console → _App Check_ → _Apps_ → the web app →
   _reCAPTCHA Enterprise_ → paste the key ID → _Save_.
3. **Ship it.** Add `RECAPTCHA_SITE_KEY` (the same key ID) to the `cookie-voting`
   Doppler config next to the Sentry secrets, so it syncs to GitHub. The next deploy
   turns App Check on in the web app.
4. **Enforce it.** After that deploy, open the site and vote on a test event. Then
   _App Check_ → _APIs_ → _Cloud Firestore_ should show nearly all requests as
   _Verified_; click _Enforce_. From then on, requests without a valid token are
   refused. Don't enforce _Cloud Storage_: photos load as plain image links, which
   carry no token.

To undo, click _Unenforce_ on the same page; nothing else changes.

**Done 2026-10-16:** reused the existing score-based key "CookieVoting" (`6Ld_XTEsAAAAAOYBwm-drZmNZG8mgwZdXHCxzF_A`, now also allowing `web.app`); Firestore enforced, Storage and Authentication not.

## 8. GitHub auto-merge and branch protection

**Done 2026-10-16** (from the owner's terminal): the repo allows auto-merge, and
`main` requires the five CI checks (lint/types/unit/build, story tests, E2E
mobile, E2E desktop, emulators), admins included, without requiring the branch
to be up to date. Agent threads turn on squash auto-merge when they open a PR;
see CLAUDE.md → _Pull requests and merging_. Repo settings can't be changed from
agent sessions, so any future change here is a command the owner runs.

## 9. Adding more admins

No console work: everything happens in the app, and the new admin is let in
the moment they're approved.

**They ask, you approve (usual way)**

1. The new admin opens <https://cookie-voting.web.app> and taps **Sign in with
   Google**.
2. They see _Not on the admin list_ and tap **Ask to be an admin**.
3. Any admin sees _Someone wants to be an admin_ on the dashboard, opens
   **Admins** (top of the dashboard), and taps **Approve** (or **Decline**).
   The asker's page lets them in straight away, no reload.

**Add them yourself**

Dashboard → **Admins** → _Add an admin_ → type their **Google account email** →
**Add admin**. Next time they sign in with that account, they're in. Use the
exact address of the Google account they'll sign in with; a work or school
account that isn't Google won't match.

**Remove an admin:** **Admins** → **Remove** beside their email. You can't
remove yourself, so there's always at least one admin.

## 10. Vote locations for the war room (MaxMind GeoLite2)

The admin war room (`/admin/events/:id/war-room`) puts a dot on a US map for each
ballot. The server looks up roughly where the ballot came from in MaxMind's free
GeoLite2 City database, by the voter's internet address, and keeps only the result
(city, state, ZIP, coordinates, accuracy radius), never the address. The database
can't be kept in git (MaxMind's licence), so the deploy downloads it with your key.
Until the key exists, everything else in the war room works and every pin just has
no location ("Somewhere unknown").

1. Sign up for a free GeoLite account at <https://www.maxmind.com/en/geolite2/signup>
   and confirm your email.
2. In your MaxMind account: _Manage License Keys_ → _Generate new license key_. Copy the
   key (it's shown once) and note your **Account ID** (top of the same page).
3. In Doppler's `cookie-voting` project (as for Sentry, §6), add
   `MAXMIND_ACCOUNT_ID` and `MAXMIND_LICENSE_KEY`, and let it sync to GitHub.
4. The next deploy (any merge to `main`) bundles the database with the functions; the
   deploy log says "Bundled the GeoLite2 City database".

The free licence asks you to credit MaxMind (the war room's footer does) and to use a
recent copy: each deploy fetches the latest, and MaxMind updates it twice a week. If
no deploy has happened in a month before an event, re-run the latest `main` CI run.
