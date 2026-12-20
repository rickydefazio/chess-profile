import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// Firestore retries can outlast the API invocation. Bound how long a
// request waits for the optional cache, including writes after a good read.
export async function waitForCache<T>(operation: Promise<T>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Firestore cache timed out')),
      1500
    );
  });

  try {
    return await Promise.race([operation, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

// Initialize inside cache operations so credential errors follow the same
// fallback path as failed reads and writes.
export function database() {
  if (getApps().length) return getFirestore();

  const app = initializeApp({
    credential: cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY
    })
  });
  const db = getFirestore(app);
  db.settings({ ignoreUndefinedProperties: true });

  return db;
}
