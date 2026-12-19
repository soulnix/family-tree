/* =====================================================================
   js/main.js — shell, routing, global delegation, boot.
   ===================================================================== */
'use strict';

const $app = document.getElementById('app');

function setPreferenceParam(key, value) {
  const url = new URL(location.href);
  url.searchParams.set(key, value);
  history.replaceState(null, '', url.pathname + url.search + location.hash);
}
function setLang(l) { state.lang = l; save('vb_lang', l); setPreferenceParam('lang', l); render(); }
function setTheme(t) { state.theme = t; document.documentElement.setAttribute('data-theme', t); save('vb_theme', t); setPreferenceParam('theme', t); render(); }
function parseRoute() {
  const h = location.hash;
  if (h.indexOf('#admin') === 0) return 'admin';
  return 'search';
}
function headerHTML() {
  const dark = state.theme === 'dark';
  return '<header class="site-header">' +
    '<a class="brand" href="#home">' +
      '<div class="brand-icon">' + icon('vine') + '</div>' +
      '<div><h1>' + esc(T.brand_main) + '</h1><div class="brand-sub">' + esc(T.brand_sub) + '</div></div>' +
    '</a>' +
    '<div class="header-actions">' +
      '<div class="lang-pill" role="group" aria-label="' + esc(T.lang_label) + '">' +
        '<button type="button" data-action="lang-hi" aria-pressed="' + (state.lang === 'hi') + '">हिन्दी</button>' +
        '<button type="button" data-action="lang-en" aria-pressed="' + (state.lang === 'en') + '">English</button>' +
      '</div>' +
      '<button type="button" class="icon-btn" data-action="theme" aria-label="' + esc(dark ? T.theme_light : T.theme_dark) + '">' + icon(dark ? 'sun' : 'moon') + '</button>' +
    '</div>' +
  '</header>';
}
function footerHTML() {
  return '<footer class="site-footer">' +
    '<p class="foot-note">' + icon('leaf') + '<span>' + esc(T.footer_note) + '</span></p>' +
    '<nav class="foot-links" aria-label="' + esc(T.footer_links) + '">' +
      '<a href="#admin">' + esc(T.admin_link) + '</a>' +
      '<a href="privacy.html">' + esc(T.privacy_link) + '</a>' +
      '<a class="btn btn-sm developer-link" href="https://im-soulnix.netlify.app/" target="_blank" rel="noopener noreferrer">' +
        esc(T.developer_link) + '</a>' +
    '</nav>' +
  '</footer>';
}

function render() {
  T = UI[state.lang];
  document.documentElement.lang = state.lang === 'hi' ? 'hi' : 'en';
  document.title = T.doc_title;
  const skip = document.getElementById('skip-link');
  if (skip) skip.textContent = T.skip;
  state.route = parseRoute();
  const main = state.route === 'admin' ? renderAdmin() : renderSearch();
  const configNotice = state.dataUnavailable
    ? '<p class="config-notice" role="alert">' + icon('alert') + '<span>' + esc(T.database_unconfigured) + '</span></p>'
    : '';
  $app.innerHTML = '<div class="site">' + headerHTML() + '<main id="main">' + configNotice + main + '</main>' + footerHTML() + '</div>';
  if (state.route === 'search') { rebuildGotraSelect(); rebuildGenSelect(); updateResHead(); updateResList(); renderTreeDetail(); bindSearch(); }
  else if (state.route === 'admin') bindAdmin();
}

/* global click delegation: language, theme, view switch, zoom, detail close */
$app.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const a = b.dataset.action;
  if (a === 'lang-hi') setLang('hi');
  else if (a === 'lang-en') setLang('en');
  else if (a === 'theme') setTheme(state.theme === 'dark' ? 'light' : 'dark');
  else if (a === 'clear-select') { state.selectedId = null; if (treeAPI) treeAPI.select(null); updateShareUrl(null); renderTreeDetail(); }
  else if (a === 'share-selected') shareSelectedPerson(false);
  else if (a === 'suggest-correction') shareSelectedPerson(true);
  else if (a === 'export-csv') downloadAllCSV();
  else if (a === 'reassign-children') reassignChildrenFromAdmin(b.dataset.id);
  else if (a.indexOf('view-') === 0) {
    const v = a.slice(5);
    if (v !== state.view && ['tree', 'cards', 'table'].indexOf(v) > -1) {
      state.view = v; save('vb_view', v);
      state.selectedId = null;
      if (treeAPI) treeAPI.select(null);
      updateViewSeg(); updateResHead(); updateResList(); renderTreeDetail();
    }
  } else if (a === 'zoom-in' && treeAPI && state.view === 'tree') { state.treeFit = false; treeAPI.setScale(treeAPI.scale * 1.15); }
  else if (a === 'zoom-out' && treeAPI && state.view === 'tree') { state.treeFit = false; treeAPI.setScale(treeAPI.scale / 1.15); }
  else if (a === 'zoom-fit' && treeAPI && state.view === 'tree') { state.treeFit = true; treeAPI.fit(); }
  else if (a === 'expand-all' && state.people.length) {
    state.expandedIds = new Set(state.people.filter(p => state.people.some(child => Number(child.father_id) === Number(p.id))).map(p => String(p.id)));
    updateResList();
    if (treeAPI && state.treeFit) treeAPI.fit();
  } else if (a === 'collapse-all' && state.people.length) {
    state.expandedIds = new Set(treeRoots(state.people).map(p => String(p.id)));
    state.selectedId = null;
    updateShareUrl(null);
    updateResList(); renderTreeDetail();
  } else if (a === 'print-tree' && state.view === 'tree') printFamilyTree();
  else if (a === 'download-tree' && treeAPI && state.view === 'tree') downloadTreePNG();
});

window.addEventListener('hashchange', () => {
  const r = parseRoute();
  if (r !== state.route) {
    state.route = r; render(); window.scrollTo(0, 0);
    if (r === 'admin' && !state.dataUnavailable && !state.admin.user && !state.admin.sessionChecked) {
      state.admin.sessionChecked = true;
      DB.getSession().then(async u => {
        if (u) { state.admin.user = u; await refreshAdminRefs(); if (parseRoute() === 'admin') render(); }
      }).catch(() => {});
    }
  }
});

/* keep the fitted tree fitted when the window is resized */
let resizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.route === 'search' && state.view === 'tree' && treeAPI && state.treeFit) treeAPI.fit();
  }, 120);
});

async function boot() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(error => {
      console.warn('Offline support could not be enabled', error);
    });
  }
  try {
    await initializeDB();
  } catch (error) {
    state.dataUnavailable = true;
    console.error('The family data service is not configured; no family data will be shown', error);
    render();
    return;
  }
  state.route = parseRoute();
  render();
  try { state.castes = await DB.listCastes(); } catch (e) { showToast(T.toast_err, 'err'); }
  if (state.route === 'search') {
    try { state.allGotras = await DB.listAllGotras(); } catch (e) { showToast(T.toast_err, 'err'); }
    if (state.casteId) { try { state.gotras = await DB.listGotras(state.casteId); } catch (e) {} }
    render();
    if (state.gotraId) await loadGotraPeople(state.gotraId, { selectedId: state.selectedId });
  } else if (state.route === 'admin') {
    if (!state.admin.user && !state.admin.sessionChecked) {
      state.admin.sessionChecked = true;
      try {
        const u = await DB.getSession();
        if (u) { state.admin.user = u; await refreshAdminRefs(); render(); }
      } catch (e) {}
    }
  }
}
boot();
