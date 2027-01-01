// One level of one system, laid out on the ground. Nothing in the description says where anything goes.
import { SV } from './sv.js';
SV.G = 14;
{
const G = SV.G, snap = v => Math.round(v / G) * G;
// Layered layout: things that send stand before things that receive.
function flowOut(units, pairs, gap, along, fold = false) {
  const by = new Map(units.map(u => [u.id, u])), out = new Map(units.map(u => [u.id, new Set()])), into = new Map(units.map(u => [u.id, new Set()]));
  const reaches = (a, b, seen = new Set()) => a === b || (!seen.has(a) && (seen.add(a), [...out.get(a)].some(c => reaches(c, b, seen))));
  for (const [a, b] of pairs) if (by.has(a) && by.has(b) && a !== b && !reaches(b, a)) { out.get(a).add(b); into.get(b).add(a); }
  const rank = new Map(units.map(u => [u.id, 0]));
  for (let k = 0; k < units.length; k++) for (const u of units) for (const t of out.get(u.id)) rank.set(t, Math.max(rank.get(t), rank.get(u.id) + 1));
  // pull sources up against what they feed
  for (const u of units) if (!into.get(u.id).size && out.get(u.id).size) rank.set(u.id, Math.min(...[...out.get(u.id)].map(t => rank.get(t))) - 1);
  // things nothing links to line up together
  const lone = units.filter(u => !out.get(u.id).size && !into.get(u.id).size);
  const side = Math.ceil(Math.sqrt(lone.length));
  lone.forEach((u, i) => rank.set(u.id, units.length > lone.length ? rank.get(u.id) : i % side));
  let ranks = []; units.forEach(u => (ranks[rank.get(u.id)] = ranks[rank.get(u.id)] || []).push(u)); ranks = ranks.filter(Boolean);
  const X = along ? 'w' : 'h', Y = along ? 'h' : 'w', at = new Map();
  const place = (rs, x0, y0, back) => {
    let x = x0, bottom = y0; const seq = back ? [...rs].reverse() : rs, len = rs.reduce((s, r) => s + Math.max(...r.map(u => u[X])) + gap, -gap);
    const xs = new Map(); seq.forEach(r => { const t = Math.max(...r.map(u => u[X])); xs.set(r, [x, t]); x += t + gap; });
    const tall = Math.max(...rs.map(r => r.reduce((s, u) => s + u[Y] + gap * .7, -gap * .7)));
    rs.forEach(r => {
      const want = u => { const p = [...into.get(u.id), ...out.get(u.id)].filter(q => at.has(q)).map(q => at.get(q).c); return p.length ? p.reduce((a, b) => a + b) / p.length : null; };
      const w = new Map(r.map((u, i) => [u, want(u)])); r = r.map((u, i) => [u, i]).sort((a, b) => (w.get(a[0]) ?? 1e9) - (w.get(b[0]) ?? 1e9) || a[1] - b[1]).map(a => a[0]);
      const total = r.reduce((s, u) => s + u[Y] + snap(gap * .7), -snap(gap * .7));
      let y = y0 + snap((tall - total) / 2); const ys = [];
      const known = r.filter(u => w.get(u) !== null);
      r.forEach(u => { ys.push(y); y += u[Y] + snap(gap * .7); });
      if (known.length) { const d = snap(known.reduce((s, u) => s + w.get(u) - (ys[r.indexOf(u)] + u[Y] / 2), 0) / known.length); r.forEach((u, i) => { ys[i] += d; }); }
      const [x, t] = xs.get(seq.find(q => q.includes(r[0])));
      r.forEach((u, i) => { const yy = snap(ys[i]); at.set(u.id, { a: x + snap((t - u[X]) / 2), b: yy, c: yy + u[Y] / 2 }); bottom = Math.max(bottom, yy + u[Y]); });
    });
    return [len, bottom];
  };
  const thin = ranks.every(r => r.length <= 2);
  if ((ranks.length > 5 && thin) || (fold && ranks.length > 3)) { // a long chain folds back on itself
    const half = Math.ceil(ranks.length / 2); const [, b] = place(ranks.slice(0, half), 0, 0, false);
    place(ranks.slice(half), 0, 0, true);
    const second = ranks.slice(half).flat(), top = Math.min(...second.map(u => at.get(u.id).b)), dy = snap(b + gap - top);
    second.forEach(u => { at.get(u.id).b += dy; at.get(u.id).c += dy; });
  } else place(ranks, 0, 0, false);
  const all = units.map(u => ({ u, p: at.get(u.id) })), a0 = Math.min(...all.map(o => o.p.a)), b0 = Math.min(...all.map(o => o.p.b)), res = { at: new Map() };
  all.forEach(({ u, p }) => res.at.set(u.id, along ? { x: p.a - a0, y: p.b - b0 } : { x: p.b - b0, y: p.a - a0 }));
  res.w = Math.max(...all.map(({ u }) => res.at.get(u.id).x + u.w)); res.h = Math.max(...all.map(({ u }) => res.at.get(u.id).y + u.h));
  return res;
}

// view = { at: name of the thing we are inside, or null, flow: name, or null }. step = the point of the plan to show, see plan.js
SV.scene = function (m, view, showGone = true, step = null) {
  const node = n => m.nodes.get(n), S = { view, step, items: new Map(), slabs: [], roads: [], repOf: new Map(), model: m };
  const kidsOf = n => (n === null ? m.roots : node(n).children).filter(k => showGone || node(k).status !== 'removed');
  const fl = view.flow && m.flows.find(f => f.name === view.flow);
  let links = m.links.filter(l => showGone || l.status !== 'removed'), ties = m.ties.filter(l => showGone || l.status !== 'removed');
  const groups = [], F = fl ? null : view.at; // group: {name, kids:[...]} or {solo}
  // Down in the code the lines are what depends on what. Messages between bits of code show when you follow a flow.
  if (!fl) { const at = view.at, inCode = at && SV.leaves(m, at).some(x => SV.isCode(node(x))), mine = new Set(at ? SV.leaves(m, at) : []); links = links.filter(l => !SV.within(m, l) && (!inCode || mine.has(l.from) || mine.has(l.to))); }
  if (fl) {
    ties = [];
    links = links.filter(l => l.flows.includes(fl.name) && l.status !== 'removed');
    const part = [...new Set(links.flatMap(l => [l.from, l.to]))];
    for (const p of part) { const root = SV.up(m, p).pop(); if (root === p) groups.push({ solo: p }); else { let g = groups.find(g => g.name === root); if (!g) groups.push(g = { name: root, kids: [] }); g.kids.push(p); } }
  } else { const deep = kidsOf(F).reduce((s, k) => s + kidsOf(k).length, 0); for (const k of kidsOf(F)) { const ks = deep > 26 && kidsOf(F).length > 1 && m.kind !== 'library' ? [] : kidsOf(k); groups.push(ks.length ? { name: k, kids: ks } : { solo: k }); } }
  const unit = n => { const [a, b] = SV.foot(node(n).act); return { id: n, w: a * G, h: b * G }; };
  groups.forEach(g => (g.kids || [g.solo]).forEach(k => S.items.set(k, { name: k, node: node(k), ...unit(k) })));
  const rep = n => { if (S.repOf.has(n)) return S.repOf.get(n); let r = SV.up(m, n).find(x => S.items.has(x)) || null; S.repOf.set(n, r); return r; };

  // Neighbours: whatever this level talks to, shown as the nearest thing that contains it.
  const out = [];
  if (F !== null && !fl) {
    const mine = new Set([F]), chain = new Set(SV.up(m, F)), inside = n => SV.up(m, n).includes(F);
    for (const l of [...links, ...ties]) for (const [a, b, dir] of [[l.from, l.to, 'to'], [l.to, l.from, 'from']]) if (inside(a) && !inside(b)) {
      const path = SV.up(m, b); let i = path.findIndex(x => chain.has(x)); const e = path[(i < 0 ? path.length : i) - 1];
      let o = out.find(o => o.name === e); if (!o) out.push(o = { name: e, dir, near: [] }); o.near.push(a);
    }
  }
  // A dependency on a whole module leads to the first part of it that shows.
  const door = n => { let r = rep(n); for (let x = node(n); !r && x && x.children.length;) { r = rep(x.children[0]); x = node(x.children[0]); } return r; };
  const pairs = [...links.map(l => [rep(l.from), rep(l.to)]), ...ties.map(l => [door(l.from), door(l.to)])].filter(p => p[0] && p[1] && p[0] !== p[1]);
  const owner = new Map(); groups.forEach(g => (g.kids || [g.solo]).forEach(k => owner.set(k, g.name || g.solo)));
  const gpairs = pairs.map(p => p.map(x => owner.get(x)));
  const boxes = groups.filter(g => g.kids), PX = 3 * G, PT = 2 * G, PB = 4 * G, TH = 24;
  boxes.forEach(g => { g.lay = [true, false].map(al => flowOut(g.kids.map(k => S.items.get(k)).map(i => ({ id: i.name, w: i.w, h: i.h })), pairs, (m.kind === 'library' ? 8 : 6) * G, al)); });
  let best = null;
  const n = Math.min(boxes.length, 6);
  for (let c = 0; c < 1 << n; c++) for (const along of [true, false]) for (const fold of [false, true]) {
    const units = groups.map(g => { if (g.solo) return unit(g.solo); const i = boxes.indexOf(g), L = g.lay[c >> i & 1]; return { id: g.name, w: Math.max(L.w + 2 * PX, 12 * G), h: L.h + PT + PB, L }; });
    const mac = flowOut(units, gpairs, 7 * G, along, fold), pos = new Map(), rects = [];
    units.forEach((u, i) => {
      const o = mac.at.get(u.id);
      if (!u.L) return pos.set(u.id, { x: o.x, y: o.y });
      rects.push({ name: u.id, x: o.x, y: o.y, w: u.w, h: u.h }); const pad = snap((u.w - u.L.w) / 2);
      u.L.at.forEach((p, k) => pos.set(k, { x: o.x + pad + p.x, y: o.y + PT + p.y }));
    });
    let len = 0; for (const [a, b] of pairs) { const A = pos.get(a), B = pos.get(b); len += Math.abs(A.x - B.x) + Math.abs(A.y - B.y); }
    const score = mac.w + mac.h + Math.abs(mac.w - mac.h) * .15 + .7 * len / (pairs.length || 1);
    if (!best || score < best.score) best = { score, pos, rects, w: mac.w, h: mac.h };
  }
  best = best || { pos: new Map(), rects: [], w: 200, h: 200 };
  best.pos.forEach((p, k) => Object.assign(S.items.get(k), p));
  const nested = F !== null && !fl;
  best.rects.forEach(r => S.slabs.push({ ...r, z: nested ? TH : 0, t: nested ? 18 : TH, up: nested, node: node(r.name) }));
  if (nested) {
    const R = { name: F, x: -PX, y: -PT, w: Math.max(best.w + 2 * PX, 16 * G), h: best.h + PT + PB, z: 0, t: TH, base: true, node: node(F) };
    S.slabs.unshift(R);
    const sideOf = { from: [], to: [] }; out.forEach(o => sideOf[o.dir].push(o));
    if (!sideOf.from.length && sideOf.to.length > 3) sideOf.from = sideOf.to.splice(3); if (!sideOf.to.length && sideOf.from.length > 3) sideOf.to = sideOf.from.splice(3);
    const flat = R.w > R.h * 1.5; // neighbours stand on the long sides
    for (const [d, list] of Object.entries(sideOf)) {
      list.forEach(o => { Object.assign(o, unit(o.name)); const q = o.near.map(rep).filter(Boolean).map(k => S.items.get(k)); o.want = q.reduce((s, i) => s + (flat ? i.x + i.w / 2 : i.y + i.h / 2), 0) / (q.length || 1); });
      list.sort((a, b) => a.want - b.want); const L = flat ? 'w' : 'h';
      const tot = list.reduce((s, o) => s + o[L] + 3 * G, -3 * G), mean = list.reduce((s, o) => s + o.want, 0) / (list.length || 1); let y = snap(mean - tot / 2);
      list.forEach(o => {
        const far = d === 'from' ? (flat ? R.y - 6 * G - o.h : R.x - 6 * G - o.w) : (flat ? R.y + R.h + 6 * G : R.x + R.w + 6 * G);
        S.items.set(o.name, { name: o.name, node: node(o.name), w: o.w, h: o.h, x: flat ? y : far, y: flat ? far : y, ext: true }); y += o[L] + 3 * G;
      });
    }
    S.repOf.clear();
  }
  S.floor = (x, y) => { let z = 0; for (const r of S.slabs) if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) z = Math.max(z, r.z + r.t); return z; };
  for (const i of S.items.values()) { i.cx = i.x + i.w / 2; i.cy = i.y + i.h / 2; i.z = S.floor(i.cx, i.cy); i.d = i.cx + i.cy; }
  // A road is drawn floor by floor, so a slab hides what runs behind it. It steps down only over the edges we can see.
  S.runs = q => {
    const out = [], z = q.map(p => S.floor(p[0], p[1])); let cur = { z: z[0], pts: [SV.P(q[0][0], q[0][1], z[0])] };
    for (let i = 1; i < q.length; i++) {
      if (z[i] !== z[i - 1]) {
        const e = [(q[i][0] + q[i - 1][0]) / 2, (q[i][1] + q[i - 1][1]) / 2], down = z[i] < z[i - 1], go = q[i][0] - q[i - 1][0] + q[i][1] - q[i - 1][1], front = down ? go > 0 : go < 0;
        const hi = SV.P(e[0], e[1], Math.max(z[i], z[i - 1])), lo = SV.P(e[0], e[1], Math.min(z[i], z[i - 1]));
        if (down) { cur.pts.push(hi); if (front) cur.pts.push(lo); } else cur.pts.push(lo);
        out.push(cur); cur = { z: z[i], pts: down ? [lo] : front ? [lo, hi] : [hi] };
      }
      cur.pts.push(SV.P(q[i][0], q[i][1], z[i]));
    }
    out.push(cur); return out;
  };
  // Roads: every link between two visible things shares one, with a lane for each type and direction.
  const roads = new Map(); S.laneOf = new Map();
  for (const l of [...links, ...ties]) {
    const a = l.type ? rep(l.from) : door(l.from), b = l.type ? rep(l.to) : door(l.to); if (!a || !b || a === b) continue;
    const key = [a, b].sort().join('|'); let r = roads.get(key);
    if (!r) roads.set(key, r = { id: roads.size, a, b, lanes: [] });
    const fwd = a === r.a, hue = l.type ? m.types.get(l.type).hue : 'k', away = SV.awayLine(m, l, step), later = away === 'planned', gone = l.status === 'removed' || away === 'past'; let lane = r.lanes.find(x => x.fwd === fwd && x.hue === hue && x.kind === l.kind && x.planned === later && x.gone === gone && (l.type || x.fresh === (l.status === 'added')) && !!x.dead === !!l.dead);
    if (!lane) r.lanes.push(lane = { road: r, fwd, hue, kind: l.kind, dead: l.dead, planned: later, links: [], types: [], gone, fresh: !l.type && l.status === 'added' });
    lane.links.push(l); if (l.type && !lane.types.includes(l.type)) lane.types.push(l.type); S.laneOf.set(l, lane);
  }
  S.roads = [...roads.values()];
  const paths = SV.route(S, S.roads);
  for (const r of S.roads) {
    const p = paths[r.id]; r.len = p.len; r.s = p.s; r.lanes.sort((x, y) => x.fwd - y.fwd);
    const total = r.lanes.length;
    r.lanes.forEach((l, i) => {
      const off = (i - (total - 1) / 2) * 9; let s = p.s.map((q, k) => { const a = p.s[Math.max(0, k - 1)], b = p.s[Math.min(p.s.length - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] - (b[1] - a[1]) / d * off, q[1] + (b[0] - a[0]) / d * off]; });
      if (!l.fwd) s = s.reverse(); l.s = s; l.xy = s.map(q => SV.P(q[0], q[1], S.floor(q[0], q[1]))); l.runs = S.runs(s);
    });
    r.runs = S.runs(p.s); r.xy = p.s.map(q => SV.P(q[0], q[1], S.floor(q[0], q[1])));
  }
  const ext = [];
  for (const r of S.slabs) for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) ext.push(SV.P(x, y, 0));
  for (const i of S.items.values()) { const [x, y] = SV.P(i.cx, i.cy, i.z); ext.push([x - 60, y - 96], [x + 60, y + 66]); }
  for (const r of S.roads) for (const p of r.xy) ext.push([p[0] - 14, p[1] - 14], [p[0] + 14, p[1] + 18]);
  const xs = ext.map(e => e[0]), ys = ext.map(e => e[1]);
  S.box = ext.length ? [Math.min(...xs) - 16, Math.min(...ys) - 16, Math.max(...xs) - Math.min(...xs) + 32, Math.max(...ys) - Math.min(...ys) + 40] : [0, 0, 300, 200];
  return S;
};

