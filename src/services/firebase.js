/**
 * Firebase for the PMS. Config comes from VITE_FIREBASE_* in .env; when it is
 * missing the app runs on local sample data and `db` is null.
 *
 * Firestore is used with the persistent local cache, so reads are instant and
 * writes queue while offline.
 */
import { getApps, initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const env = import.meta.env;

export const firebaseConfig = env.VITE_FIREBASE_PROJECT_ID
  ? {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
      measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
    }
  : null;

export const app = firebaseConfig ? (getApps()[0] ?? initializeApp(firebaseConfig)) : null;

let firestore = null;
if (app) {
  try {
    firestore = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    // Private mode or an unsupported browser: no persistent cache, still online.
    firestore = initializeFirestore(app, {});
  }
}

/** Firestore instance, or null when Firebase is not configured. */
export const db = firestore;
export const firebaseEnabled = Boolean(db);
export const projectId = firebaseConfig?.projectId ?? null;

/** Analytics only in production browsers that support it; never blocks the app. */
export async function startAnalytics() {
  if (!app || !firebaseConfig.measurementId || !env.PROD) return null;
  try {
    const { getAnalytics, isSupported } = await import('firebase/analytics');
    return (await isSupported()) ? getAnalytics(app) : null;
  } catch {
    return null;
  }
}

/** A short, human reason for a Firestore error code. */
export function describeFirestoreError(err) {
  const code = err?.code ?? '';
  if (code.includes('permission-denied')) return 'Firestore rules refuse every read and write (the console\'s "test mode" rules expire after 30 days). Fix: Firebase console → Firestore Database → Rules, paste firestore.rules from the repo, Publish. Changes made meanwhile wait on this device and go up once the rules allow them.';
  if (code.includes('unavailable')) return 'Firestore unreachable. Working from the local copy until it comes back.';
  if (code.includes('failed-precondition')) return 'Firestore database not created yet. In the Firebase console open Build > Firestore Database and create one.';
  if (code.includes('not-found')) return 'Firestore database not found. Create it in the Firebase console (Build > Firestore Database).';
  return err?.message ?? 'Firestore error.';
}
