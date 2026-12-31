// Finds a way along the ground for every road: round the things, not through them, and apart from other roads.
import { SV } from './sv.js';
SV.route = function (scene, roads) {
  const G = SV.G, M = 6, L = { nodes: Object.fromEntries(scene.items), rects: scene.slabs }, all = [...scene.items.values(), ...scene.slabs];
  if (!all.length) return [];
  const X0 = Math.floor(Math.min(...all.map(r => r.x)) / G) - M, Y0 = Math.floor(Math.min(...all.map(r => r.y)) / G) - M;
  const cols = Math.ceil(Math.max(...all.map(r => r.x + r.w)) / G) - X0 + M + 1, rows = Math.ceil(Math.max(...all.map(r => r.y + r.h)) / G) - Y0 + M + 1, N = cols * rows;
  const D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const block = new Uint8Array(N), soft = new Float32Array(N), occ = new Uint8Array(N), near = new Uint8Array(N);
  const cx = x => Math.round(x / G) - X0, cy = y => Math.round(y / G) - Y0;
  for (const n of Object.values(L.nodes)) {
    for (let y = cy(n.y) - 2; y <= cy(n.y + n.h) + 2; y++) for (let x = cx(n.x) - 2; x <= cx(n.x + n.w) + 2; x++) {
      if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
      const inside = x >= cx(n.x) && x <= cx(n.x + n.w) && y >= cy(n.y) && y <= cy(n.y + n.h);
      if (inside) block[y * cols + x] = 1; else soft[y * cols + x] += 0.8;
    }
  }
  for (const r of L.rects) { // a slab hides the ground just behind it, so cross that strip but don't run along it
    const x0 = cx(r.x), x1 = cx(r.x + r.w), y0 = cy(r.y), y1 = cy(r.y + r.h);
    for (let y = y0 - 3; y <= y1; y++) for (let x = x0 - 3; x <= x1; x++) if ((x < x0 || y < y0) && x >= 0 && y >= 0) soft[y * cols + x] += 3;
  }
  for (const r of L.rects) { // don't drop over the front edge where the name is printed
    const x1 = cx(r.x + Math.min(r.w - 2 * G, 24 + (r.node.label || r.name).length * 12));
    for (let x = cx(r.x); x <= x1; x++) { const y = cy(r.y + r.h); if (x >= 0 && y >= 0 && x < cols && y < rows) soft[y * cols + x] += 18; }
  }
  const used = {};
  const ports = name => {
    const n = L.nodes[name], mx = n.x + n.w / 2, my = n.y + n.h / 2, tallN = n.h > 5 * G, long = n.w > 7 * G, out = [];
    const add = (x, y, d, c) => {
      const id = name + x + ',' + y;
      out.push({ x, y, d, id, cost: c + (used[id] || 0) * 14, cell: (cy(y) + D[d][1]) * cols + cx(x) + D[d][0] });
    };
    for (const o of tallN ? [0, 1, -1, 2, -2] : [0]) { add(n.x + n.w, my + o * G, 0, Math.abs(o) * .4); add(n.x, my + o * G, 4, Math.abs(o) * .4); }
    for (const o of long ? [0, 3, -3] : [0, 1, -1, 2, -2]) { add(mx + o * G, n.y + n.h, 2, Math.abs(o) * .3); add(mx + o * G, n.y, 6, Math.abs(o) * .3); }
    return out;
  };
  const S = N * 8, g = new Float32Array(S), seen = new Int32Array(S), prev = new Int32Array(S), done = new Int32Array(S);
  let run = 0;
  const TURN = [0, 9, 4];
  const find = (a, b) => {
    run++;
    const src = ports(a), dst = ports(b), t = L.nodes[b], goals = new Map();
    dst.forEach(p => goals.set(p.cell * 8 + (p.d + 4) % 8, p));
    const tx0 = cx(t.x) - 1, tx1 = cx(t.x + t.w) + 1, ty0 = cy(t.y) - 1, ty1 = cy(t.y + t.h) + 1;
    const h = c => { const x = c % cols, y = c / cols | 0, dx = Math.max(tx0 - x, 0, x - tx1), dy = Math.max(ty0 - y, 0, y - ty1); return Math.max(dx, dy) + Math.min(dx, dy); };
    const heap = []; // [f, state]
    const push = (f, s) => { let i = heap.length; heap.push([f, s]); while (i) { const p = i - 1 >> 1; if (heap[p][0] <= f) break; heap[i] = heap[p]; i = p; } heap[i] = [f, s]; };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; }
      return top[1];
    };
    const start = new Map();
    for (const p of src) { if (block[p.cell]) continue; const s = p.cell * 8 + p.d; g[s] = p.cost; seen[s] = run; prev[s] = -1; start.set(s, p); push(g[s] + h(p.cell), s); }
    let best = null, bestCost = Infinity;
    while (heap.length) {
      if (heap[0][0] >= bestCost) break;
      const s = pop(); if (done[s] === run) continue; done[s] = run;
      const c = s >> 3, d = s & 7, x = c % cols, y = c / cols | 0;
      const goal = goals.get(s);
      if (goal && g[s] + goal.cost < bestCost) { bestCost = g[s] + goal.cost; best = s; }
      for (let k = -2; k <= 2; k += 2) {
        const nd = (d + k + 8) % 8, nx = x + D[nd][0], ny = y + D[nd][1];
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const nc = ny * cols + nx; if (block[nc]) continue;
        const ax = 1 << nd % 4;
        const cost = g[s] + (nd % 2 ? 1.414 : 1) + TURN[Math.abs(k)] + soft[nc] + (occ[nc] & ax ? 14 : occ[nc] ? 4 : 0) + (near[nc] & ax ? 3 : 0);
        const ns = nc * 8 + nd;
        if (seen[ns] === run && g[ns] <= cost) continue;
        g[ns] = cost; seen[ns] = run; prev[ns] = s; push(cost + h(nc), ns);
      }
    }
    if (best === null) { const A = L.nodes[a], B = L.nodes[b]; return [[A.x + A.w / 2, A.y + A.h / 2], [B.x + B.w / 2, B.y + B.h / 2]]; }
    const end = goals.get(best), pts = [[end.x, end.y]]; let s = best, first = s;
    while (s !== -1) {
      const c = s >> 3, x = c % cols, y = c / cols | 0, ax = 1 << (s & 7) % 4;
      pts.push([(x + X0) * G, (y + Y0) * G]); occ[c] |= ax;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const q = (y + i) * cols + x + j; if (q >= 0 && q < N) near[q] |= ax; }
      first = s; s = prev[s];
    }
    const st = start.get(first); pts.push([st.x, st.y]);
    used[st.id] = (used[st.id] || 0) + 1; used[end.id] = (used[end.id] || 0) + 1;
    return pts.reverse();
  };
  const mid = n => [L.nodes[n].x + L.nodes[n].w / 2, L.nodes[n].y + L.nodes[n].h / 2];
  const far = r => Math.hypot(mid(r.a)[0] - mid(r.b)[0], mid(r.a)[1] - mid(r.b)[1]), paths = [];
  for (const r of [...roads].sort((p, q) => far(p) - far(q))) paths[r.id] = SV.smooth(find(r.a, r.b));
  return paths;
};
// Drops straight-through points, rounds the corners and samples the line evenly.
SV.smooth = function (pts) {
  const v = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = v[v.length - 1], b = pts[i], c = pts[i + 1];
    if (Math.abs((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])) > .01) v.push(b);
  }
  v.push(pts[pts.length - 1]);
  const f = [v[0]];
  for (let i = 1; i < v.length - 1; i++) {
    const [a, b, c] = [v[i - 1], v[i], v[i + 1]], la = Math.hypot(b[0] - a[0], b[1] - a[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const r = Math.min(20, la / 2, lc / 2), p = [b[0] + (a[0] - b[0]) * r / la, b[1] + (a[1] - b[1]) * r / la], q = [b[0] + (c[0] - b[0]) * r / lc, b[1] + (c[1] - b[1]) * r / lc];
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; f.push([u * u * p[0] + 2 * u * t * b[0] + t * t * q[0], u * u * p[1] + 2 * u * t * b[1] + t * t * q[1]]); }
  }
  f.push(v[v.length - 1]);
  const at = [0]; for (let i = 1; i < f.length; i++) at.push(at[i - 1] + Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1]));
  const len = at[at.length - 1], n = 120, s = []; let j = 1;
  for (let i = 0; i <= n; i++) {
    const w = len * i / n; while (j < f.length - 1 && at[j] < w) j++;
    const k = at[j] === at[j - 1] ? 0 : (w - at[j - 1]) / (at[j] - at[j - 1]);
    s.push([f[j - 1][0] + (f[j][0] - f[j - 1][0]) * k, f[j - 1][1] + (f[j][1] - f[j - 1][1]) * k]);
  }
  return { line: f, s, len };
};
SV.at = (s, t) => { const p = Math.max(0, Math.min(1, t)) * (s.length - 1), i = Math.min(s.length - 2, p | 0), k = p - i; return [s[i][0] + (s[i + 1][0] - s[i][0]) * k, s[i][1] + (s[i + 1][1] - s[i][1]) * k]; };
