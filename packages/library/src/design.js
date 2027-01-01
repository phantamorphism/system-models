// How one system carries out another: "does Shop design" at the top names the design, a document of its own, and
// "does: Orders due, Given up" under a part says which of the design's parts it does. From that it works out, for each part
// of the design, what it asked for, what does it here, and what of it got lost on the way.
import { SV } from './sv.js';
const list = s => s.split(',').map(x => x.trim()).filter(Boolean), uniq = a => [...new Set(a)];
SV.doesLine = (node, words, line) => { (node.does ??= []).push(...list(words).map(name => ({ name, line }))); };

// What crosses the edge of a few parts taken together: types in and out, each with whoever is on the other side.
const crossing = (m, names) => {
  const mine = new Set(names.flatMap(n => SV.leaves(m, n))), ins = new Map(), outs = new Map(), add = (map, t, who) => { if (!map.has(t)) map.set(t, new Set()); map.get(t).add(who); };
  for (const l of m.links) { if (l.dead) continue; if (mine.has(l.to) && !mine.has(l.from)) add(ins, l.type, l.from); if (mine.has(l.from) && !mine.has(l.to)) add(outs, l.type, l.to); }
  return { ins, outs };
};
const STAND_IN = ['external', 'person', 'clock']; // not something to carry out

SV.carryOut = (m, ctx, err) => {
  const parts = [...m.nodes.values()].filter(n => n.does && !n.doc);
  if (!m.does) { for (const n of parts) err(n.does[0].line, 'say at the top which design this carries out, such as "does Shop design"'); return; }
  const g = SV.fetchDoc(m, m.does.name, 'system', ctx); if (g.error) { err(m.does.line, g.error); return; } if (g.warn) err(m.does.line, g.warn);
  const d = g.sub, by = new Map(), name = m.does.name, put = (p, n) => { if (!by.has(p)) by.set(p, []); if (!by.get(p).includes(n)) by.get(p).push(n); };
  for (const n of parts) for (const q of n.does) { const f = SV.find(d, q.name); if (f.error) err(q.line, `${name} has no part called ${q.name}`); else put(f.id, n.name); }
  // A part of the same name is taken to be the same one, unless a line says otherwise.
  const same = new Map(); for (const n of m.nodes.values()) if (!n.doc) { const k = SV.label(m, n.name); same.set(k, same.has(k) ? null : n.name); }
  const alike = new Set(); for (const p of d.nodes.keys()) { const n = same.get(SV.label(d, p)); if (!by.has(p) && n) { put(p, n); alike.add(p); } }

  const out = new Map(), done = p => by.get(p) || [], later = n => SV.planned(m, n), L = n => SV.label(m, n), D = n => SV.label(d, n);
  const stands = p => SV.up(d, p).some(x => { const n = d.nodes.get(x); return n.outside || STAND_IN.includes(n.act); });
  const covered = p => { const n = d.nodes.get(p); return done(p).length > 0 || n.children.length > 0 && n.children.every(covered); };
  const reached = p => done(p).length > 0 || d.nodes.get(p).children.some(reached);
  for (const [p, n] of d.nodes) {
    const who = done(p), around = SV.up(d, p).slice(1).find(x => done(x).length), x = { name: p, by: who, alike: alike.has(p), around: who.length || !around ? null : around, lost: [], other: [] };
    x.how = stands(p) ? 'outside' : who.length ? who.every(later) ? 'later' : 'done' : covered(p) ? 'inside' : n.children.length && reached(p) ? 'partly' : around ? 'around' : SV.planned(d, p) ? 'notyet' : 'missing'; out.set(p, x);
    const { ins, outs } = crossing(d, [p]); x.gets = [...ins.keys()]; x.sends = [...outs.keys()]; if (!who.length || x.how === 'outside') continue;
    // What it is like. Whatever stands inside those who do it counts too, and inside what they work like.
    const as = who.flatMap(w => m.nodes.get(w).like || []), all = uniq([...who, ...as].flatMap(w => [w, ...[...m.nodes.keys()].filter(k => SV.up(m, k).includes(w))])).map(k => m.nodes.get(k)), want = n.nat || {}, have = k => uniq((k === 'each' ? who.flatMap(w => SV.up(m, w)).map(w => m.nodes.get(w)).concat(all) : all).map(a => (a.nat || {})[k]).filter(v => v !== undefined && v !== null));
    const say = { delivers: v => `delivers ${v}`, keeps: v => `keeps what nobody has taken for ${v}`, retries: v => `tries again ${v === 1 ? 'once' : `${v} times`}`, works: v => `works on ${v} at a time`, each: v => `is there once for each ${v}` };
    for (const k in say) { const v = want[k], h = have(k); if (v === undefined || v === null || k === 'retries' && !v || h.includes(v)) continue; if (h.length) x.other.push(`${say[k](v)}. Here it ${say[k](h[0])}`); else x.lost.push(say[k](v)); }
    if (n.is && d.contracts.has(n.is)) { const keep = all.filter(a => [a.is, ...(a.also || [])].includes(n.is)); for (const { name: r } of keep.length ? d.contracts.get(n.is).rules : []) { // what a platform has no way to do
      const q = keep.map(a => a.promise && a.promise.get(r)); if (n.promise && n.promise.has(r) || q.some(k => !k)) continue; const part = q.find(k => k.how === 'in part'); if (part) x.other.push(`keeps ${r} of ${n.is}. Here it keeps it in part${part.why ? `: ${part.why}` : ''}`); else x.lost.push(`${r}, of ${n.is}`);
    } }
    if (want.dead && !have('dead').length) x.lost.push(`what is given up on goes to ${D(want.dead)}`);
    if (want.repeat && !have('repeat').length) x.lost.push('getting the same thing twice does no harm');
    // What it gets and sends. What passes between two parts that one thing does here is its own business now.
    const here = crossing(m, who), ends = (map, mineSide, verb) => { for (const [t, far] of map) { if (mineSide.has(t)) continue;
      const open = [...far].filter(f => { const o = SV.up(d, f).find(y => done(y).length); return o && !done(o).some(w => who.some(v => SV.up(m, v).includes(w) || SV.up(m, w).includes(v))) || stands(f) && done(f).length; });
      if (open.length) x.lost.push(`${verb} ${t}, ${verb === 'gets' ? 'from' : 'to'} ${uniq(open.map(D)).join(', ')}`); } };
    ends(ins, here.ins, 'gets'); ends(outs, here.outs, 'sends');
  }
  // What a part inside it lost already isn't lost a second time by what holds that part.
  for (const [p, x] of out) { const within = [...out.values()].filter(y => y !== x && y.by.length && SV.up(d, y.name).includes(p)); if (within.length) x.lost = x.lost.filter(s => !/^(gets|sends) /.test(s) || !within.some(y => y.lost.some(z => z.split(',')[0] === s.split(',')[0]))); }
  m.design = { name, model: d, parts: out };
  const say = (msg, at) => m.notices.push({ msg, at, tie: null, design: true });
  for (const [p, x] of out) {
    if (x.how === 'missing' && !wholly(m, p)) say(`Nothing here does ${D(p)}, which ${name} asks for`, null);
    if (x.how === 'done' && x.lost.length) say(`${D(p)}, done by ${x.by.map(L).join(', ')}, loses something: ${x.lost.join('; ')}`, x.by[0]);
  }
};
// Whether what holds a part is missing as a whole, so that saying it once is enough.
const wholly = (m, p) => { const up = m.design.model.nodes.get(p).parent; return !!up && m.design.parts.get(up).how === 'missing'; };
// The parts of the design worth a line of their own, in its order: not what stands outside it, nor what is only there to hold others.
SV.designList = m => m.design ? [...m.design.parts.values()].filter(x => x.how !== 'outside' && x.how !== 'partly' && !(x.how === 'missing' && wholly(m, x.name)) && !(x.how === 'inside' || x.how === 'around' && m.design.model.nodes.get(x.name).children.length)) : [];

