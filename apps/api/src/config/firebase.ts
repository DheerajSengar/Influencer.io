import admin from "firebase-admin";
import { env } from "./env.js";

let firebaseInitialized = false;

export function getFirebaseAuth(): admin.auth.Auth | null {
  if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    return null;
  }

  if (!firebaseInitialized && admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.FIREBASE_PROJECT_ID,
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, "\n"),
      }),
    });
    firebaseInitialized = true;
  }

  return admin.auth();
}
