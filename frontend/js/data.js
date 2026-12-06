/* =====================================================================
   js/data.js — Firebase data adapter.
   ===================================================================== */
'use strict';

let DB = null;

async function initializeDB() {
  const { createFirebaseAdapter } = await import('./firebase.js');
  DB = createFirebaseAdapter(CONFIG.API_BASE_URL);
  await DB.init();
  return DB;
}
