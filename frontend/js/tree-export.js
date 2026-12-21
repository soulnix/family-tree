/* =====================================================================
   js/tree-export.js — download the family tree as a LEFT-TO-RIGHT image.
   Only used when someone clicks "download image". The on-screen tree is
   not touched: this draws on an off-screen canvas from the people data.

   Usage:
     await downloadTreeImageLTR(peopleArray, {
       title: 'Panghal · Kumhar', subtitle: 'Tree 1', lang: 'en',
       filename: 'family-tree.png'
     });

   peopleArray = the people of the tree you want in the picture. Each item
   needs: id, father_id (null for the root), name_hi, name_en.
   People whose father is not in the array are drawn as roots, so you can
   also pass a single member with his ancestors/descendants.
   ===================================================================== */
'use strict';

async function renderTreeCanvasLTR(people, options) {
  const o = Object.assign({
    title: '', subtitle: '', lang: 'en', scale: 2,
    rowH: 35, boxH: 28, colGap: 46, pad: 28,
    bg: '#ECE7DD', box: '#F5F1E9', border: '#BFB6A4', line: '#AFA591',
    text: '#3A322A', muted: '#7A6E60', accent: '#B5532C', highlightDeepest: true,
    fontFamily: '"Noto Sans Devanagari", system-ui, -apple-system, "Segoe UI", sans-serif',
  }, options || {});

  // make sure the fonts are ready before measuring text
  try {
    await Promise.all([
      document.fonts.load('700 13px "Noto Sans Devanagari"'),
      document.fonts.load('400 12px "Noto Sans Devanagari"'),
    ]);
    await document.fonts.ready;
  } catch (e) { /* fall back to whatever font the browser has */ }

  // ---- build the tree from the flat list ----
  const byId = new Map();
  people.forEach(p => byId.set(Number(p.id), Object.assign({}, p, { kids: [] })));
  const roots = [];
  byId.forEach(p => {
    const father = p.father_id != null ? byId.get(Number(p.father_id)) : null;
    if (father && father !== p) father.kids.push(p); else roots.push(p);
  });
  // optional p.order lets the caller keep the on-screen sibling order; otherwise sort by id
  const byOrder = (a, b) => (a.order != null && b.order != null) ? a.order - b.order : Number(a.id) - Number(b.id);
  byId.forEach(p => p.kids.sort(byOrder));
  roots.sort(byOrder);

  // ---- rows: every person without sons gets his own row; fathers sit in the middle of their sons ----
  let nextRow = 0, maxDepth = 0;
  const columns = [];
  const walkAll = function walk(p, depth, guard) {
    if (guard > 60) return;
    p.depth = depth; maxDepth = Math.max(maxDepth, depth);
    (columns[depth] = columns[depth] || []).push(p);
    if (!p.kids.length) { p.row = nextRow++; return; }
    p.kids.forEach(k => walk(k, depth + 1, guard + 1));
    p.row = (p.kids[0].row + p.kids[p.kids.length - 1].row) / 2;
  };
  roots.forEach(r => { walkAll(r, 0, 0); nextRow += 0.6; });   // small gap between separate roots
  if (roots.length) nextRow -= 0.6;

  // ---- labels and column widths ----
  const measure = document.createElement('canvas').getContext('2d');
  const hi = o.lang === 'hi';
  const labelOf = p => {
    if (p.first != null) return { first: p.first, second: p.second || '' };   // ready-made labels
    const first = (hi ? p.name_hi || p.name_en : p.name_en || p.name_hi) || '';
    let second = (hi ? p.name_en : p.name_hi) || '';
    if (second === first) second = '';
    return { first, second };
  };
  const BOLD = '700 13px ' + o.fontFamily, NORMAL = '400 12px ' + o.fontFamily;
  const colW = columns.map(col => {
    let w = 120;
    col.forEach(p => {
      const l = (p.label = labelOf(p));
      measure.font = BOLD; let tw = measure.measureText(l.first).width;
      if (l.second) { measure.font = NORMAL; tw += 8 + measure.measureText(l.second).width; }
      w = Math.max(w, Math.ceil(tw + 22));
    });
    return w;
  });
  const colX = [];
  colW.forEach((w, i) => { colX[i] = i === 0 ? o.pad : colX[i - 1] + colW[i - 1] + o.colGap; });

  const headH = (o.title || o.subtitle) ? 62 : 0;
  const top = o.pad + headH;
  const W = Math.ceil(colX[colX.length - 1] + colW[colW.length - 1] + o.pad);
  const H = Math.ceil(top + Math.max(nextRow, 1) * o.rowH + o.pad - (o.rowH - o.boxH));

  // keep the canvas inside browser limits (iOS Safari is the strictest)
  const s = Math.max(0.5, Math.min(o.scale, Math.sqrt(16000000 / (W * H)), 16000 / Math.max(W, H)));
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(W * s); canvas.height = Math.floor(H * s);
  const ctx = canvas.getContext('2d');
  ctx.scale(s, s);
  ctx.fillStyle = o.bg; ctx.fillRect(0, 0, W, H);

  const yOf = p => top + p.row * o.rowH;
  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  };

  // title
  ctx.textBaseline = 'alphabetic';
  if (o.title) { ctx.fillStyle = o.text; ctx.font = '700 20px ' + o.fontFamily; ctx.fillText(o.title, o.pad, o.pad + 12); }
  if (o.subtitle) { ctx.fillStyle = o.muted; ctx.font = '400 13px ' + o.fontFamily; ctx.fillText(o.subtitle, o.pad, o.pad + 34); }

  // connectors
  ctx.strokeStyle = o.line; ctx.lineWidth = 1.2;
  byId.forEach(p => {
    if (!p.kids.length || p.depth === undefined) return;
    const x1 = colX[p.depth] + colW[p.depth], cy = yOf(p) + o.boxH / 2;
    const bx = x1 + o.colGap / 2;
    const ys = p.kids.map(k => yOf(k) + o.boxH / 2);
    ctx.beginPath();
    ctx.moveTo(x1, cy); ctx.lineTo(bx, cy);
    ctx.moveTo(bx, Math.min(cy, ...ys)); ctx.lineTo(bx, Math.max(cy, ...ys));
    p.kids.forEach((k, i) => { ctx.moveTo(bx, ys[i]); ctx.lineTo(colX[k.depth], ys[i]); });
    ctx.stroke();
  });

  // boxes and names
  const deepest = (o.highlightDeepest && maxDepth >= 1) ? maxDepth : -1;
  byId.forEach(p => {
    if (p.depth === undefined) return;
    const x = colX[p.depth], y = yOf(p), w = colW[p.depth];
    rr(x, y, w, o.boxH, 7);
    ctx.fillStyle = o.box; ctx.fill();
    const strong = p.hl || p.depth === deepest;          // p.hl = highlighted / selected on screen
    ctx.lineWidth = p.hl ? 2.5 : (p.depth === deepest ? 1.6 : 1);
    ctx.strokeStyle = strong ? o.accent : o.border; ctx.stroke();
    const ty = y + o.boxH * 0.67;
    ctx.fillStyle = o.text; ctx.font = BOLD; ctx.fillText(p.label.first, x + 10, ty);
    if (p.label.second) {
      const fw = ctx.measureText(p.label.first).width;
      ctx.fillStyle = o.muted; ctx.font = NORMAL; ctx.fillText(p.label.second, x + 10 + fw + 8, ty);
    }
  });
  return canvas;
}

async function downloadTreeImageLTR(people, options) {
  const o = options || {};
  const canvas = await renderTreeCanvasLTR(people, o);
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('IMAGE_EXPORT_FAILED');
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = o.filename || 'family-tree.png';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
