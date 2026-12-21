/* =====================================================================
   js/tree.js — the tree engine.
   Renders a gotra's people as an actual tree: root ancestor on top,
   descendants below, SVG elbow connectors between generations.
   - layoutForest(): deterministic tidy layout (parents centered over
     their subtree, siblings spaced by SIB_GAP, levels by generation).
   - renderTreeDiagram(): builds nodes (real <button>s, keyboard
     focusable) + connectors + GEN labels, supports zoom/fit and
     highlighting (search hits, generation ring, selected lineage).
   ===================================================================== */
'use strict';

const TREE = {
  NODE_W: 160, NODE_H: 78,
  LEVEL_GAP: 66, SIB_GAP: 24,
  GUTTER_X: 84, PAD_X: 20, PAD_Y: 16, TREE_GAP: 56,
  MIN_SCALE: 0.5, MAX_SCALE: 1.6,
};
const SVGNS = 'http://www.w3.org/2000/svg';

/* Split a flat people list into one or more root trees.
   Roots = members whose father is absent from the list. */
function buildForest(people) {
  const byId = Object.create(null);
  people.forEach(p => { byId[p.id] = p; });
  const children = Object.create(null);
  people.forEach(p => {
    if (p.father_id && byId[p.father_id]) (children[p.father_id] = children[p.father_id] || []).push(p);
  });
  Object.keys(children).forEach(fid => children[fid].sort((a, b) => {
    const A = treeKey(a.tree_no), B = treeKey(b.tree_no);
    for (let i = 0; i < Math.max(A.length, B.length); i++) { const d = (A[i] || 0) - (B[i] || 0); if (d) return d; }
    return a.id - b.id;
  }));
  const roots = people.filter(p => !p.father_id || !byId[p.father_id]).sort((a, b) =>
    a.generation - b.generation || treeKey(a.tree_no) - treeKey(b.tree_no) || a.id - b.id);
  const visited = new Set();
  function markTree(root) {
    const stack = [root.id];
    while (stack.length) {
      const id = stack.pop();
      if (visited.has(String(id))) continue;
      visited.add(String(id));
      (children[id] || []).forEach(child => stack.push(child.id));
    }
  }
  roots.forEach(markTree);
  people.slice().sort((a, b) => a.generation - b.generation || a.id - b.id).forEach(person => {
    if (!visited.has(String(person.id))) {
      roots.push(person);
      markTree(person);
    }
  });
  return { byId: byId, children: children, roots: roots };
}

function subtreeWidth(id, children, expandedIds, ancestors) {
  ancestors = ancestors || new Set();
  const key = String(id);
  if (ancestors.has(key) || !expandedIds.has(key)) return TREE.NODE_W;
  const kids = children[id];
  if (!kids || !kids.length) return TREE.NODE_W;
  const nextAncestors = new Set(ancestors);
  nextAncestors.add(key);
  let sum = 0;
  kids.forEach(k => { sum += subtreeWidth(k.id, children, expandedIds, nextAncestors); });
  sum += TREE.SIB_GAP * (kids.length - 1);
  return Math.max(TREE.NODE_W, sum);
}

/* Compute node positions. Levels follow generation (so odd data still
   draws sensibly); x follows the classic centered-subtree rule. */
function layoutForest(people, expandedIds) {
  const f = buildForest(people);
  expandedIds = expandedIds || new Set(f.roots.map(root => String(root.id)));
  const nodes = [], edges = [], genLabs = [];
  const ROW = TREE.NODE_H + TREE.LEVEL_GAP;
  let y = TREE.PAD_Y;
  let maxW = 0;
  f.roots.forEach((root, ti) => {
    const baseGen = root.generation || 1;
    let maxGen = baseGen;
    const place = (id, xStart, width, ancestors) => {
      ancestors = ancestors || new Set();
      const key = String(id);
      if (ancestors.has(key)) return;
      const nextAncestors = new Set(ancestors);
      nextAncestors.add(key);
      const p = f.byId[id];
      const g = p.generation || baseGen;
      if (g > maxGen) maxGen = g;
      nodes.push({ id: id, x: xStart + (width - TREE.NODE_W) / 2 + TREE.GUTTER_X,
        y: y + (g - baseGen) * ROW, gen: g, isRoot: id === root.id, tree: ti });
      const kids = f.children[id];
      if (kids && kids.length && expandedIds.has(key)) {
        const visibleKids = kids.filter(k => !nextAncestors.has(String(k.id)));
        const widths = visibleKids.map(k => subtreeWidth(k.id, f.children, expandedIds, nextAncestors));
        const total = widths.reduce((a, b) => a + b, 0) + TREE.SIB_GAP * (visibleKids.length - 1);
        let cx = xStart + (width - total) / 2;
        visibleKids.forEach((k, i) => { place(k.id, cx, widths[i], nextAncestors); cx += widths[i] + TREE.SIB_GAP; });
        visibleKids.forEach(k => edges.push({ from: id, to: k.id }));
      }
    };
    const w = subtreeWidth(root.id, f.children, expandedIds);
    place(root.id, 0, w);
    maxW = Math.max(maxW, w);
    (function labels() {
      const seen = Object.create(null);
      nodes.forEach(n => { if (n.tree === ti && !seen[n.gen]) { seen[n.gen] = 1; genLabs.push({ gen: n.gen, y: n.y }); } });
    })();
    y += (maxGen - baseGen + 1) * ROW + TREE.TREE_GAP;
  });
  return {
    byId: f.byId, children: f.children, roots: f.roots,
    nodes: nodes, edges: edges, genLabs: genLabs,
    width: TREE.GUTTER_X + maxW + TREE.PAD_X,
    height: Math.max(0, y - TREE.TREE_GAP + TREE.PAD_Y),
  };
}

