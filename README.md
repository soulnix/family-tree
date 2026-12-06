# वंश बेल खोज · Family Tree Search

A bilingual Hindi/English village family-tree website. Visitors browse caste → gotra → family trees, search names, and share links. One Firebase-authenticated administrator manages records. The existing static HTML/CSS/vanilla-JavaScript frontend is hosted on GitHub Pages; its API runs separately on Render and stores records in Neon PostgreSQL.

## Architecture

```
GitHub Pages (static frontend)
  └─ Firebase Authentication (email/password; admin custom claim)
       └─ Render Express API (verifies ID tokens and admin access)
            └─ Neon PostgreSQL (family records and audit log)
```

The browser never connects directly to Neon. Do not put database URLs or Firebase service-account credentials in frontend files. Firebase's web configuration is public project-identification data; admin access is decided by the backend from a verified Firebase ID token.

## Local development

1. Configure `API_BASE_URL` in [`frontend/js/config.js`](./frontend/js/config.js) with your local API URL, usually `http://localhost:3000`.
2. Follow [`backend/README.md`](./backend/README.md) to create the Neon schema, configure server-only Firebase Admin credentials, and start the API. The backend reads the ignored root `.env.local` for Neon variables and `backend/.env` for local Firebase Admin settings.
3. Serve [`frontend/`](./frontend/) as the static document root (for example, VS Code Live Server). Add that origin to `FRONTEND_ORIGIN` in `backend/.env`.
4. Open the static site. Public family browsing and admin writes require the API and Neon database to be available.

## Production setup

- Set `API_BASE_URL` in `frontend/js/config.js` to the actual Render service URL before deploying the frontend.
- Set backend environment variables in Render and allow only the actual GitHub Pages origin in `FRONTEND_ORIGIN`.
- Create the Firebase Authentication admin account in Firebase Console and assign the trusted `admin: true` or `role: "admin"` custom claim outside the website.
- After exporting and importing the existing Firestore data, publish [`firestore.rules`](./firestore.rules) to deny direct browser access to the old Firestore collections. The trusted backend Admin SDK migration tools are unaffected by client rules.
- Run the GitHub Pages Actions workflow. It publishes only the static website files; the `backend/` directory is excluded from the Pages artifact.
- Review [`backend/README.md`](./backend/README.md) for API routes, deployment, schema, and safe Firestore migration steps.

All website files (HTML, CSS, browser JavaScript, icons, PWA and SEO metadata, privacy policy, and style guide) are kept in [`frontend/`](./frontend/). The backend remains independently contained in [`backend/`](./backend/); the root retains project tooling and deployment configuration.

## Neon developer tooling

The project-scoped VS Code MCP entry is in [`.vscode/mcp.json`](./.vscode/mcp.json). It uses OAuth and is pinned to the linked Neon project; VS Code prompts for Neon sign-in on first use. The Neon CLI writes local database variables to the ignored root `.env.local`, which the backend reads for local development. Do not commit that file; Render needs its own environment variables.

The Neon CLI skill installer could not install the project skills because its Git clone was blocked by the local Git safety policy. This does not affect the API or Neon connection. Run `neon skills -s neon -s neon-postgres --agent vscode -y` from this project after resolving that local Git restriction if you want the skills installed.

Firebase Admin credentials and Render configuration still need to be supplied in their respective secure environments. Production deployment remains unconfigured until those values and the actual hosting URLs are set.
