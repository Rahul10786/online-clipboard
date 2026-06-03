import * as admin from "firebase-admin";

// Hybrid store fallback for local development if environment variables are missing
class MemoryStoreMock {
  private static store = new Map<string, { text: string; expiresAt: number }>();

  collection(name: string) {
    return {
      doc: (id: string) => {
        return {
          set: async (data: any) => {
            MemoryStoreMock.store.set(id, data);
            return { writeTime: new Date() };
          },
          get: async () => {
            const val = MemoryStoreMock.store.get(id);
            return {
              exists: !!val,
              data: () => val,
            };
          },
          delete: async () => {
            MemoryStoreMock.store.delete(id);
            return { writeTime: new Date() };
          }
        };
      }
    };
  }
}

let dbInstance: any;

try {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");

  if (projectId && clientEmail && privateKey) {
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId,
          clientEmail,
          privateKey,
        }),
      });
    }
    dbInstance = admin.firestore();
  } else {
    // If not production and env vars missing, run in mock mode
    console.warn("⚠️ Firebase credentials missing. Falling back to in-memory Mock DB for development.");
    dbInstance = new MemoryStoreMock();
  }
} catch (error) {
  console.warn("⚠️ Firestore init failed. Using Mock DB fallback.", error);
  dbInstance = new MemoryStoreMock();
}

export const db = dbInstance;
