import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function getFirebaseApp() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error('Firebase Admin credentials are not configured');
  }

  const existing = getApps().find(app => app.name === 'family-tree-api');
  if (existing) return existing;
  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      privateKey: privateKey.replace(/\\n/g, '\n'),
    }),
    projectId,
  }, 'family-tree-api');
}

function getFirebaseAuth() {
  return getAuth(getFirebaseApp());
}

function getFirebaseFirestore() {
  return getFirestore(getFirebaseApp());
}

export { getFirebaseApp, getFirebaseAuth, getFirebaseFirestore };