SV.DEFS = `<defs>${[['b', 'c'], ['n', 'n']].map(([p, v]) => `<linearGradient id="${p === 'b' ? 'gb' : 'nb'}"><stop offset="0" style="stop-color:var(--${v}1)"/><stop offset=".45" style="stop-color:var(--${v}2)"/><stop offset="1" style="stop-color:var(--${v}3)"/></linearGradient><radialGradient id="${p === 'b' ? 'gs' : 'ns'}" cx=".35" cy=".3" r=".8"><stop offset="0" style="stop-color:var(--${v}1)"/><stop offset=".55" style="stop-color:var(--${v}2)"/><stop offset="1" style="stop-color:var(--${v}3)"/></radialGradient>`).join('')}</defs>`;
const esc = SV.esc;
const d = a => 'M' + a.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
SV.actorPips = (m, name) => { const ins = new Set(), outs = new Set(); for (const l of m.links) { if (l.status === 'removed') continue; if (l.to === name) ins.add(m.types.get(l.type).hue); if (l.from === name) outs.add(m.types.get(l.type).hue); } return SV.pips([...ins], [...outs]); };
SV.formOf = (m, name, held) => { const n = m.nodes.get(name); if (n.holds) return n.kind === 'sample' ? SV.form('plinth') + (i => i.published ? SV.card(i, 50, [0, 0, 12]) : SV.carve(i, 64, 12, false, [0, 0, 12]))(m.icons.get(n.holds)) : SV.exhibit(m, n.holds); const own = n.shape || m.shapes.get(n.kind), body = SV.bodyOf(m, own), plate = (own && own.tag && !(body && body.parts.some(p => p.k === 'icon')) ? SV.plate(own.tag) : '') + (n.nat && n.nat.copies > 1 ? SV.times(n.nat.copies) : n.nat && n.nat.each ? SV.each(n.nat.each) : ''), pips = n.act === 'actor' ? SV.actorPips(m, name) : ''; const only = body && body.like && body.parts.every(p => p.k === 'icon'), art = b => SV.drawShape({ parts: body.parts.filter(p => (p.at[1] < -9) === b) }); // just an icon: it stands on, or behind, the body its kind already has
  if (only) return art(true) + SV.form(n.act, { pips, held }) + art(false) + plate;
  if (body) return SV.drawShape(body, pips) + (held || '') + plate; return SV.form(own ? n.act : n.kind, { asks: (n.methods || []).length, pips, held }) + plate; };
