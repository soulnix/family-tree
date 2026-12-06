/* =====================================================================
   js/views/search.js — the search screen.
   Results render as an ACTUAL TREE by default (js/tree.js); cards and
   table remain available as secondary views. The generation filter
   highlights ring-members in the tree and filters the cards/table.
   ===================================================================== */
'use strict';

let treeAPI = null; /* set by mountTree(), used by zoom + selection */

function renderSearch() {
  const casteOpts = state.castes.map(c => '<option value="' + c.id + '"' + (state.casteId === c.id ? ' selected' : '') + '>' + esc(casteLabel(c)) + '</option>').join('');
  return '<section class="panel" aria-labelledby="steps-t">' +
    '<h2 id="steps-t" class="sr-only">' + esc(T.search_sr) + '</h2>' +
    '<div class="global-search">' +
      '<div class="field">' +
        '<label class="label" for="global-name-search">' + esc(T.global_search_label) + '</label>' +
        '<div class="search-wrap global-search-wrap">' + icon('search') +
          '<input id="global-name-search" class="input" type="search" autocomplete="off" placeholder="' + esc(T.global_search_ph) + '" value="' + esc(state.globalQ) + '">' +
        '</div>' +
        '<p class="hint">' + esc(T.global_search_hint) + '</p>' +
      '</div>' +
      '<div id="global-search-results" class="global-search-results" role="listbox" aria-label="' + esc(T.global_search_label) + '" hidden></div>' +
    '</div>' +
    '<div class="steps">' +
      '<div class="step">' +
        '<div class="step-head"><span class="step-no" aria-hidden="true">1</span><label class="label" for="sel-caste">' + esc(T.step1) + '</label></div>' +
        '<select id="sel-caste" class="select" data-role="caste">' +
          '<option value=""' + (state.casteId ? '' : ' selected') + ' disabled hidden>' + esc(T.ph_caste) + '</option>' + casteOpts +
        '</select>' +
      '</div>' +
      '<div class="step">' +
        '<div class="step-head"><span class="step-no" aria-hidden="true">2</span><label class="label" for="sel-gotra">' + esc(T.step2) + '</label></div>' +
        '<select id="sel-gotra" class="select" data-role="gotra"></select>' +
      '</div>' +
      '<div class="step">' +
        '<div class="step-head"><span class="step-no" aria-hidden="true">3</span><label class="label" for="sel-gen">' + esc(T.step3) + '</label></div>' +
        '<select id="sel-gen" class="select" data-role="gen"></select>' +
      '</div>' +
    '</div>' +
  '</section>' +
  '<section aria-label="' + esc(T.results_sr) + '">' +
    '<div id="res-head"></div>' +
    '<div class="results-tools mt-s4">' +
      '<div class="search-wrap">' + icon('search') +
        '<label class="sr-only" for="inp-q">' + esc(T.search_label) + '</label>' +
        '<input id="inp-q" class="input" type="search" autocomplete="off" placeholder="' + esc(T.search_ph) + '" value="' + esc(state.q) + '">' +
      '</div>' +
    '</div>' +
    '<div class="tree-toolbar mt-s4">' +
      '<div class="seg" role="group" aria-label="' + esc(T.view_label) + '">' +
        '<button type="button" data-action="view-tree" aria-pressed="' + (state.view === 'tree') + '">' + icon('vine') + esc(T.view_tree) + '</button>' +
        '<button type="button" data-action="view-cards" aria-pressed="' + (state.view === 'cards') + '">' + icon('user') + esc(T.view_cards) + '</button>' +
        '<button type="button" data-action="view-table" aria-pressed="' + (state.view === 'table') + '">' + icon('note') + esc(T.view_table) + '</button>' +
      '</div>' +
      '<div class="tree-controls"' + (state.view === 'tree' ? '' : ' hidden') + '>' +
        '<button type="button" class="btn btn-sm" data-action="expand-all">' + esc(T.expand_all) + '</button>' +
        '<button type="button" class="btn btn-sm" data-action="collapse-all">' + esc(T.collapse_all) + '</button>' +
        '<div class="zoom-group">' +
          '<button type="button" class="icon-btn icon-btn-sm" data-action="zoom-out" aria-label="' + esc(T.zoom_out) + '">' + icon('minus') + '</button>' +
          '<button type="button" class="icon-btn icon-btn-sm" data-action="zoom-in" aria-label="' + esc(T.zoom_in) + '">' + icon('plus') + '</button>' +
          '<button type="button" class="icon-btn icon-btn-sm" data-action="zoom-fit" aria-label="' + esc(T.zoom_fit) + '">' + icon('fit') + '</button>' +
        '</div>' +
        '<button type="button" class="btn btn-sm" data-action="download-tree" aria-label="' + esc(T.download_tree) + '"' + (state.people.length ? '' : ' disabled') + '>' + icon('download') + esc(T.download_tree) + '</button>' +
        '<button type="button" class="btn btn-sm" data-action="print-tree" aria-label="' + esc(T.print_tree) + '"' + (state.people.length ? '' : ' disabled') + '>' + esc(T.print_tree) + '</button>' +
      '</div>' +
    '</div>' +
    '<div id="res-list" class="mt-s4"></div>' +
    '<div id="tree-detail" class="mt-s4"></div>' +
  '</section>';
}

