import '../src/config/env.js';
import { getFirebaseAuth } from '../src/config/firebase.js';

async function main() {
  const email = String(process.argv[2] || '').trim();
  if (!email) throw new Error('Usage: node scripts/grant-admin-claim.js ADMIN_EMAIL');
  if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) {
    throw new Error('Set Firebase Admin credentials in backend/.env before granting the claim.');
  }

  const auth = getFirebaseAuth();
  const user = await auth.getUserByEmail(email);
  await auth.setCustomUserClaims(user.uid, Object.assign({}, user.customClaims || {}, { admin: true }));
  console.log('Granted the admin custom claim to the existing Firebase user: ' + user.email);
  console.log('The user must sign out and sign in again to refresh their ID token.');
}

main().catch(error => {
  console.error('Could not grant admin claim:', error.message);
  process.exitCode = 1;
});
