import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';
import { env, isFirebaseConfigured } from './env';

let appInstance: FirebaseApp | null = null;
let dbInstance: Firestore | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (!isFirebaseConfigured) return null;

  if (!appInstance) {
    const existing = getApps();
    if (existing.length > 0) {
      appInstance = existing[0] ?? null;
    } else {
      appInstance = initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      });
    }
  }

  return appInstance;
}

/**
 * Inicializa o Firestore com cache persistente offline nativa
 * e suporte multi-aba (IndexedDB).
 */
export function getFirestoreDb(): Firestore | null {
  if (!isFirebaseConfigured) return null;

  if (!dbInstance) {
    const app = getFirebaseApp();
    if (!app) return null;

    try {
      dbInstance = initializeFirestore(app, {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
      });
    } catch {
      // Fallback caso já tenha sido inicializado em hot-reload
      dbInstance = getFirestore(app);
    }
  }

  return dbInstance;
}