/* --- selects -------------------------------------------------------------- */
function rebuildGotraSelect() {
  const gSel = document.getElementById('sel-gotra'); if (!gSel) return;
  const locked = !state.casteId;
  gSel.disabled = locked;
  const opts = state.gotras.map(g => '<option value="' + g.id + '"' + (state.gotraId === g.id ? ' selected' : '') + '>' + esc(gotraLabel(g)) + '</option>').join('');
  gSel.innerHTML = '<option value=""' + (state.gotraId ? '' : ' selected') + ' disabled hidden>' + esc(locked ? T.ph_gotra_lock : T.ph_gotra) + '</option>' + opts;
}
function rebuildGenSelect() {
  const genSel = document.getElementById('sel-gen'); if (!genSel) return;
  const locked = !state.gotraId;
  genSel.disabled = locked;
  const maxGen = state.people.length ? Math.max.apply(null, state.people.map(p => p.generation)) : 0;
  let nums = '';
  if (maxGen) { for (let i = 1; i <= maxGen; i++) nums += '<option value="' + i + '"' + (String(state.genMode) === String(i) ? ' selected' : '') + '>' + esc(T.gen_n(i)) + '</option>'; }
  genSel.innerHTML =
    '<option value="newest"' + (state.genMode === 'newest' ? ' selected' : '') + '>' + esc(T.gen_newest) + '</option>' +
    '<option value="all"' + (state.genMode === 'all' ? ' selected' : '') + '>' + esc(T.gen_all) + '</option>' + nums;
}

/* --- shared result fragments ------------------------------------------------ */
function emptyHTML(ic, t, d) {
  return '<div class="empty">' + icon(ic) + '<p class="empty-title">' + esc(t) + '</p><p>' + esc(d) + '</p></div>';
}
function skeletonHTML() {
  let cards = '';
  for (let i = 0; i < 3; i++) cards += '<div class="sk-card"><div class="sk-line" style="width:55%"></div><div class="sk-line" style="width:82%"></div><div class="sk-line" style="width:40%"></div></div>';
  return '<div class="cards-grid" aria-hidden="true">' + cards + '</div><p class="sr-only">' + esc(T.loading) + '</p>';
}
function cardHTML(p, map) {
  const f = p.father_id ? map[p.father_id] : null;
  const gf = gfOf(p, map);
  return '<article class="person-card">' +
    '<div class="p-head"><div class="p-name">' + personName(p) + '</div>' +
    '<span class="badge" aria-label="' + esc(T.tree_sr) + ' ' + esc(p.tree_no || '') + '">' + esc(p.tree_no || '—') + '</span></div>' +
    '<dl class="meta">' +
      '<div><dt>' + esc(T.dt_father) + '</dt><dd>' + (f ? personName(f) : '—') + '</dd></div>' +
      '<div><dt>' + esc(T.dt_gf) + '</dt><dd>' + (gf ? personName(gf) : '—') + '</dd></div>' +
    '</dl>' +
    (p.notes ? '<p class="p-notes">' + icon('note') + '<span>' + esc(p.notes) + '</span></p>' : '') +
  '</article>';
}
function tableHTML(list, map) {
  const rows = list.map(p => {
    const f = p.father_id ? map[p.father_id] : null;
    const gf = gfOf(p, map);
    return '<tr><td><span class="t-name">' + personName(p) + '</span></td>' +
      '<td>' + (f ? personName(f) : '—') + '</td>' +
      '<td>' + (gf ? personName(gf) : '—') + '</td>' +
      '<td><span class="badge">' + esc(p.tree_no || '—') + '</span></td></tr>';
  }).join('');
  return '<div class="table-view"><div class="table-scroll"><table class="vb">' +
    '<thead><tr><th scope="col">' + esc(T.th_name) + '</th><th scope="col">' + esc(T.th_father) + '</th><th scope="col">' + esc(T.th_gf) + '</th><th scope="col">' + esc(T.th_tree) + '</th></tr></thead>' +
    '<tbody>' + rows + '</tbody></table></div></div>';
}

