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

async function downloadTreePNG() {
  const treeCanvas = document.querySelector('#tree-canvas .tree-canvas');
  if (!treeCanvas) return;

  try {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;

    const width = parseFloat(treeCanvas.style.width);
    const height = parseFloat(treeCanvas.style.height);
    if (!(width > 0 && height > 0)) throw new Error('Tree dimensions are invalid');

    const pixelRatio = 2;
    const image = document.createElement('canvas');
    image.width = Math.ceil(width * pixelRatio);
    image.height = Math.ceil(height * pixelRatio);
    const ctx = image.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable');
    ctx.scale(pixelRatio, pixelRatio);

    const rootStyle = getComputedStyle(document.documentElement);
    ctx.fillStyle = rootStyle.getPropertyValue('--bg').trim();
    ctx.fillRect(0, 0, width, height);

    const canvasRect = treeCanvas.getBoundingClientRect();
    const displayScale = canvasRect.width / width || 1;
    const edgeEls = treeCanvas.querySelectorAll('.tree-edge');
    edgeEls.forEach(edge => {
      const style = getComputedStyle(edge);
      ctx.strokeStyle = style.stroke;
      ctx.lineWidth = parseFloat(style.strokeWidth) || 2;
      ctx.lineCap = style.strokeLinecap;
      ctx.lineJoin = style.strokeLinejoin;
      ctx.globalAlpha = parseFloat(style.opacity) || 1;
      ctx.stroke(new Path2D(edge.getAttribute('d')));
    });
    ctx.globalAlpha = 1;

    function canvasFont(style) {
      return [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    }

    treeCanvas.querySelectorAll('.tree-genlab').forEach(label => {
      const style = getComputedStyle(label);
      ctx.font = canvasFont(style);
      ctx.fillStyle = style.color;
      ctx.textBaseline = 'top';
      ctx.fillText(label.textContent, parseFloat(label.style.left) || 0, parseFloat(label.style.top) || 0);
    });

    function roundedRect(x, y, w, h, radius) {
      const r = Math.min(radius, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    const shadowPattern = /(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px(?:\s+(-?[\d.]+)px)?\s+(rgba?\([^)]*\))/g;
    treeCanvas.querySelectorAll('.tree-node').forEach(node => {
      const style = getComputedStyle(node);
      const x = parseFloat(node.style.left) || 0;
      const y = parseFloat(node.style.top) || 0;
      const w = parseFloat(style.width);
      const h = parseFloat(style.height);
      const radius = parseFloat(style.borderRadius) || 0;
      const shadows = Array.from(style.boxShadow.matchAll(shadowPattern));
      ctx.save();
      ctx.globalAlpha = parseFloat(style.opacity) || 1;
      ctx.fillStyle = style.backgroundColor;

      if (shadows.length) {
        shadows.forEach(shadow => {
          ctx.shadowOffsetX = parseFloat(shadow[1]);
          ctx.shadowOffsetY = parseFloat(shadow[2]);
          ctx.shadowBlur = parseFloat(shadow[3]);
          ctx.shadowColor = shadow[5];
          roundedRect(x, y, w, h, radius);
          ctx.fill();
        });
      } else {
        roundedRect(x, y, w, h, radius);
        ctx.fill();
      }
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;

      if (node.matches('.is-hit, .is-genhl, .is-selected')) {
        ctx.strokeStyle = rootStyle.getPropertyValue('--accent').trim();
        ctx.lineWidth = node.classList.contains('is-genhl') ? 3.5 : 2.5;
        roundedRect(x, y, w, h, radius);
        ctx.stroke();
      }

      const nodeRect = node.getBoundingClientRect();
      node.querySelectorAll('.tn-root, .tn-name, .tn-sec, .tn-meta').forEach(text => {
        const textStyle = getComputedStyle(text);
        const rect = text.getBoundingClientRect();
        const centerX = x + (rect.left - nodeRect.left + rect.width / 2) / displayScale;
        const centerY = y + (rect.top - nodeRect.top + rect.height / 2) / displayScale;
        ctx.font = canvasFont(textStyle);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = textStyle.color;

        if (text.classList.contains('tn-root')) {
          const badgeWidth = rect.width / displayScale + 16;
          const badgeHeight = rect.height / displayScale + 4;
          ctx.fillStyle = style.backgroundColor;
          roundedRect(centerX - badgeWidth / 2, centerY - badgeHeight / 2, badgeWidth, badgeHeight, badgeHeight / 2);
          ctx.fill();
          ctx.strokeStyle = rootStyle.getPropertyValue('--hairline').trim();
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = textStyle.color;
        }
        ctx.fillText(text.textContent, centerX, centerY, Math.max(20, w - 20));
      });
      ctx.restore();
    });

    const blob = await new Promise((resolve, reject) => {
      image.toBlob(result => result ? resolve(result) : reject(new Error('PNG encoding failed')), 'image/png');
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'family-tree.png';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(T.tree_downloaded, 'ok');
  } catch (error) {
    console.error('Could not export family tree image', error);
    showToast(T.tree_download_err, 'err');
  }
}
