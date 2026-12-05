import './config/env.js';
import { createApp } from './app.js';
import { getPool } from './config/database.js';
import { getFirebaseAuth } from './config/firebase.js';

function validateEnvironment() {
  const required = ['DATABASE_URL', 'FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];
  const missing = required.filter(name => !process.env[name]);
  if (!process.env.FRONTEND_ORIGIN) missing.push('FRONTEND_ORIGIN');
  if (missing.length) throw new Error('Missing required environment variables: ' + missing.join(', '));
}

async function start() {
  validateEnvironment();
  await getPool().query('SELECT 1');
  getFirebaseAuth();
  const port = Number(process.env.PORT) || 3000;
  const server = createApp().listen(port, () => {
    console.log('Family tree API listening on port ' + port);
  });

  async function shutdown(signal) {
    console.log(signal + ' received; closing API.');
    server.close(async () => {
      await getPool().end();
      process.exit(0);
    });
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch(error => {
  console.error('API startup failed:', error.message);
  process.exitCode = 1;
});
