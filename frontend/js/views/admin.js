/* =====================================================================
   js/views/admin.js — login + dashboard (unchanged data rules:
   gotra/generation derive from the father; a person with children
   cannot be deleted).
   ===================================================================== */
'use strict';

function descendantsOf(id, people) {
  const kids = {};
  people.forEach(p => { if (p.father_id) { (kids[p.father_id] = kids[p.father_id] || []).push(p.id); } });
  const out = []; const stack = [id];
  while (stack.length) {
    const cur = stack.pop();
    (kids[cur] || []).forEach(k => { out.push(k); stack.push(k); });
  }
  return out;
}
function statsPanelHTML() {
  const people = state.admin.statsPeople || [];
  const gotras = state.admin.allGotras || [];
  const gotraCounts = Object.create(null);
  const generationCounts = Object.create(null);
  people.forEach(person => {
    gotraCounts[person.gotra_id] = (gotraCounts[person.gotra_id] || 0) + 1;
    generationCounts[person.generation] = (generationCounts[person.generation] || 0) + 1;
  });
  const casteCounts = Object.create(null);
  gotras.forEach(gotra => {
    casteCounts[gotra.caste_id] = (casteCounts[gotra.caste_id] || 0) + (gotraCounts[gotra.id] || 0);
  });
  const row = (label, count) => '<div class="stats-row"><span>' + esc(label) + '</span><b>' + count + '</b></div>';
  return '<details class="panel stats-panel collapsible" id="stats-details"' + (state.admin.statsOpen ? ' open' : '') + '>' +
    '<summary class="panel-title collapsible-title">' + icon('note') + esc(T.stats_title) + ' <span class="badge">' + people.length + '</span></summary>' +
    '<div class="stats-summary"><span class="tag accent">' + esc(T.stats_people) + ': ' + people.length + '</span>' +
      '<span class="tag">' + esc(T.stats_castes) + ': ' + state.castes.length + '</span>' +
      '<span class="tag">' + esc(T.stats_gotras) + ': ' + gotras.length + '</span></div>' +
    '<div class="stats-grid">' +
      '<section class="stats-column" style="max-height:260px;overflow-y:auto"><h3>' + esc(T.stats_castes) + '</h3>' +
        (state.castes.map(caste => row(casteLabel(caste), casteCounts[caste.id] || 0)).join('') || '<p class="hint">—</p>') + '</section>' +
      '<section class="stats-column" style="max-height:260px;overflow-y:auto"><h3>' + esc(T.stats_gotras) + '</h3>' +
        (gotras.map(gotra => row(gotraLabel(gotra), gotraCounts[gotra.id] || 0)).join('') || '<p class="hint">—</p>') + '</section>' +
      '<section class="stats-column" style="max-height:260px;overflow-y:auto"><h3>' + esc(T.stats_generation) + '</h3>' +
        (Object.keys(generationCounts).sort((a, b) => Number(a) - Number(b)).map(gen => row(T.gen_n(gen), generationCounts[gen])).join('') || '<p class="hint">—</p>') + '</section>' +
    '</div>' +
    '<div class="form-row mt-s4"><button type="button" class="btn btn-sm" data-action="export-csv">' + icon('download') + esc(T.export_csv) + '</button></div>' +
  '</details>';
}
function auditPanelHTML() {
  const entries = state.admin.audit || [];
  const operationLabel = operation => T['audit_' + String(operation || '').toLowerCase()] || operation;
  const rowSummary = row => row ? (row.name_hi || row.name_en || row.tree_no || row.id) : '—';
  return '<details class="panel stats-panel collapsible" id="audit-details"' + (state.admin.auditOpen ? ' open' : '') + '>' +
    '<summary class="panel-title collapsible-title">' + icon('note') + esc(T.audit_title) + ' <span class="badge">' + entries.length + '</span></summary>' +
    (entries.length ? '<div class="audit-list" style="max-height:420px;overflow-y:auto">' + entries.map(entry => {
      const before = entry.old_data;
      const after = entry.new_data;
      const details = JSON.stringify({ before: before, after: after }, null, 2);
      return '<details class="audit-entry"><summary><span class="audit-operation">' + esc(operationLabel(entry.operation)) + '</span> ' +
        esc(rowSummary(after || before)) + ' <span class="audit-meta">' + esc(entry.table_name) + ' · ' +
        esc(entry.actor_email || entry.actor_id || '—') + ' · ' +
        esc(new Date(entry.created_at).toLocaleString(state.lang === 'hi' ? 'hi-IN' : 'en')) + '</span></summary>' +
        '<pre>' + esc(details) + '</pre></details>';
    }).join('') + '</div>' : '<p class="hint">' + esc(T.audit_empty) + '</p>') +
  '</details>';
}
function renderAdmin() {
  if (!state.admin.user) {
    return '<div class="login-wrap"><section class="panel" aria-labelledby="login-t">' +
      '<h2 id="login-t" class="panel-title">' + icon('user') + esc(T.login_title) + '</h2>' +
      '<p class="hint" style="margin:-8px 0 20px">' + esc(T.login_sub) + '</p>' +
      '<form id="adm-login" novalidate>' +
        '<div class="form-grid">' +
          '<div class="field"><label class="label" for="lg-email">' + esc(T.email) + '</label>' +
            '<input class="input" id="lg-email" name="email" type="email" autocomplete="email" required></div>' +
          '<div class="field"><label class="label" for="lg-pass">' + esc(T.password) + '</label>' +
            '<input class="input" id="lg-pass" name="password" type="password" autocomplete="current-password" required></div>' +
        '</div>' +
        '<p class="form-error mt-s4" id="lg-err" role="alert" hidden>' + icon('alert') + '<span></span></p>' +
        '<div class="form-row mt-s5"><button type="submit" class="btn btn-accent">' + icon('check') + esc(T.login_btn) + '</button></div>' +
      '</form>' +
    '</section></div>';
  }
  const adm = state.admin;
  const editing = adm.editingId ? adm.people.find(p => p.id === adm.editingId) : null;
  const form = adm.form;
  const casteOpts = state.castes.map(c => '<option value="' + c.id + '"' + (adm.casteId === c.id ? ' selected' : '') + '>' + esc(casteLabel(c)) + '</option>').join('');
  const gotraOpts = adm.gotras.map(g => '<option value="' + g.id + '"' + (adm.gotraId === g.id ? ' selected' : '') + '>' + esc(gotraLabel(g)) + '</option>').join('');
  const map = byIdMap(adm.people);
  const exclude = new Set(editing ? [editing.id].concat(descendantsOf(editing.id, adm.people)) : []);
  const children = editing ? adm.people.filter(p => Number(p.father_id) === Number(editing.id)) : [];
  const fatherOpts = adm.people.slice().sort((a, b) => a.generation - b.generation).filter(p => !exclude.has(p.id)).map(p => {
    const f = p.father_id ? map[p.father_id] : null;
    const tail = f ? ' — ' + T.father_of(personPlain(f)) : ' — ' + T.root_ancestor;
    return '<option value="' + p.id + '"' + (String(form.father_id) === String(p.id) ? ' selected' : '') + '>' + esc(personPlain(p) + tail) + '</option>';
  }).join('');
  const fatherId = form.father_id ? Number(form.father_id) : null;
  const fobj = fatherId ? map[fatherId] : null;
  const autoChip = fobj ? T.auto_gen(fobj.generation + 1) : T.auto_root;

  let listInner;
  if (!adm.gotraId) listInner = emptyHTML('leaf', T.people_in, T.pick_gotra_list);
  else if (adm.loadingPeople) listInner = skeletonHTML();
  else if (!adm.people.length) listInner = emptyHTML('leaf', T.people_in, T.no_people);
  else {
    const sorted = adm.people.slice().sort((a, b) => a.generation - b.generation || treeKey(a.tree_no) - treeKey(b.tree_no) || a.id - b.id);
    listInner = '<div class="mini-list">' + sorted.map(p => {
      const f = p.father_id ? map[p.father_id] : null;
      return '<div class="p-row">' +
        '<div class="p-row-info">' +
          '<div class="p-row-name">' + personName(p) + '</div>' +
          '<div class="p-row-tags">' +
            '<span class="tag accent">' + esc(T.gen_n(p.generation)) + '</span>' +
            '<span class="tag">' + esc(T.th_tree) + ': ' + esc(p.tree_no || '—') + '</span>' +
            (f ? '<span class="tag">' + esc(T.father_of(personPlain(f).split(' (')[0])) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="p-row-actions">' +
          '<button type="button" class="icon-btn icon-btn-sm" data-act="edit" data-id="' + p.id + '" aria-label="' + esc(T.edit) + ' — ' + esc(personPlain(p)) + '">' + icon('edit') + '</button>' +
          '<button type="button" class="icon-btn icon-btn-sm" data-act="del" data-id="' + p.id + '" aria-label="' + esc(T.del) + ' — ' + esc(personPlain(p)) + '"' + (adm.people.some(child => Number(child.father_id) === Number(p.id)) ? ' disabled title="' + esc(T.toast_block) + '"' : '') + '>' + icon('trash') + '</button>' +
        '</div>' +
      '</div>';
    }).join('') + '</div>';
  }

  const casteRows = state.castes.map(c => {
    const n = (adm.allGotras || []).filter(g => g.caste_id === c.id).length;
    return '<div class="mini-row"><b>' + esc(casteLabel(c)) + '</b>' +
      '<span style="display:flex;gap:10px;align-items:center">' +
      '<span class="tag">' + esc(T.caste_count(n)) + '</span>' +
      '<button type="button" class="icon-btn icon-btn-sm" data-mg="del-caste" data-id="' + c.id + '" aria-label="' + esc(T.del) + ' — ' + esc(casteLabel(c)) + '">' + icon('trash') + '</button></span></div>';
  }).join('');
  const gotraRows = (adm.allGotras || []).map(g => {
    const c = state.castes.find(x => x.id === g.caste_id);
    return '<div class="mini-row"><b>' + esc(gotraLabel(g)) + '</b>' +
      '<span style="display:flex;gap:10px;align-items:center">' +
      '<span class="tag">' + esc(T.gotras_of) + ': ' + esc(c ? casteLabel(c) : '—') + '</span>' +
      '<button type="button" class="icon-btn icon-btn-sm" data-mg="del-gotra" data-id="' + g.id + '" aria-label="' + esc(T.del) + ' — ' + esc(gotraLabel(g)) + '">' + icon('trash') + '</button></span></div>';
  }).join('');
  const mgCasteOpts = state.castes.map(c => '<option value="' + c.id + '"' + (String(adm.newGotra.caste_id) === String(c.id) ? ' selected' : '') + '>' + esc(casteLabel(c)) + '</option>').join('');
  const reassignOptions = adm.people.filter(p => !exclude.has(p.id)).sort((a, b) =>
    a.generation - b.generation || treeKey(a.tree_no) - treeKey(b.tree_no) || a.id - b.id
  ).map(p => '<option value="' + p.id + '"' + (String(adm.reassignFatherId) === String(p.id) ? ' selected' : '') + '>' +
    esc(personPlain(p) + ' · ' + T.gen_n(p.generation)) + '</option>').join('');

  return '<div class="dash-head"><h2>' + esc(T.dash_title) + '</h2>' +
      '<span style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
        '<span class="dash-meta">' + icon('user') + esc(T.logged_as(adm.user.email || '')) + '</span>' +
        '<button type="button" class="btn btn-sm" data-action="logout">' + icon('x') + esc(T.logout) + '</button>' +
      '</span></div>' +
    '<div class="admin-grid">' +
      '<section class="panel" aria-labelledby="pf-t">' +
        '<h2 id="pf-t" class="panel-title">' + icon(editing ? 'edit' : 'plus') + esc(editing ? T.form_edit(personPlain(editing)) : T.form_add) + '</h2>' +
        '<form id="adm-form" novalidate>' +
          '<div class="form-grid cols-2">' +
            '<div class="field"><label class="label" for="adm-caste">' + esc(T.f_caste) + '</label>' +
              '<select class="select" id="adm-caste"><option value="" disabled hidden' + (adm.casteId ? '' : ' selected') + '>' + esc(T.ph_caste) + '</option>' + casteOpts + '</select></div>' +
            '<div class="field"><label class="label" for="adm-gotra">' + esc(T.f_gotra) + '</label>' +
              '<select class="select" id="adm-gotra"' + (adm.casteId ? '' : ' disabled') + '><option value="" disabled hidden' + (adm.gotraId ? '' : ' selected') + '>' + esc(adm.casteId ? T.ph_gotra : T.ph_gotra_lock) + '</option>' + gotraOpts + '</select></div>' +
          '</div>' +
          '<div class="field mt-s4"><label class="label" for="adm-father">' + esc(T.f_father) + ' <span class="opt">' + esc(T.opt) + '</span></label>' +
            '<select class="select" id="adm-father"' + (adm.gotraId ? '' : ' disabled') + '>' +
              '<option value=""' + (form.father_id ? '' : ' selected') + '>' + esc(adm.gotraId ? T.father_root : T.ph_gotra_lock) + '</option>' + fatherOpts +
            '</select>' +
            '<p class="hint">' + icon('auto') + ' <span id="adm-auto">' + esc(autoChip) + '</span></p></div>' +
          '<div class="form-grid cols-2 mt-s4">' +
            '<div class="field"><label class="label" for="adm-hi">' + esc(T.f_name_hi) + ' <span class="opt">' + esc(T.req) + '</span></label>' +
              '<input class="input" id="adm-hi" name="name_hi" required value="' + esc(form.name_hi) + '"></div>' +
            '<div class="field"><label class="label" for="adm-en">' + esc(T.f_name_en) + ' <span class="opt">' + esc(T.opt) + '</span></label>' +
              '<input class="input" id="adm-en" name="name_en" value="' + esc(form.name_en) + '"></div>' +
          '</div>' +
          '<div class="field mt-s4"><label class="label" for="adm-tree">' + esc(T.f_tree) + ' <span class="opt">' + esc(T.opt) + '</span></label>' +
            '<input class="input" id="adm-tree" name="tree_no" value="' + esc(form.tree_no) + '" placeholder="' + esc(T.ph_tree) + '"></div>' +
          '<div class="field mt-s4"><label class="label" for="adm-notes">' + esc(T.f_notes) + ' <span class="opt">' + esc(T.opt) + '</span></label>' +
            '<textarea class="textarea" id="adm-notes" name="notes" placeholder="' + esc(T.ph_notes) + '">' + esc(form.notes) + '</textarea></div>' +
          (editing && children.length ? '<section class="reassign-box" aria-labelledby="reassign-title">' +
            '<h3 id="reassign-title">' + esc(T.reassign_title) + '</h3><p class="hint">' + esc(T.reassign_hint) + '</p>' +
            '<div class="form-row"><div class="field"><label class="label" for="adm-reassign-father">' + esc(T.reassign_parent) + '</label>' +
              '<select class="select" id="adm-reassign-father"><option value="">' + esc(T.father_root) + '</option>' + reassignOptions + '</select></div>' +
              '<button type="button" class="btn btn-sm" data-action="reassign-children" data-id="' + editing.id + '">' + esc(T.reassign_title) + ' (' + children.length + ')</button></div>' +
          '</section>' : '') +
          '<p class="form-error mt-s4" id="adm-form-err" role="alert" hidden></p>' +
          '<div class="form-row mt-s5">' +
            '<button type="submit" class="btn btn-accent">' + icon(editing ? 'check' : 'plus') + esc(editing ? T.update : T.save) + '</button>' +
            (editing ? '<button type="button" class="btn" data-action="cancel-edit">' + icon('x') + esc(T.cancel) + '</button>' : '') +
          '</div>' +
        '</form>' +
      '</section>' +
      '<section class="panel" aria-labelledby="pl-t">' +
        '<h2 id="pl-t" class="panel-title">' + icon('leaf') + esc(T.people_in) + (adm.gotraId && adm.people.length ? ' <span class="badge">' + adm.people.length + '</span>' : '') + '</h2>' +
        '<div id="adm-list" style="max-height:min(70vh,520px);overflow-y:auto;padding-right:6px">' + listInner + '</div>' +
      '</section>' +
    '</div>' +
    statsPanelHTML() +
    auditPanelHTML() +
    '<section class="manage-grid" aria-labelledby="pm-t">' +
      '<div class="panel panel-md" role="region" aria-labelledby="pm-t"><h2 id="pm-t" class="panel-title" style="font-size:var(--fs-h3)">' + icon('leaf') + esc(T.caste_form_t) + '</h2>' +
        '<form id="mg-caste-form" novalidate>' +
          '<div class="field"><label class="label" for="mgc-hi">' + esc(T.f_name_hi) + ' <span class="opt">' + esc(T.req) + '</span></label>' +
            '<input class="input" id="mgc-hi" value="' + esc(adm.newCaste.name_hi) + '"></div>' +
          '<div class="field mt-s3"><label class="label" for="mgc-en">' + esc(T.f_name_en) + ' <span class="opt">' + esc(T.opt) + '</span></label>' +
            '<input class="input" id="mgc-en" value="' + esc(adm.newCaste.name_en) + '"></div>' +
          '<div class="form-row mt-s4"><button type="submit" class="btn btn-sm btn-accent">' + icon('plus') + esc(T.add) + '</button></div>' +
        '</form>' +
        '<div class="mini-list">' + casteRows + '</div>' +
      '</div>' +
      '<div class="panel panel-md" role="region"><h2 class="panel-title" style="font-size:var(--fs-h3)">' + icon('leaf') + esc(T.gotra_form_t) + '</h2>' +
        '<form id="mg-gotra-form" novalidate>' +
          '<div class="field"><label class="label" for="mgg-caste">' + esc(T.f_caste) + '</label>' +
            '<select class="select" id="mgg-caste"><option value="" disabled hidden' + (adm.newGotra.caste_id ? '' : ' selected') + '>' + esc(T.ph_caste) + '</option>' + mgCasteOpts + '</select></div>' +
          '<div class="field mt-s3"><label class="label" for="mgg-hi">' + esc(T.f_name_hi) + ' <span class="opt">' + esc(T.req) + '</span></label>' +
            '<input class="input" id="mgg-hi" value="' + esc(adm.newGotra.name_hi) + '"></div>' +
          '<div class="field mt-s3"><label class="label" for="mgg-en">' + esc(T.f_name_en) + ' <span class="opt">' + esc(T.opt) + '</span></label>' +
            '<input class="input" id="mgg-en" value="' + esc(adm.newGotra.name_en) + '"></div>' +
          '<div class="form-row mt-s4"><button type="submit" class="btn btn-sm btn-accent">' + icon('plus') + esc(T.add) + '</button></div>' +
        '</form>' +
        '<div class="mini-list">' + gotraRows + '</div>' +
      '</div>' +
    '</section>';
}
async function loadAdminGotras(casteId) {
  const adm = state.admin;
  adm.gotraId = null; adm.people = []; adm.form.father_id = '';
  try { adm.gotras = casteId ? await DB.listGotras(casteId) : []; }
  catch (e) { adm.gotras = []; showToast(T.toast_err, 'err'); }
}
async function loadAdminPeople(gotraId) {
  const adm = state.admin;
  adm.loadingPeople = true; adm.people = [];
  if (gotraId) {
    try { adm.people = await DB.listPeople(gotraId); }
    catch (e) { adm.people = []; showToast(T.toast_err, 'err'); }
  }
  adm.loadingPeople = false;
}
async function refreshAdminRefs() {
  try {
    state.castes = await DB.listCastes();
    state.admin.allGotras = await DB.listAllGotras();
    state.admin.statsPeople = await DB.listStats();
    state.admin.audit = await DB.listAudit();
  }
  catch (e) { showToast(T.toast_err, 'err'); }
}
function sameName(a, b) {
  return String(a || '').normalize('NFC').trim().toLocaleLowerCase() ===
    String(b || '').normalize('NFC').trim().toLocaleLowerCase();
}
async function persistAdminPerson(values, errorBox) {
  const adm = state.admin;
  const showError = text => {
    if (errorBox) { errorBox.textContent = text; errorBox.hidden = false; }
    else showToast(text, 'err');
  };
  try {
    if (adm.editingId) await DB.updatePerson(adm.editingId, values);
    else await DB.insertPerson(values);
    showToast(adm.editingId ? T.toast_updated : T.toast_saved, 'ok');
    adm.editingId = null;
    adm.form = { name_hi: '', name_en: '', father_id: '', tree_no: '', notes: '' };
    await loadAdminPeople(adm.gotraId);
    await refreshAdminStats();
    render();
    const input = document.getElementById('adm-hi');
    if (input) input.focus();
  } catch (error) {
    console.error('Could not save family member', error);
    showError(T.toast_err);
  }
}
async function refreshAdminStats() {
  try {
    state.admin.statsPeople = await DB.listStats();
    state.admin.audit = await DB.listAudit();
  }
  catch (error) {
    console.error('Could not refresh family statistics', error);
    showToast(T.toast_err, 'err');
  }
}
async function downloadAllCSV() {
  if (!state.admin.user) return;
  try {
    const people = await DB.listAllPeople();
    const map = byIdMap(people);
    const gotraMap = Object.fromEntries((state.admin.allGotras || []).map(g => [g.id, g]));
    const casteMap = Object.fromEntries(state.castes.map(c => [c.id, c]));
    const fields = ['id', 'name_hi', 'name_en', 'father_id', 'father_name_hi', 'gotra', 'caste', 'generation', 'tree_no', 'notes'];
    const cell = value => {
      let text = String(value == null ? '' : value);
      if (/^[=+\-@]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    };
    const rows = people.map(person => {
      const gotra = gotraMap[person.gotra_id];
      const father = person.father_id ? map[person.father_id] : null;
      const caste = gotra && casteMap[gotra.caste_id];
      return [
        person.id, person.name_hi, person.name_en, person.father_id,
        father ? father.name_hi : '', gotra ? gotra.name_hi : '',
        caste ? caste.name_hi : '', person.generation, person.tree_no, person.notes,
      ].map(cell).join(',');
    });
    const blob = new Blob(['\uFEFF' + fields.map(cell).join(',') + '\r\n' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'family-tree-backup-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(T.export_ready, 'ok');
  } catch (error) {
    console.error('Could not export family records', error);
    showToast(T.export_error, 'err');
  }
}
function reassignChildrenFromAdmin(id) {
  const adm = state.admin;
  const person = adm.people.find(item => Number(item.id) === Number(id));
  if (!person) return;
  const children = adm.people.filter(item => Number(item.father_id) === Number(id));
  if (!children.length) { showToast(T.reassign_empty, 'err'); return; }
  const select = document.getElementById('adm-reassign-father');
  const newFatherId = select && select.value ? Number(select.value) : null;
  const target = newFatherId ? adm.people.find(item => Number(item.id) === newFatherId) : null;
  const descendants = new Set(descendantsOf(person.id, adm.people).map(Number));
  if (newFatherId && (newFatherId === Number(person.id) || descendants.has(newFatherId))) {
    showToast(T.toast_err, 'err');
    return;
  }
  openConfirm(T.reassign_title, T.reassign_confirm(personPlain(person), target ? personPlain(target) : T.root_ancestor), async () => {
    try {
      await DB.reassignChildren(person.id, newFatherId);
      adm.reassignFatherId = '';
      await loadAdminPeople(adm.gotraId);
      await refreshAdminStats();
      showToast(T.reassign_done, 'ok');
      render();
    } catch (error) {
      console.error('Could not reassign family members', error);
      showToast(T.toast_err, 'err');
    }
  });
}
function bindAdmin() {
  const adm = state.admin;
  const statsDetails = document.getElementById('stats-details');
  if (statsDetails) statsDetails.addEventListener('toggle', () => { adm.statsOpen = statsDetails.open; });
  const auditDetails = document.getElementById('audit-details');
  if (auditDetails) auditDetails.addEventListener('toggle', () => { adm.auditOpen = auditDetails.open; });
  const loginForm = document.getElementById('adm-login');
  if (loginForm) loginForm.addEventListener('submit', async e => {
    e.preventDefault();
    const email = document.getElementById('lg-email').value;
    const pass = document.getElementById('lg-pass').value;
    try {
      adm.user = await DB.signIn(email, pass);
      adm.error = null; adm.sessionChecked = true;
      showToast(T.toast_login, 'ok');
      await refreshAdminRefs();
      render();
    } catch (err) {
      const loginMessage = err && err.message === 'ADMIN_REQUIRED' ? T.login_admin_required : T.login_err;
      adm.error = loginMessage;
      const eb = document.getElementById('lg-err');
      if (eb) { eb.querySelector('span').textContent = loginMessage; eb.hidden = false; }
      else render();
      const em = document.getElementById('lg-email'); if (em) em.focus();
    }
  });
  const logoutBtn = document.querySelector('[data-action=logout]');
  if (logoutBtn) logoutBtn.addEventListener('click', async () => {
    try { await DB.signOut(); } catch (e) {}
    adm.user = null; adm.editingId = null;
    adm.form = { name_hi: '', name_en: '', father_id: '', tree_no: '', notes: '' };
    showToast(T.toast_logout, 'ok'); render();
  });

  const casteSel = document.getElementById('adm-caste');
  const gotraSel = document.getElementById('adm-gotra');
  const fatherSel = document.getElementById('adm-father');
  const form = document.getElementById('adm-form');
  const reassignFatherSel = document.getElementById('adm-reassign-father');
  if (reassignFatherSel) reassignFatherSel.addEventListener('change', e => { adm.reassignFatherId = e.target.value; });
  if (casteSel) casteSel.addEventListener('change', async e => {
    adm.casteId = e.target.value ? Number(e.target.value) : null;
    adm.editingId = null;
    await loadAdminGotras(adm.casteId);
    render();
  });
  if (gotraSel) gotraSel.addEventListener('change', async e => {
    adm.gotraId = e.target.value ? Number(e.target.value) : null;
    adm.editingId = null;
    adm.form.father_id = '';
    adm.loadingPeople = true; render();
    await loadAdminPeople(adm.gotraId);
    render();
  });
  if (fatherSel) fatherSel.addEventListener('change', e => {
    adm.form.father_id = e.target.value;
    const map = byIdMap(adm.people);
    const f = e.target.value ? map[Number(e.target.value)] : null;
    const chip = document.getElementById('adm-auto');
    if (chip) chip.textContent = f ? T.auto_gen(f.generation + 1) : T.auto_root;
  });
  if (form) {
    ['adm-hi', 'adm-en', 'adm-tree', 'adm-notes'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', e => { adm.form[e.target.name] = e.target.value; });
    });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const errBox = document.getElementById('adm-form-err');
      const showErr = m => { if (errBox) { errBox.textContent = m; errBox.hidden = false; } else showToast(m, 'err'); };
      if (errBox) errBox.hidden = true;
      const hi = adm.form.name_hi.trim();
      if (!hi) { showErr(T.err_name); const el = document.getElementById('adm-hi'); if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); } return; }
      if (!adm.gotraId) { showErr(T.err_gotra); return; }
      const fatherId = adm.form.father_id ? Number(adm.form.father_id) : null;
      const f = fatherId ? adm.people.find(p => p.id === fatherId) : null;
      const v = {
        name_hi: hi, name_en: adm.form.name_en.trim() || null,
        father_id: fatherId,
        gotra_id: f ? f.gotra_id : adm.gotraId,
        generation: f ? f.generation + 1 : 1,
        tree_no: adm.form.tree_no.trim() || null,
        notes: adm.form.notes.trim() || null,
      };
      if (!adm.editingId) {
        const duplicate = adm.people.find(person =>
          Number(person.gotra_id) === Number(v.gotra_id) &&
          (person.father_id ? Number(person.father_id) : null) === (v.father_id ? Number(v.father_id) : null) &&
          sameName(person.name_hi, v.name_hi)
        );
        if (duplicate) {
          const duplicateFather = duplicate.father_id ? adm.people.find(person => Number(person.id) === Number(duplicate.father_id)) : null;
          openConfirm(T.duplicate_title, T.duplicate_msg(v.name_hi, duplicateFather ? personPlain(duplicateFather) : T.root_ancestor), () => persistAdminPerson(v, errBox));
          return;
        }
      }
      await persistAdminPerson(v, errBox);
    });
  }
  const cancelBtn = document.querySelector('[data-action=cancel-edit]');
  if (cancelBtn) cancelBtn.addEventListener('click', () => {
    adm.editingId = null;
    adm.form = { name_hi: '', name_en: '', father_id: '', tree_no: '', notes: '' };
    render();
  });
  const list = document.getElementById('adm-list');
  if (list) list.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const id = Number(b.dataset.id);
    if (b.dataset.act === 'edit') {
      const p = adm.people.find(x => x.id === id); if (!p) return;
      adm.editingId = id;
      adm.form = { name_hi: p.name_hi || '', name_en: p.name_en || '', father_id: p.father_id ? String(p.father_id) : '', tree_no: p.tree_no || '', notes: p.notes || '' };
      adm.reassignFatherId = '';
      render();
      const el = document.getElementById('adm-hi'); if (el) el.focus();
    } else if (b.dataset.act === 'del') {
      const p = adm.people.find(x => x.id === id); if (!p) return;
      if (adm.people.some(x => x.father_id === id)) { showToast(T.toast_block, 'err'); return; }
      openConfirm(T.confirm_title, T.confirm_msg(personPlain(p)), async () => {
        try {
          await DB.deletePerson(id);
          showToast(T.toast_deleted, 'ok');
          if (adm.editingId === id) { adm.editingId = null; adm.form = { name_hi: '', name_en: '', father_id: '', tree_no: '', notes: '' }; }
          await loadAdminPeople(adm.gotraId);
          await refreshAdminStats();
          render();
        } catch (err) { showToast(err && err.message === 'HAS_CHILDREN' ? T.toast_block : T.toast_err, 'err'); }
      });
    }
  });
  const mgCasteForm = document.getElementById('mg-caste-form');
  if (mgCasteForm) mgCasteForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (!adm.newCaste.name_hi.trim()) { showToast(T.err_name, 'err'); return; }
    try { await DB.insertCaste({ name_hi: adm.newCaste.name_hi.trim(), name_en: adm.newCaste.name_en.trim() || null });
      showToast(T.toast_caste, 'ok');
      adm.newCaste = { name_hi: '', name_en: '' };
      await refreshAdminRefs(); render();
    } catch (err) { showToast(T.toast_err, 'err'); }
  });
  ['mgc-hi', 'mgc-en'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', e => { adm.newCaste[e.target.id === 'mgc-hi' ? 'name_hi' : 'name_en'] = e.target.value; });
  });
  const mgGotraForm = document.getElementById('mg-gotra-form');
  if (mgGotraForm) mgGotraForm.addEventListener('submit', async e => {
    e.preventDefault();
    if (!adm.newGotra.caste_id || !adm.newGotra.name_hi.trim()) { showToast(T.err_name, 'err'); return; }
    try { await DB.insertGotra({ caste_id: Number(adm.newGotra.caste_id), name_hi: adm.newGotra.name_hi.trim(), name_en: adm.newGotra.name_en.trim() || null });
      showToast(T.toast_gotra, 'ok');
      adm.newGotra = { caste_id: '', name_hi: '', name_en: '' };
      await refreshAdminRefs();
      if (adm.casteId) adm.gotras = await DB.listGotras(adm.casteId);
      render();
    } catch (err) { showToast(T.toast_err, 'err'); }
  });
  const mggCaste = document.getElementById('mgg-caste');
  if (mggCaste) mggCaste.addEventListener('change', e => { adm.newGotra.caste_id = e.target.value; });
  ['mgg-hi', 'mgg-en'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', e => { adm.newGotra[e.target.id === 'mgg-hi' ? 'name_hi' : 'name_en'] = e.target.value; });
  });
  const manage = document.querySelector('.manage-grid');
  if (manage) manage.addEventListener('click', e => {
    const b = e.target.closest('[data-mg]'); if (!b) return;
    const id = Number(b.dataset.id);
    if (b.dataset.mg === 'del-caste') {
      if ((adm.allGotras || []).some(g => g.caste_id === id)) { showToast(T.block_caste, 'err'); return; }
      openConfirm(T.confirm_title, T.confirm_msg(casteLabel(state.castes.find(c => c.id === id) || {})), async () => {
        try { await DB.deleteCaste(id); showToast(T.toast_caste_del, 'ok'); await refreshAdminRefs(); render(); }
        catch (err) { showToast(T.block_caste, 'err'); }
      });
    } else if (b.dataset.mg === 'del-gotra') {
      openConfirm(T.confirm_title, T.confirm_msg(gotraLabel((adm.allGotras || []).find(g => g.id === id) || {})), async () => {
        try { await DB.deleteGotra(id); showToast(T.toast_gotra_del, 'ok'); await refreshAdminRefs(); if (adm.casteId) adm.gotras = await DB.listGotras(adm.casteId); render(); }
        catch (err) { showToast(T.block_gotra, 'err'); }
      });
    }
  });
}