// How what isn't there at this point of the plan is drawn: not yet, only just, and gone by then, as an outline like anything that was taken away.
const off = (S, n) => ({ planned: ' planned', past: ' removed past' })[SV.away(S.model, n, S.step)] || '';
// Static parts as markup; what moves is added between them by depth.
SV.drawGround = S => {
  let s = '';
  const levels = [...new Set([0, ...S.slabs.map(r => r.z + r.t)])].sort((a, b) => a - b);
  for (const z of levels) {
    for (const r of S.slabs.filter(r => r.z + r.t === z).sort((a, b) => a.x + a.y - b.x - b.y)) {
      const q = 13, st = (r.node.status || '') + off(S, r.name), name = SV.label(S.model, r.name) + (r.node.nat && r.node.nat.each ? `, one for each ${r.node.nat.each}` : ''), fs = Math.min(r.t * .8, (r.w - 24) / (name.length * .58));
      s += SV.iso.poly([[r.x + q, r.y - q, r.z], [r.x + r.w + q, r.y - q, r.z], [r.x + r.w + q, r.y + r.h - q, r.z], [r.x + r.w, r.y + r.h, r.z], [r.x, r.y + r.h, r.z]], 'shadow')
        + `<g class="slab ${st}" data-slab="${esc(r.name)}">` + SV.iso.poly([[r.x, r.y + r.h, r.z], [r.x + r.w, r.y + r.h, r.z], [r.x + r.w, r.y + r.h, z], [r.x, r.y + r.h, z]], 'sl') + SV.iso.poly([[r.x + r.w, r.y + r.h, r.z], [r.x + r.w, r.y, r.z], [r.x + r.w, r.y, z], [r.x + r.w, r.y + r.h, z]], 'sr')
        + SV.iso.poly([[r.x, r.y, z], [r.x + r.w, r.y, z], [r.x + r.w, r.y + r.h, z], [r.x, r.y + r.h, z]], 'st' + (r.up ? ' up' : ''))
        + SV.iso.onL(r.x, r.y + r.h, z, `<text class="floor" x="12" y="${(r.t / 2 + fs * .36).toFixed(1)}" font-size="${fs.toFixed(1)}">${esc(name)}</text>`) + '</g>';
    }
    for (const i of S.items.values()) if (i.z === z && i.node.status !== 'removed' && !SV.away(S.model, i.name, S.step)) { const a = i.w * .31, b = i.h * .36, q = 17, X = i.cx, Y = i.cy; s += SV.iso.poly([[X - a, Y - b, z], [X - a + q, Y - b - q, z], [X + a + q, Y - b - q, z], [X + a + q, Y + b - q, z], [X + a, Y + b, z], [X - a, Y + b, z]], 'shadow'); }
    for (const r of S.roads) {
      if (r.lanes.some(l => !l.gone)) for (const c of r.runs) if (c.z === z) s += `<path class="road${r.lanes.every(l => l.planned) ? ' planned' : ''}" data-road="${r.id}" stroke-width="${r.lanes.length * 8 + 9}" d="${d(c.pts)}"/>`;
      r.lanes.forEach((l, i) => {
        for (const c of l.runs) if (c.z === z) s += `<path class="lane ${l.kind}${l.links.every(x => x.dead) ? ' dead' : ''} p${l.hue}${l.gone ? ' gone' : l.fresh ? ' fresh' : ''}${l.planned ? ' planned' : ''}" data-lane="${r.id}.${i}" d="${d(c.pts)}"/>`;
        if (l.gone || l.runs[l.runs.length - 1].z !== z) return;
        const e = l.xy[l.xy.length - 1], b = l.xy[l.xy.length - 4], a = Math.atan2(e[1] - b[1], e[0] - b[0]) * 180 / Math.PI;
        s += `<path class="tip h${l.hue}${l.planned ? ' planned' : ''}" data-lane="${r.id}.${i}" transform="translate(${e[0].toFixed(1)} ${e[1].toFixed(1)}) rotate(${a.toFixed(0)})" d="M5 0L-8-6.500V6.500Z"/>`;
      });
    }
  }
  return s;
};
// Rough text width, good enough to keep words from meeting.
const wide = SV.wide = (t, sz) => [...t].reduce((s, c) => s + (/[mwMW]/.test(c) ? .89 : /[A-Z]/.test(c) ? .68 : /[iljtfr.,:' ]/.test(c) ? .33 : .58), 0) * sz;
SV.drawItem = (S, i, held) => {
  const [x, y] = SV.P(i.cx, i.cy, i.z);
  return `<g class="item ${i.node.status || ''}${i.ext ? ' ext' : ''}${i.node.outside ? ' out' : ''}${off(S, i.name)}" data-node="${esc(i.name)}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><polygon class="hit" points="0,-100 60,-66 60,14 0,48 -60,14 -60,-66" fill="transparent"/><g class="hop">${SV.formOf(S.model, i.name, held)}</g></g>`;
};
// How much changed inside each thing, so a change deep down shows at every level above it.
SV.countChanges = S => {
  for (const i of S.items.values()) {
    const L = new Set(SV.leaves(S.model, i.name)), deep = i.node.children.length;
    i.changes = !deep || i.node.status ? 0 : S.model.changes.filter(c => c.node ? c.node !== i.name && SV.up(S.model, c.node).includes(i.name) : c.link ? L.has(c.link.from) && L.has(c.link.to) : false).length;
  }
};
// Labels keep their size on screen. Names first, then types where there is room.
SV.drawLabels = (S, cam, focus = {}) => {
  const m = S.model, placed = [], out = [], hit = (a, b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
  const at = [...S.items.values()];
  const X = x => x * cam.k + cam.x, Y = y => y * cam.k + cam.y, sz = Math.max(12.5, Math.min(15.5, 14.5 * Math.sqrt(cam.k / .85)));
  const bodies = [...S.items.values()].map(i => { const [x, y] = SV.P(i.cx, i.cy, i.z); return [X(x) - 30 * cam.k, Y(y) - 92 * cam.k, 60 * cam.k, 100 * cam.k]; });
  for (const i of [...S.items.values()].sort((a, b) => b.d - a.d)) {
    const [x, y] = SV.P(i.cx, i.cy, i.z), foot = Math.max(i.w, i.h) > 6 * G ? 46 : 40, words = SV.label(S.model, i.name).split(' '), max = Math.max(13, 96 * cam.k / (sz * .56));
    const rows = ['']; for (const w of words) { const c = rows[rows.length - 1]; if (c && (c + ' ' + w).length > max && rows.length < 2) rows.push(w); else rows[rows.length - 1] = c ? c + ' ' + w : w; }
    const wd = Math.max(...rows.map(r => wide(r, sz))) + 8, h = rows.length * sz * 1.15, kids = i.node.children.length;
    const cxs = [[X(x), Y(y + foot) + 3], [X(x), Y(y + foot) + 3 + h * .6], [X(x) - wd * .4, Y(y + foot * .7)], [X(x) + wd * .4, Y(y + foot * .7)], [X(x), Y(y + foot * .72)], [X(x) - wd * .62, Y(y + foot * .5)], [X(x) + wd * .62, Y(y + foot * .5)]];
    const lap = ([a, b]) => { const B = [a - wd / 2, b, wd, h]; let s = 0; for (const [q, c] of [...placed.map(p => [p, 3]), ...bodies.filter((_, j) => at[j] !== i).map(p => [p, 1])]) { const w = Math.min(B[0] + wd, q[0] + q[2]) - Math.max(B[0], q[0]), v = Math.min(B[1] + h, q[1] + q[3]) - Math.max(B[1], q[1]); if (w > 0 && v > 0) s += w * v * c; } return s; };
    const spot = cxs.map((c, j) => [c, lap(c) + j * 8]).sort((p, q) => p[1] - q[1])[0][0]; placed.push([spot[0] - wd / 2, spot[1], wd, h]);
    const nCh = i.changes || 0;
    out.push(`<g class="name ${i.node.status || ''}${i.ext ? ' ext' : ''}${off(S, i.name)}${S.slabs.some(r => r.node.status === 'added' && r.node.children.includes(i.name)) ? ' onnew' : ''}" data-node="${esc(i.name)}" transform="translate(${spot[0].toFixed(1)} ${spot[1].toFixed(1)})">${rows.map((r, j) => `<text text-anchor="middle" y="${(sz * .95 + j * sz * 1.15).toFixed(1)}" font-size="${sz.toFixed(1)}">${esc(r)}</text>`).join('')}</g>`);
    if (nCh) { const t = nCh === 1 ? '1 change' : nCh + ' changes', w = t.length * 7.2 + 16, bx = X(x) - w / 2, by = Y(y - 104) - 10; placed.push([bx, by, w, 22]); out.push(`<g class="badge" data-node="${esc(i.name)}" transform="translate(${bx.toFixed(1)} ${by.toFixed(1)})"><rect width="${w}" height="22" rx="11"/><text x="${w / 2}" y="15.500" text-anchor="middle" font-size="13">${t}</text></g>`); }
  }
  const chips = [];
  for (const r of S.roads) for (const l of r.lanes) if (!l.hid) for (const t of l.types) {
    if (chips.some(c => c.t === t && c.r === r)) continue;
    const seen = chips.filter(c => c.t === t).length; let pr = seen * 3 + (l.gone ? 1 : 0);
    if (focus.type === t || focus.road === r.id || (focus.node && (r.a === focus.node || r.b === focus.node))) pr -= 100; else if (l.links.some(x => x.status)) pr -= 20;
    chips.push({ t, r, l, pr });
  }
  chips.sort((a, b) => a.pr - b.pr);
  for (const c of chips) if (!c.l.links.every(x => x.dead)) {
    const w = wide(c.t, 13) + 29, h = 21; let ok = null;
    for (const f of [.5, .4, .6, .3, .7, .22, .78]) { for (const dy of [19, 30, -19]) { const p = c.r.xy[Math.round(f * (c.r.xy.length - 1))], b = [X(p[0]) - w / 2, Y(p[1]) - h / 2 + dy, w, h]; if (!placed.some(q => hit(b, q)) && !bodies.some(q => hit(b, q))) { ok = b; break; } } if (ok) break; }
    if (!ok) { if (c.pr > -50) continue; const p = c.r.xy[c.r.xy.length >> 1]; ok = [X(p[0]) - w / 2, Y(p[1]) - 28, w, h]; if (placed.some(q => hit(ok, q))) continue; }
    placed.push(ok); const ty = m.types.get(c.t);
    out.push(`<g class="chip${c.l.gone ? ' off' : ''}${c.l.planned ? ' planned' : ''}" data-type="${esc(c.t)}" data-r="${c.r.id}" transform="translate(${ok[0].toFixed(1)} ${ok[1].toFixed(1)})"><rect width="${w}" height="${h}" rx="5"/><circle cx="11" cy="10.500" r="4" class="h${ty.hue}"/><text x="19" y="15" font-size="13">${esc(c.t)}</text></g>`);
  }
  return out.join('');
};
}
