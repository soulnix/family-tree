import '../src/config/env.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getFirebaseFirestore } from '../src/config/firebase.js';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const outputPath = path.resolve(
  process.argv[2] || path.join(scriptDir, '..', 'migration-data', 'firestore-export.json')
);

function serialize(value) {
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(serialize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serialize(item)]));
  }
  return value;
}

async function exportCollection(db, name, requireNumericId) {
  const snapshot = await db.collection(name).get();
  return snapshot.docs.map(document => {
    const data = serialize(document.data());
    if (requireNumericId && data.id === undefined && /^\d+$/.test(document.id)) data.id = Number(document.id);
    if (requireNumericId && !Number.isSafeInteger(Number(data.id))) {
      throw new Error('Document ' + name + '/' + document.id + ' has no safe numeric id field.');
    }
    return Object.assign({ document_id: document.id }, data);
  });
}

async function main() {
  if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_CLIENT_EMAIL || !process.env.FIREBASE_PRIVATE_KEY) {
    throw new Error('Set the Firebase Admin credentials in backend/.env before exporting.');
  }
  const db = getFirebaseFirestore();
  const [castes, gotras, people, audit, metadata] = await Promise.all([
    exportCollection(db, 'castes', true),
    exportCollection(db, 'gotras', true),
    exportCollection(db, 'people', true),
    exportCollection(db, 'family_audit_log', false),
    exportCollection(db, 'metadata', false),
  ]);
  const result = {
    exported_at: new Date().toISOString(),
    castes,
    gotras,
    people,
    family_audit_log: audit,
    metadata,
  };
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(result, null, 2), { flag: 'wx' });
  console.log('Firestore export completed without changing Firestore.');
  console.log(JSON.stringify({ outputPath, castes: castes.length, gotras: gotras.length, people: people.length, audit: audit.length }));
}

main().catch(error => {
  console.error('Firestore export failed:', error.message);
  process.exitCode = 1;
});