/* --- tree view --------------------------------------------------------------- */
function treeHTML() {
  return '<div class="tree-scroll" id="tree-scroll" tabindex="0" role="region" aria-label="' + esc(T.results_sr) + '">' +
      '<div id="tree-canvas"></div>' +
    '</div>' +
    '<p class="hint tree-hint">' + icon('auto') + '<span>' + esc(T.tree_scroll_hint) + '</span>' +
    '<span>' + icon('leaf') + esc(T.tree_click_hint) + '</span></p>';
}
function treeRoots(people) {
  const map = byIdMap(people);
  return people.filter(person => !person.father_id || !map[person.father_id]);
}
function mountTree() {
  const host = document.getElementById('tree-canvas');
  if (!host || !state.people.length) { treeAPI = null; return; }
  const v = visiblePeople();
  const matches = state.q.trim() ? new Set(state.people.filter(p =>
    (p.name_hi || '').toLocaleLowerCase().includes(state.q.trim().toLocaleLowerCase()) ||
    (p.name_en || '').toLocaleLowerCase().includes(state.q.trim().toLocaleLowerCase())
  ).map(p => p.id)) : null;
  const genhl = (state.genMode === 'all') ? null : new Set(v.genList.map(p => p.id));
  if (state.expandedGotraId !== state.gotraId) {
    state.expandedIds = new Set(treeRoots(state.people).map(p => String(p.id)));
    state.expandedGotraId = state.gotraId;
  }
  const selected = state.selectedId && state.people.find(p => p.id === Number(state.selectedId));
  if (selected) expandBranch(selected.id, state.people, state.expandedIds);
  if (matches && matches.size) matches.forEach(id => expandBranch(id, state.people, state.expandedIds));
  treeAPI = renderTreeDiagram(host, state.people, {
    scrollEl: document.getElementById('tree-scroll'),
    matches: matches,
    dimUnmatched: true,
    genhl: genhl,
    selectedId: state.selectedId,
    expandedIds: state.expandedIds,
    scrollToMatches: true,
    onNodeClick: id => {
      state.selectedId = state.selectedId === id ? null : Number(id);
      if (treeAPI) treeAPI.select(state.selectedId);
      updateShareUrl(state.selectedId);
      renderTreeDetail();
    },
    onExpand: (id, expanded) => {
      if (expanded) state.expandedIds.add(String(id));
      else state.expandedIds.delete(String(id));
      updateResList();
      if (treeAPI && state.treeFit) treeAPI.fit();
    },
    onShare: person => sharePerson(person),
  });
}
function expandBranch(id, people, expandedIds) {
  const map = byIdMap(people);
  const seen = new Set();
  let person = map[id];
  while (person && person.father_id && !seen.has(String(person.id))) {
    seen.add(String(person.id));
    expandedIds.add(String(person.father_id));
    person = map[person.father_id];
  }
}
function treeDetailHTML() {
  if (state.view !== 'tree' || !state.selectedId) return '';
  const map = byIdMap(state.people);
  const p = map[state.selectedId];
  if (!p) return '';
  const chain = [];
  let cur = p;
  const guard = Object.create(null);
  while (cur && !guard[cur.id]) {
    guard[cur.id] = 1;
    chain.unshift(cur);
    cur = cur.father_id ? map[cur.father_id] : null;
  }
  return '<section class="panel panel-md" aria-labelledby="td-t">' +
    '<h2 id="td-t" class="panel-title">' + icon('user') + esc(T.detail_title) + '</h2>' +
    cardHTML(p, map) +
    '<div class="chain-row mt-s4"><span class="chain-label">' + esc(T.lineage) + '</span>' +
      chain.map((c, i) => '<span class="chain-chip' + (i === chain.length - 1 ? ' is-end' : '') + '">' +
        esc(personPlain(c).split(' (')[0]) + '</span>').join('<span class="chain-sep" aria-hidden="true">›</span>') +
    '</div>' +
    '<div class="form-row mt-s4"><button type="button" class="btn btn-sm" data-action="share-selected">' + esc(T.share_person) + '</button>' +
      '<button type="button" class="btn btn-sm" data-action="suggest-correction">' + esc(T.suggest_correction) + '</button>' +
      '<button type="button" class="btn btn-sm" data-action="clear-select">' + icon('x') + esc(T.detail_close) + '</button></div>' +
  '</section>';
}
function renderTreeDetail() {
  const el = document.getElementById('tree-detail');
  if (el) el.innerHTML = treeDetailHTML();
}