// A small model with one part of the design beside whatever does it here, each in what holds it. Drawn like any other.
SV.designScene = (m, part) => {
  const d = m.design.model, x = m.design.parts.get(part), nodes = new Map(), roots = [], ties = [], own = d.nodes.get(part), DESIGN = ' design', id = ` ${part}`;
  nodes.set(DESIGN, { ...d.nodes.get(part), name: DESIGN, label: m.design.name, kind: 'cloud', act: 'cloud', shape: null, nat: {}, parent: null, children: [id], planned: undefined, outside: false }); roots.push(DESIGN);
  nodes.set(id, { ...own, name: id, label: SV.label(d, part), shape: own.shape || d.shapes.get(own.kind) || null, parent: DESIGN, children: [], outside: false });
  for (const w of x.by) {
    const n = m.nodes.get(w), up = n.parent && m.nodes.get(n.parent); nodes.set(w, { ...n, children: [], parent: up ? up.name : null, planned: SV.planned(m, w) ? true : undefined });
    if (!up) roots.push(w); else if (nodes.has(up.name) && roots.includes(up.name)) nodes.get(up.name).children.push(w); else if (!nodes.has(up.name)) { nodes.set(up.name, { ...up, parent: null, children: [w], planned: undefined }); roots.push(up.name); }
    ties.push({ key: `does|${w}|${part}`, kind: 'does', from: id, to: w });
  }
  return SV.scene({ ...m, nodes, roots, ties, links: [], flows: [], twins: new Map(), changes: [] }, { at: null, flow: null }, true);
};