function edgePath(a, b) {
  const x1 = a.x + TREE.NODE_W / 2, y1 = a.y + TREE.NODE_H;
  const x2 = b.x + TREE.NODE_W / 2, y2 = b.y;
  if (y2 > y1 + 10) {
    const midY = y1 + (y2 - y1) / 2;
    return 'M' + x1 + ' ' + y1 + ' V' + midY + ' H' + x2 + ' V' + y2;
  }
  return 'M' + x1 + ' ' + y1 + ' L' + x2 + ' ' + y2;
}

/* opts also accepts expandedIds and onExpand/onShare callbacks. */
function renderTreeDiagram(host, people, opts) {
  opts = opts || {};
  const forest = buildForest(people);
  const expandedIds = opts.expandedIds instanceof Set
    ? new Set(Array.from(opts.expandedIds, id => String(id)))
    : new Set(forest.roots.map(root => String(root.id)));
  const L = layoutForest(people, expandedIds);
  host.innerHTML = '';
  const sizer = document.createElement('div');
  sizer.className = 'tree-sizer';
  const canvas = document.createElement('div');
  canvas.className = 'tree-canvas';
  canvas.style.width = L.width + 'px';
  canvas.style.height = L.height + 'px';

  const pos = Object.create(null);
  L.nodes.forEach(n => { pos[n.id] = n; });

  /* connectors (decorative — node buttons carry the semantics) */
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'tree-links');
  svg.setAttribute('width', L.width);
  svg.setAttribute('height', L.height);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const edgeEls = Object.create(null);
  L.edges.forEach(e => {
    const p = document.createElementNS(SVGNS, 'path');
    p.setAttribute('class', 'tree-edge');
    p.setAttribute('d', edgePath(pos[e.from], pos[e.to]));
    svg.appendChild(p);
    edgeEls[e.from + '>' + e.to] = p;
  });
  canvas.appendChild(svg);

  /* generation labels (Latin meta — the same info is inside every node) */
  L.genLabs.forEach(g => {
    const d = document.createElement('div');
    d.className = 'tree-genlab';
    d.textContent = 'GEN ' + g.gen;
    d.style.left = '0px';
    d.style.top = (g.y + (TREE.NODE_H - 18) / 2) + 'px';
    canvas.appendChild(d);
  });

  /* nodes: real buttons so the tree is keyboard reachable */
  const nodeEls = Object.create(null);
  L.nodes.forEach(n => {
    const p = L.byId[n.id];
    const b = document.createElement('button');
    b.type = 'button';
    let cls = 'tree-node' + (n.isRoot ? ' is-root' : '');
    if (opts.matches && opts.matches.size) cls += opts.matches.has(n.id) ? ' is-hit' : (opts.dimUnmatched ? ' is-dim' : '');
    if (opts.genhl && opts.genhl.has(n.id)) cls += ' is-genhl';
    b.className = cls;
    b.style.left = n.x + 'px';
    b.style.top = n.y + 'px';
    b.dataset.id = n.id;
    b.setAttribute('aria-label', personPlain(p) + ' — ' + T.tree_sr + ' ' + (p.tree_no || '—'));
    const hasChildren = Boolean(L.children[n.id] && L.children[n.id].length);
    const np = nameParts(p);
    b.innerHTML = (n.isRoot ? '<span class="tn-root">' + esc(T.root_badge) + '</span>' : '') +
      '<span class="tn-name">' + esc(np.main) + '</span>' +
      (np.sec ? '<span class="tn-sec">' + esc(np.sec) + '</span>' : '') +
      '<span class="tn-meta">GEN ' + (p.generation || 1) + ' · ' + esc(p.tree_no || '—') + '</span>';
    b.addEventListener('click', () => { if (opts.onNodeClick) opts.onNodeClick(n.id); });
    canvas.appendChild(b);
    nodeEls[n.id] = b;

    if (hasChildren) {
      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'tree-node-action tree-node-toggle';
      toggle.style.left = (n.x + TREE.NODE_W - 22) + 'px';
      toggle.style.top = (n.y + TREE.NODE_H - 22) + 'px';
      toggle.dataset.treeAction = 'toggle';
      toggle.dataset.id = n.id;
      toggle.setAttribute('aria-expanded', String(expandedIds.has(String(n.id))));
      toggle.setAttribute('aria-label', (expandedIds.has(String(n.id)) ? T.tree_collapse : T.tree_expand) + ': ' + personPlain(p));
      toggle.textContent = expandedIds.has(String(n.id)) ? '−' : '+';
      toggle.addEventListener('click', event => {
        event.stopPropagation();
        if (opts.onExpand) opts.onExpand(n.id, !expandedIds.has(String(n.id)));
      });
      canvas.appendChild(toggle);
    }

    const share = document.createElement('button');
    share.type = 'button';
    share.className = 'tree-node-action tree-node-share';
    share.style.left = (n.x + TREE.NODE_W - 22) + 'px';
    share.style.top = (n.y - 12) + 'px';
    share.dataset.treeAction = 'share';
    share.dataset.id = n.id;
    share.setAttribute('aria-label', T.share_person + ': ' + personPlain(p));
    share.title = T.share_person;
    share.textContent = '↗';
    share.addEventListener('click', event => {
      event.stopPropagation();
      if (opts.onShare) opts.onShare(p);
    });
    canvas.appendChild(share);
  });

  sizer.appendChild(canvas);
  host.appendChild(sizer);

  /* zoom / fit — transform on canvas, sizer reserves the real space */
  let scale = 1;
  function apply(s) {
    scale = Math.max(TREE.MIN_SCALE, Math.min(TREE.MAX_SCALE, s));
    canvas.style.transform = 'scale(' + scale + ')';
    sizer.style.width = (L.width * scale) + 'px';
    sizer.style.height = (L.height * scale) + 'px';
  }
  function fit() {
    const avail = (opts.scrollEl ? opts.scrollEl.clientWidth : 800) - 32;
    apply(Math.min(1, avail / L.width));
  }
  apply(1);

  /* selected lineage: accent the root→node edges; only the clicked
     node gets the strong selection ring, ancestors get on-path */
  function select(id) {
    Object.keys(nodeEls).forEach(k => nodeEls[k].classList.remove('is-selected', 'on-path'));
    Object.keys(edgeEls).forEach(k => edgeEls[k].classList.remove('is-path'));
    if (!id || !pos[id]) return;
    let cur = id;
    const guard = Object.create(null);
    while (cur && !guard[cur]) {
      guard[cur] = 1;
      const p = L.byId[cur];
      if (p && p.father_id && L.byId[p.father_id]) {
        if (nodeEls[p.father_id]) nodeEls[p.father_id].classList.add('on-path');
        const e = edgeEls[p.father_id + '>' + cur];
        if (e) e.classList.add('is-path');
      }
      cur = (p && p.father_id && L.byId[p.father_id]) ? p.father_id : null;
    }
    if (nodeEls[id]) nodeEls[id].classList.add('is-selected');
  }
  if (opts.selectedId) select(opts.selectedId);

  /* bring first search hit into view */
  if (opts.scrollToMatches && opts.matches && opts.matches.size && opts.scrollEl) {
    const first = L.nodes.find(n => opts.matches.has(n.id));
    if (first) opts.scrollEl.scrollLeft = Math.max(0, first.x * scale - 48);
  }

  return {
    width: L.width, height: L.height,
    get scale() { return scale; },
    setScale: apply,
    fit: fit,
    select: select,
    nodeEl: id => nodeEls[id],
    byId: L.byId,
  };
}