/* --- head + list --------------------------------------------------------------- */
function resHeadHTML() {
  if (!state.casteId || !state.gotraId || state.loading) return '';
  const g = state.gotras.find(x => x.id === state.gotraId);
  if (!g) return '';
  const v = visiblePeople();
  const hi = g.name_hi || '', en = g.name_en || '';
  const main = (state.lang === 'en' && en) ? en : hi;
  const sub = (state.lang === 'en' && en) ? hi : en;
  let count = '';
  if (state.people.length) {
    if (state.genMode === 'newest') count = T.gen_line(v.maxGen, v.genList.length);
    else if (state.genMode === 'all') count = T.all_line(1, v.maxGen, v.genList.length);
    else count = T.gen_line(Number(state.genMode), v.genList.length);
    if (state.view === 'tree' && state.genMode !== 'all') count += ' · ' + T.tree_total + ' ' + state.people.length;
    if (state.q.trim() && v.list.length !== v.genList.length) count += T.of_line(v.genList.length, v.list.length);
  }
  return (state.offline ? '<p class="offline-notice" role="status">' + icon('alert') + esc(T.tree_offline) + '</p>' : '') +
    '<div class="results-head"><h2>' + icon('leaf') + esc(main) + '</h2>' +
    (sub ? '<span class="en-sub">' + esc(sub) + '</span>' : '') +
    '<p class="count-line">' + esc(count) + '</p></div>';
}
function resListHTML() {
  if (!state.casteId || !state.gotraId) return emptyHTML('search-doc', T.empty_select_t, T.empty_select_d);
  if (state.loading) return skeletonHTML();
  if (!state.people.length) return emptyHTML('leaf', T.empty_gotra_t, T.empty_gotra_d);
  const v = visiblePeople();
  if (state.view !== 'tree' && !v.list.length) return emptyHTML('search-doc', T.empty_none_t, T.empty_none_d);
  const map = byIdMap(state.people);
  if (state.view === 'tree') return treeHTML();
  if (state.view === 'table') return tableHTML(v.list, map);
  return '<div class="cards-view"><div class="cards-grid">' + v.list.map(p => cardHTML(p, map)).join('') + '</div></div>';
}
function updateResHead() { const el = document.getElementById('res-head'); if (el) el.innerHTML = resHeadHTML(); }
function updateResList() {
  const el = document.getElementById('res-list');
  if (!el) return;
  el.innerHTML = resListHTML();
  const downloadButton = document.querySelector('[data-action="download-tree"]');
  if (downloadButton) downloadButton.disabled = !state.people.length;
  if (state.view === 'tree') { mountTree(); if (treeAPI && state.treeFit) treeAPI.fit(); }
}
function updateViewSeg() {
  document.querySelectorAll('.seg [data-action^=view-]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.dataset.action === 'view-' + state.view));
  });
  const controls = document.querySelector('.tree-controls');
  if (controls) controls.hidden = state.view !== 'tree';
}

