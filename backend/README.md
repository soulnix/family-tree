# Family Tree API

Node.js + Express API for the static family-tree website. It verifies Firebase Authentication ID tokens with the Firebase Admin SDK and stores records in Neon PostgreSQL. The browser does not connect to Neon.

## Database schema

Run [`sql/schema.sql`](./sql/schema.sql) against the target Neon database. It creates:

- `castes(id, name_hi, name_en, created_at)`
- `gotras(id, caste_id, name_hi, name_en, created_at)`
- `people(id, father_id, gotra_id, generation, tree_no, name_hi, name_en, notes, created_at)`
- `family_audit_log(id, source_id, actor_id, actor_email, operation, table_name, row_id, old_data, new_data, created_at)`

IDs are `BIGINT` primary keys and may be explicitly inserted during migration. Names are not unique; duplicate caste/gotra names remain independent records. Foreign keys restrict deleting castes or gotras that are still referenced and people who still have children. Database triggers derive a person's gotra and generation from their father and audit data changes in the same transaction.

Apply the schema with Neon SQL Editor or `psql`:

```sh
psql "$DATABASE_URL" -f sql/schema.sql
```

## Environment variables

The Neon CLI writes its connection values to the repository-root `.env.local`. The backend loads that ignored file plus `backend/.env` for local Firebase Admin settings. Copy `.env.example` to `backend/.env` for local work. Never commit either file; credentials must remain on the backend host.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon connection string, kept only in the backend environment |
| `FIREBASE_PROJECT_ID` | Existing Firebase project ID |
| `FIREBASE_CLIENT_EMAIL` | Firebase service-account email |
| `FIREBASE_PRIVATE_KEY` | Firebase service-account private key; use a secure Render secret variable |
| `PORT` | API listen port; Render supplies this in production |
| `FRONTEND_ORIGIN` | Comma-separated exact browser origins allowed by CORS (production Pages origin and approved local origins) |
| `NODE_ENV` | Set to `production` on Render |

The browser Firebase web config remains in [`frontend/js/firebase.js`](../frontend/js/firebase.js) and is not a service-account credential. Do not place `FIREBASE_PRIVATE_KEY` or `DATABASE_URL` in `frontend/`, GitHub Pages settings, or frontend build output. Create the single admin account manually in Firebase Console, add the deployed website host to Firebase Authentication's authorized domains, then assign its claim from a trusted local environment:

```sh
node scripts/grant-admin-claim.js admin@example.com
```

This script updates an existing Firebase user only; it does not create accounts and is not an API endpoint. Run it from `backend/` with the Admin SDK service-account values in its ignored `.env`. The user must sign out and back in to receive the new claim. Never add a public registration or claim-setting endpoint.

## Run locally

```sh
npm install
npm start
```

For development, use `npm run dev` from `backend/`. The API loads the repository-root `.env.local` and `backend/.env`; existing process/Render environment variables take precedence. It refuses to start when required credentials or `FRONTEND_ORIGIN` are missing and performs a database connectivity check before listening.

## API

JSON endpoints return `{ "data": ... }`. Errors return `{ "error": { "code": "...", "message": "..." } }`.

| Method and path | Access | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | API and database health |
| `GET /api/auth/me` | Firebase admin | Verify current ID token and admin claim |
| `GET /api/castes` | Public | List castes |
| `POST /api/castes` | Firebase admin | Create caste |
| `DELETE /api/castes/:id` | Firebase admin | Delete an unused caste |
| `GET /api/gotras` | Public | List gotras; optional `?casteId=...` filter |
| `GET /api/gotras/:id` | Public | Get one gotra |
| `GET /api/castes/:casteId/gotras` | Public | List gotras for a caste |
| `POST /api/gotras` | Firebase admin | Create gotra |
| `DELETE /api/gotras/:id` | Firebase admin | Delete an unused gotra |
| `GET /api/people?gotraId=...` | Public | List a gotra's people |
| `GET /api/people/search?q=...` | Public | Hindi/English substring search (up to 50 results) |
| `GET /api/people/:id` | Public | Get one person |
| `GET /api/people?all=true` | Firebase admin | Download all records for admin export |
| `POST /api/people` | Firebase admin | Create a person |
| `PUT /api/people/:id` | Firebase admin | Update a person |
| `DELETE /api/people/:id` | Firebase admin | Delete a person without children |
| `POST /api/people/reassign-children` | Firebase admin | Reassign a person's children |
| `GET /api/stats` | Firebase admin | Return person IDs, gotra IDs, and generations for dashboard counts |
| `GET /api/audit` | Firebase admin | Return the 50 newest audit records |

Admin requests send `Authorization: Bearer <Firebase ID token>`. Every protected request verifies the token (including revoked-token checking) and accepts only `admin === true` or `role === "admin"` claims. The browser's claim state is never trusted for authorization.

## Render deployment

1. Create a Render Web Service from this repository and set its **Root Directory** to `backend`.
2. Set **Build Command** to `npm install` and **Start Command** to `npm start`.
3. Add the environment variables above in Render's Environment settings. In production, `FRONTEND_ORIGIN` should contain only the real GitHub Pages origin (scheme + host, no page path). Add local development origins only to your local `.env`, not Render.
4. Apply the schema to Neon before serving requests.
5. After Render deploys, verify `https://YOUR-RENDER-SERVICE.onrender.com/api/health` using the real service URL.

## GitHub Pages deployment

The workflow in `.github/workflows/pages.yml` stages only files from `frontend/` into `_site`; backend files and secrets are not included in the Pages artifact. In [`frontend/js/config.js`](../frontend/js/config.js), set `API_BASE_URL` to your real Render service URL. Then set the repository's Pages source to **GitHub Actions**. Confirm that the actual Pages origin is allowed in Render's `FRONTEND_ORIGIN`.

## Safe Firestore migration

The export script reads Firestore through Firebase Admin SDK and does not modify or delete source data. Use a protected local environment with Firebase Admin credentials:

```sh
npm install
node scripts/export-firestore.js
node scripts/import-firestore.js migration-data/firestore-export.json --dry-run
```

Review the dry-run result, back up the target Neon database, apply `sql/schema.sql`, then import:

```sh
node scripts/import-firestore.js migration-data/firestore-export.json
```

The import validates IDs, references, lineage, and cycles before writing. It runs in a transaction, preserves numeric IDs, inserts parent records before descendants, and is safe to retry: matching IDs must have matching data; conflicting existing records abort and roll back the import. It never issues deletes or updates to Firestore or existing Neon rows. The migration file is ignored by Git because it contains family data.

After import, confirm that every exported source record is present in Neon and inspect foreign-key consistency; destination totals may include records that existed before import. Firestore family data remains unchanged. If an import fails, its transaction rolls back. To reverse a completed import, restore the pre-import Neon backup; no destructive automatic rollback is provided. Keep a second protected backup of the export.

After confirming the API is serving the imported Neon records, publish the repository's `firestore.rules` to block direct browser reads and writes to the retired Firestore collections. The Admin SDK migration scripts are unaffected by client security rules.

## Testing

Run `npm test` for local migration-data validation tests. Live authentication, Firestore export, Neon connectivity, CORS from deployed origins, and browser behavior require configured Firebase/Neon/Render/GitHub Pages services and must be tested after deployment.
