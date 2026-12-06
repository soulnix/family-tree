/* =====================================================================
   js/config.js — public frontend configuration and URL parameters
   ===================================================================== */
'use strict';

const CONFIG = {
  API_BASE_URL: 'https://family-tree-uzd3.onrender.com', // Set to the deployed Render service URL (for example https://your-service.onrender.com).
};

/* Discard legacy cached demo trees before the live database is used. */
try {
  if (localStorage.getItem('vb_data_cache_version') !== 'launch-1') {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && key.indexOf('vb_last_tree_') === 0) localStorage.removeItem(key);
    }
    localStorage.setItem('vb_data_cache_version', 'launch-1');
  }
} catch (error) {
  console.warn('Legacy local tree data could not be cleared', error);
}

/* URL params (read once, shared by every module) */
const qs = new URLSearchParams(location.search);
