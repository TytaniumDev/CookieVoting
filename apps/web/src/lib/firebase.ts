import { initializeApp, type FirebaseOptions } from 'firebase/app'
import {
  getToken,
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check'
import {
  browserLocalPersistence,
  connectAuthEmulator,
  indexedDBLocalPersistence,
  initializeAuth,
} from 'firebase/auth'
import {
  connectFirestoreEmulator,
  disableNetwork,
  enableNetwork,
  initializeFirestore,
  waitForPendingWrites,
} from 'firebase/firestore'
import { isWebKit } from './webkit.ts'

/**
 * Firebase client for the whole app.
 *
 * - **Emulators** (`npm run dev`, tests, and builds with `VITE_USE_EMULATORS=true`): the
 *   `demo-cookie-voting` project on the local emulators. Ports match `firebase.json`.
 * - **Production**: the web config comes from Firebase Hosting's reserved
 *   `/__/firebase/init.json` URL, which serves the config of the project the site is
 *   deployed to (live site and preview channels alike), so nothing can drift.
 *
 * - **App Check** (production builds with `VITE_RECAPTCHA_SITE_KEY`): every request carries
 *   an invisible reCAPTCHA Enterprise attestation, so once the owner enforces it, scripts
 *   can't mint anonymous accounts and cast ballots outside the real page (docs/SETUP.md §7).
 *
 * - **Firestore on WebKit** (every iPhone and iPad browser, and Safari on a Mac) uses long
 *   polling instead of a streamed connection. Recent Safari holds back the end of a
 *   streamed answer until the next keep-alive, up to 30 s later, so listeners got their
 *   data late or not at all (firebase-js-sdk#9789; Sentry COOKIE-VOTING-B, 2026-12-12:
 *   every stuck voter page was on iOS). Other browsers keep the default.
 *
 * Uses top-level await so importers get ready-to-use services. Storage lives in
 * `storage.ts` so voters, who never upload, don't download its SDK.
 */
export const usingEmulators = import.meta.env.DEV || import.meta.env.VITE_USE_EMULATORS === 'true'

const emulatorConfig: FirebaseOptions = {
  projectId: 'demo-cookie-voting',
  apiKey: 'demo-api-key',
  authDomain: 'demo-cookie-voting.firebaseapp.com',
  storageBucket: 'demo-cookie-voting.appspot.com',
  appId: '1:000000000000:web:0000000000000000000000',
}

async function loadHostingConfig(): Promise<FirebaseOptions> {
  const response = await fetch('/__/firebase/init.json')
  if (!response.ok) throw new Error(`Couldn't load the Firebase config (${response.status})`)
  return (await response.json()) as FirebaseOptions
}

const config = usingEmulators ? emulatorConfig : await loadHostingConfig()

export const app = initializeApp(config)

const recaptchaSiteKey = import.meta.env.VITE_RECAPTCHA_SITE_KEY
// Before any other service sends a request, so the first one already carries a token.
const appCheck: AppCheck | null =
  !usingEmulators && recaptchaSiteKey
    ? initializeAppCheck(app, {
        provider: new ReCaptchaEnterpriseProvider(recaptchaSiteKey),
        isTokenAutoRefreshEnabled: true,
      })
    : null

let renewing: Promise<void> | null = null

/**
 * Asks App Check for a token again, if it has none. When reCAPTCHA fails to load (a dropped
 * connection, say), App Check has no token, Firestore sends a placeholder, and enforced App
 * Check turns down even public reads as "permission denied" (Sentry COOKIE-VOTING-J/K/M,
 * 2026-12-14: an iPhone's results page). App Check itself only tries again 30 s later.
 * Once a token comes, Firestore reopens its connection with it, so a listener started
 * after this resolves can be let through. Resolves either way; calls at once share one try.
 */
export function renewAppCheck(): Promise<void> {
  if (!appCheck) return Promise.resolve()
  renewing ??= getToken(appCheck)
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      renewing = null
    })
  return renewing
}

// initializeAuth rather than getAuth leaves out the popup/redirect code voters never use.
// Admin Google sign-in passes `browserPopupRedirectResolver` to signInWithPopup instead.
export const auth = initializeAuth(app, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
})
export const db = initializeFirestore(
  app,
  isWebKit(navigator.userAgent) ? { experimentalForceLongPolling: true } : {},
)

/**
 * Drops Firestore's connection and opens a fresh one. Phones (iOS especially) can leave a
 * connection open that no longer delivers anything, so a write waits for its answer
 * forever; reconnecting resends writes still waiting and restarts every listener.
 */
export async function reconnectFirestore(): Promise<void> {
  await disableNetwork(db)
  await enableNetwork(db)
}

/** Same host the page came from, so a phone on the LAN can reach a laptop's emulators. */
export const emulatorHost = window.location.hostname

declare global {
  interface Window {
    /**
     * Emulator builds only: resolves once every write so far has reached the server, so
     * E2E tests can reload without losing one still in flight.
     */
    writesSavedForTests?: () => Promise<void>
  }
}

if (usingEmulators) {
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true })
  connectFirestoreEmulator(db, emulatorHost, 8080)
  window.writesSavedForTests = () => waitForPendingWrites(db)
}