/* --- data loading + events ------------------------------------------------------- */
async function loadGotraPeople(gid, options) {
  options = options || {};
  state.gotraId = gid; state.people = []; state.genMode = options.selectedId ? 'all' : 'newest'; state.q = '';
  state.selectedId = options.selectedId ? Number(options.selectedId) : null;
  state.expandedIds = new Set();
  state.expandedGotraId = null;
  state.offline = false;
  const qi = document.getElementById('inp-q'); if (qi) qi.value = '';
  rebuildGenSelect(); updateResHead(); updateResList(); renderTreeDetail();
  if (!gid) return;
  state.loading = true; updateResList();
  try {
    state.people = await DB.listPeople(gid);
    save('vb_last_tree_' + gid, JSON.stringify(state.people));
  } catch (e) {
    const cached = stored('vb_last_tree_' + gid);
    if (cached) {
      try {
        state.people = JSON.parse(cached);
        state.offline = navigator.onLine === false;
        if (!state.offline) showToast(T.toast_err, 'err');
      } catch (cacheError) {
        console.error('Could not read the cached family tree', cacheError);
        showToast(T.toast_err, 'err');
      }
    } else {
      state.people = [];
      showToast(T.toast_err, 'err');
    }
  }
  state.loading = false;
  if (state.selectedId && !state.people.some(p => Number(p.id) === Number(state.selectedId))) state.selectedId = null;
  updateShareUrl(state.selectedId);
  rebuildGenSelect(); updateResHead(); updateResList(); renderTreeDetail();
}
let globalSearchTimer = null;
async function searchAllGotras(query) {
  const token = ++state.globalSearchToken;
  const host = document.getElementById('global-search-results');
  if (!host) return;
  const term = query.trim();
  if (term.length < 2) {
    state.globalResults = [];
    host.hidden = true;
    host.innerHTML = '';
    return;
  }
  host.hidden = false;
  host.innerHTML = '<p class="global-search-status">' + esc(T.global_search_loading) + '</p>';
  try {
    const results = await DB.searchPeople(term);
    if (token !== state.globalSearchToken) return;
    state.globalResults = results;
    const rows = results.map(person => {
      const gotra = state.allGotras.find(item => Number(item.id) === Number(person.gotra_id));
      const caste = gotra && state.castes.find(item => Number(item.id) === Number(gotra.caste_id));
      const father = person.father || state.people.find(item => Number(item.id) === Number(person.father_id));
      const grandfather = person.grandfather || (father && father.father_id
        ? state.people.find(item => Number(item.id) === Number(father.father_id))
        : null);
      const group = gotra ? T.global_result_gotra(caste ? casteLabel(caste) : '', gotraLabel(gotra)) : '';
      return '<button type="button" class="global-search-row" role="option" data-global-person="' + person.id + '">' +
        '<span class="global-result-name">' + personName(person) + '</span>' +
        '<span class="global-result-meta">' + esc(group) +
          (father ? ' · ' + esc(T.father_of(personPlain(father))) : '') +
          (grandfather ? ' · ' + esc(T.dt_gf + ': ' + personPlain(grandfather)) : '') + '</span>' +
      '</button>';
    }).join('');
    host.innerHTML = rows || '<p class="global-search-status">' + esc(T.global_no_results) + '</p>';
  } catch (error) {
    console.error('Could not search across gotras', error);
    if (token === state.globalSearchToken) host.innerHTML = '<p class="global-search-status">' + esc(T.global_search_error) + '</p>';
  }
}
async function openGlobalPerson(id) {
  const person = state.globalResults.find(item => Number(item.id) === Number(id));
  if (!person) return;
  const gotra = state.allGotras.find(item => Number(item.id) === Number(person.gotra_id));
  if (!gotra) return;
  state.casteId = Number(gotra.caste_id);
  state.gotras = await DB.listGotras(state.casteId);
  state.gotraId = Number(gotra.id);
  state.globalQ = '';
  state.globalResults = [];
  state.q = '';
  state.people = [];
  state.loading = true;
  state.view = 'tree';
  state.selectedId = Number(person.id);
  save('vb_view', state.view);
  updateShareUrl(state.selectedId);
  render();
  await loadGotraPeople(Number(gotra.id), { selectedId: person.id });
}
function treeShareURL(personId) {
  const url = new URL(location.href);
  if (state.casteId) url.searchParams.set('caste', String(state.casteId));
  else url.searchParams.delete('caste');
  if (state.gotraId) url.searchParams.set('gotra', String(state.gotraId));
  else url.searchParams.delete('gotra');
  if (personId) url.searchParams.set('person', String(personId));
  else url.searchParams.delete('person');
  url.searchParams.delete('q');
  url.hash = '';
  return url.href;
}
function updateShareUrl(personId) {
  const url = new URL(location.href);
  if (state.casteId) url.searchParams.set('caste', String(state.casteId));
  else url.searchParams.delete('caste');
  if (state.gotraId) url.searchParams.set('gotra', String(state.gotraId));
  else url.searchParams.delete('gotra');
  if (personId) url.searchParams.set('person', String(personId));
  else url.searchParams.delete('person');
  url.searchParams.delete('q');
  history.replaceState(null, '', url.pathname + url.search + location.hash);
}
function sharePerson(person) {
  const gotra = state.allGotras.find(item => Number(item.id) === Number(person.gotra_id));
  const text = T.share_message(personPlain(person), gotra ? gotraLabel(gotra) : '', treeShareURL(person.id));
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
}
function shareSelectedPerson(correction) {
  const person = state.people.find(item => Number(item.id) === Number(state.selectedId));
  if (!person) return;
  const gotra = state.allGotras.find(item => Number(item.id) === Number(person.gotra_id));
  const url = treeShareURL(person.id);
  const text = correction
    ? T.correction_message(personPlain(person), gotra ? gotraLabel(gotra) : '', url)
    : T.share_message(personPlain(person), gotra ? gotraLabel(gotra) : '', url);
  window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener,noreferrer');
}
function printFamilyTree() {
  if (!state.people.length) return;
  const previous = new Set(state.expandedIds);
  const parentIds = new Set(state.people.filter(person => person.father_id).map(person => String(person.father_id)));
  state.expandedIds = parentIds;
  updateResList();
  const restore = () => {
    window.removeEventListener('afterprint', restore);
    state.expandedIds = previous;
    updateResList();
  };
  window.addEventListener('afterprint', restore, { once: true });
  window.setTimeout(() => window.print(), 50);
}
function bindSearch() {
  const cSel = document.getElementById('sel-caste');
  const gSel = document.getElementById('sel-gotra');
  const genSel = document.getElementById('sel-gen');
  const qInp = document.getElementById('inp-q');
  const globalInput = document.getElementById('global-name-search');
  const globalResults = document.getElementById('global-search-results');
  if (cSel) cSel.addEventListener('change', async e => {
    state.casteId = e.target.value ? Number(e.target.value) : null;
    state.gotraId = null; state.people = []; state.genMode = 'newest'; state.q = '';
    state.selectedId = null; state.expandedIds = new Set(); renderTreeDetail();
    const qi = document.getElementById('inp-q'); if (qi) qi.value = '';
    rebuildGotraSelect(); rebuildGenSelect(); updateResHead(); updateResList();
    try { state.gotras = state.casteId ? await DB.listGotras(state.casteId) : []; }
    catch (err) { state.gotras = []; showToast(T.toast_err, 'err'); }
    rebuildGotraSelect();
    updateShareUrl(null);
  });
  if (gSel) gSel.addEventListener('change', e => {
    const id = e.target.value ? Number(e.target.value) : null;
    updateShareUrl(null);
    loadGotraPeople(id);
  });
  if (genSel) genSel.addEventListener('change', e => { state.genMode = e.target.value || 'newest'; updateResHead(); updateResList(); });
  if (qInp) qInp.addEventListener('input', e => { state.q = e.target.value; updateResHead(); updateResList(); });
  if (globalInput) globalInput.addEventListener('input', e => {
    state.globalQ = e.target.value;
    clearTimeout(globalSearchTimer);
    globalSearchTimer = setTimeout(() => searchAllGotras(state.globalQ), 220);
  });
  if (globalResults) globalResults.addEventListener('click', e => {
    const row = e.target.closest('[data-global-person]');
    if (row) openGlobalPerson(row.dataset.globalPerson).catch(error => {
      console.error('Could not open selected family member', error);
      showToast(T.toast_err, 'err');
    });
  });
}