function treePeopleFromDOM(canvasEl) {
  const nodeEls = Array.from(canvasEl.querySelectorAll('.tree-node'));
  const edgeEls = Array.from(canvasEl.querySelectorAll('.tree-edge'));
  if (!nodeEls.length) return null;

  const boxes = nodeEls.map((el, i) => {
    const st = getComputedStyle(el);
    const x = parseFloat(el.style.left) || 0;
    const y = parseFloat(el.style.top) || 0;
    const text = sel => { const t = el.querySelector(sel); return t ? t.textContent.trim() : ''; };
    return {
      id: i + 1, father_id: null, order: x,                     // order = left-to-right position on screen
      x, y, w: parseFloat(st.width), h: parseFloat(st.height),
      first: text('.tn-name'), second: text('.tn-sec'),
      hl: el.matches('.is-hit, .is-genhl, .is-selected'),
    };
  });

  const nearest = (px, py, anchor) => {
    let best = null, bestDist = Infinity;
    boxes.forEach(b => {
      const a = anchor(b), d = Math.hypot(a[0] - px, a[1] - py);
      if (d < bestDist) { bestDist = d; best = b; }
    });
    return bestDist <= 24 ? best : null;
  };
  const bottomOf = b => [b.x + b.w / 2, b.y + b.h];
  const topOf = b => [b.x + b.w / 2, b.y];

  let linked = 0;
  edgeEls.forEach(edge => {
    if (typeof edge.getTotalLength !== 'function') return;
    const len = edge.getTotalLength();
    if (!len) return;
    const a = edge.getPointAtLength(0), b = edge.getPointAtLength(len);
    // normal direction: father (bottom) -> son (top); also accept a reversed path
    let father = nearest(a.x, a.y, bottomOf), son = nearest(b.x, b.y, topOf);
    if (!(father && son)) { father = nearest(b.x, b.y, bottomOf); son = nearest(a.x, a.y, topOf); }
    if (father && son && father !== son && son.father_id === null) { son.father_id = father.id; linked++; }
  });

  // if most connector lines could not be matched, the page is built differently
  // than expected: tell the caller to use the old export instead of guessing
  if (nodeEls.length > 1 && linked < (nodeEls.length - 1) * 0.6) return null;
  return boxes;
}

