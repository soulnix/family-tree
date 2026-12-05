/* =====================================================================
   js/ui.js — app state, shared helpers, toast, confirm dialog.
   ===================================================================== */
'use strict';

function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

const VIEWS = ['tree', 'cards', 'table'];
const state = {
  lang: qs.get('lang') || stored('vb_lang') || 'hi',
  theme: document.documentElement.getAttribute('data-theme') || 'light',
  route: 'search',
  dataUnavailable: false,
  view: (function () { const v = qs.get('view') || stored('vb_view'); return VIEWS.indexOf(v) > -1 ? v : 'tree'; })(),
  castes: [], gotras: [], people: [],
  casteId: null, gotraId: null,
  genMode: 'newest', q: '',
  globalQ: '', globalResults: [], globalSearchToken: 0,
  allGotras: [], expandedIds: new Set(), expandedGotraId: null,
  loading: false,
  selectedId: Number(qs.get('person')) || null,
  treeFit: true,
  admin: {
    user: null, sessionChecked: false, error: null,
    casteId: null, gotraId: null, gotras: [], people: [], loadingPeople: false,
    statsPeople: [], audit: [], reassignFatherId: '',
    editingId: null,
    form: { name_hi: '', name_en: '', father_id: '', tree_no: '', notes: '' },
    newCaste: { name_hi: '', name_en: '' },
    newGotra: { caste_id: '', name_hi: '', name_en: '' },
  },
};
if (qs.get('gen')) state.genMode = qs.get('gen');
if (qs.get('q')) state.q = qs.get('q');
if (qs.get('caste')) state.casteId = Number(qs.get('caste')) || null;
state.gotraId = Number(qs.get('gotra')) || null;

/* --- tiny rendering helpers ---------------------------------------------- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function icon(name) { return '<svg aria-hidden="true" focusable="false"><use href="#i-' + name + '"></use></svg>'; }
function nameParts(p) {
  const hi = p.name_hi || '', en = p.name_en || '';
  if (state.lang === 'en' && en) return { main: en, sec: hi };
  return { main: hi, sec: en };
}
function personName(p) {
  if (!p) return '—';
  const n = nameParts(p);
  return n.sec ? esc(n.main) + ' <span class="sec">' + esc(n.sec) + '</span>' : esc(n.main);
}
function personPlain(p) {
  if (!p) return '';
  const n = nameParts(p);
  return n.sec ? n.main + ' (' + n.sec + ')' : n.main;
}
function casteLabel(c) {
  if (state.lang === 'en' && c.name_en) return c.name_en + (c.name_hi ? ' · ' + c.name_hi : '');
  return c.name_hi + (c.name_en ? ' · ' + c.name_en : '');
}
function gotraLabel(g) { return casteLabel(g); }
function byIdMap(list) { return Object.fromEntries(list.map(p => [p.id, p])); }
function gfOf(p, map) {
  if (!p || !p.father_id) return null;
  const f = map[p.father_id];
  if (!f || !f.father_id) return null;
  return map[f.father_id] || null;
}
function treeKey(t) { return String(t || '9999').split('.').map(n => Number(n) || 0); }

/* genList = members of the active generation filter (before name search);
   list = genList after the name search. maxGen = newest generation. */
function visiblePeople() {
  const all = state.people;
  const maxGen = all.length ? Math.max.apply(null, all.map(p => p.generation)) : 0;
  let genList = all;
  if (state.genMode === 'newest') genList = all.filter(p => p.generation === maxGen);
  else if (state.genMode !== 'all') genList = all.filter(p => p.generation === Number(state.genMode));
  const q = state.q.trim().toLowerCase();
  let list = genList;
  if (q) list = genList.filter(p => (p.name_hi || '').toLowerCase().includes(q) || (p.name_en || '').toLowerCase().includes(q));
  list = list.slice().sort((a, b) => {
    const A = treeKey(a.tree_no), B = treeKey(b.tree_no);
    for (let i = 0; i < Math.max(A.length, B.length); i++) { const d = (A[i] || 0) - (B[i] || 0); if (d) return d; }
    return a.id - b.id;
  });
  return { list: list, genList: genList, maxGen: maxGen };
}

/* --- toast ------------------------------------------------------------------ */
let toastTimer = null;
function showToast(msg, type) {
  const old = document.querySelector('.toast-wrap'); if (old) old.remove();
  const wrap = document.createElement('div');
  wrap.className = 'toast-wrap';
  wrap.setAttribute('role', 'status'); wrap.setAttribute('aria-live', 'polite');
  wrap.innerHTML = '<div class="toast ' + (type === 'err' ? 'err' : 'ok') + '">' + icon(type === 'err' ? 'alert' : 'check') + '<span>' + esc(msg) + '</span></div>';
  document.body.appendChild(wrap);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => wrap.remove(), 3800);
}

/* --- confirm dialog (focus-trapped, Esc closes) ------------------------------- */
let lastFocus = null;
function openConfirm(title, msg, onYes) {
  lastFocus = document.activeElement;
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="cf-t">' +
    '<h3 id="cf-t">' + icon('alert') + esc(title) + '</h3><p>' + esc(msg) + '</p>' +
    '<div class="form-row"><button type="button" class="btn" data-cf="no">' + icon('x') + esc(T.no_cancel) + '</button>' +
    '<button type="button" class="btn btn-danger" data-cf="yes">' + icon('trash') + esc(T.yes_del) + '</button></div></div>';
  document.body.appendChild(ov);
  const no = ov.querySelector('[data-cf=no]'), yes = ov.querySelector('[data-cf=yes]');
  no.focus();
  function onKey(e) {
    if (e.key === 'Escape') { close(); return; }
    if (e.key === 'Tab') {
      const els = [no, yes]; const i = els.indexOf(document.activeElement);
      e.preventDefault(); els[(i + (e.shiftKey ? -1 : 1) + 2) % 2].focus();
    }
  }
  function close() { ov.remove(); document.removeEventListener('keydown', onKey); if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  document.addEventListener('keydown', onKey);
  ov.addEventListener('click', e => { if (e.target === ov) close(); });
  no.addEventListener('click', close);
  yes.addEventListener('click', () => { close(); onYes(); });
}