// File name from the selected gotra and caste, e.g. "panghal-kumhar.png".
// It reads the caste and gotra drop-downs on the page (English part of the label
// when there is one). If it cannot find them it uses "family-tree.png".
function treeFileName() {
  const slug = text => String(text || '').normalize('NFC').toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]+/g, '-').replace(/^-+|-+$/g, '');
  const englishPart = label => {
    const parts = String(label || '').split(/[·|/()]/).map(x => x.trim()).filter(Boolean);
    return parts.find(x => /[a-z]/i.test(x)) || parts[0] || '';
  };
  const picked = pattern => {
    const select = Array.from(document.querySelectorAll('select'))
      .find(s => pattern.test((s.id || '') + ' ' + (s.name || '')) && s.value);
    const option = select && select.selectedOptions[0];
    return option ? englishPart(option.textContent) : '';
  };
  const name = [slug(picked(/gotra/i)), slug(picked(/caste/i))].filter(Boolean).join('-');
  return (name || 'family-tree') + '.png';
}

async function downloadTreePNG() {
  const treeCanvas = document.querySelector('#tree-canvas .tree-canvas');
  if (!treeCanvas) return;
  try {
    const people = (typeof downloadTreeImageLTR === 'function') ? treePeopleFromDOM(treeCanvas) : null;
    if (!people) return downloadTreePNGScreenLayout();           // safe fallback: the old top-down picture

    // use the same colours as the site (works in light and dark mode)
    const rootStyle = getComputedStyle(document.documentElement);
    const css = name => rootStyle.getPropertyValue(name).trim();
    const pick = (selector, prop) => {
      const el = treeCanvas.querySelector(selector);
      const value = el ? getComputedStyle(el)[prop] : '';
      return value && value !== 'rgba(0, 0, 0, 0)' && value !== 'none' ? value : '';
    };
    const colours = {
      bg: css('--bg'), accent: css('--accent'), border: css('--hairline'),
      box: pick('.tree-node', 'backgroundColor'),
      text: pick('.tn-name', 'color'), muted: pick('.tn-sec', 'color'),
      line: pick('.tree-edge', 'stroke'),
    };
    const options = { filename: treeFileName(), highlightDeepest: false };
    Object.keys(colours).forEach(key => { if (colours[key]) options[key] = colours[key]; });

    await downloadTreeImageLTR(people, options);
    showToast(T.tree_downloaded, 'ok');
  } catch (error) {
    console.error('Could not export family tree image', error);
    showToast(T.tree_download_err, 'err');
  }
}

