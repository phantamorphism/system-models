// The level inside something that runs: modules, interfaces, classes and functions.
// Messages say what moves. Here "uses" says what depends on what, and "is" says who keeps an interface.
import { SV } from './sv.js';
SV.CODE = ['module', 'interface', 'class', 'function'];
SV.isCode = n => SV.CODE.includes(n.kind);

// What a kind behaves as: a product shape can be "like: queue", and that can be like something else again.
SV.actsAs = (m, kind, hop = 0) => { const s = m.shapes.get(kind); return s && s.like && hop < 5 ? SV.actsAs(m, s.like, hop + 1) : SV.kindOf(kind); };
SV.bodyOf = (m, shape, hop = 0) => { if (!shape || shape.parts.length) return shape; const next = shape.like && m.shapes.get(shape.like); return next && next !== shape && hop < 5 ? SV.bodyOf(m, next, hop + 1) : null; };

// Finds a part by name. Two bits of code may share one, and then the module's name goes in front.
SV.find = (m, name) => {
  if (m.nodes.has(name) && !m.twins.has(name)) return { id: name };
  if (m.twins.has(name)) return { error: `there is more than one ${name}. Write ${m.twins.get(name).map(p => p + '/' + name).join(' or ')}` };
  const cut = name.lastIndexOf('/'), a = name.slice(0, cut), b = name.slice(cut + 1);
  if (cut > 0) for (const n of m.nodes.values()) if (SV.label(m, n.name) === b && n.parent && (SV.label(m, n.parent) === a || n.parent === a)) return { id: n.name };
  return { error: `no part called ${name}` };
};
const near = (m, name, test) => SV.up(m, name).find(x => test(m.nodes.get(x)));
SV.hostOf = (m, name) => near(m, name, n => !SV.isCode(n)) || null;
SV.moduleOf = (m, name) => near(m, name, n => n.kind === 'module') || null;

SV.within = (m, l) => SV.isCode(m.nodes.get(l.from)) && SV.isCode(m.nodes.get(l.to)) && SV.hostOf(m, l.from) === SV.hostOf(m, l.to);

SV.tie = (m, err) => {
  const add = (kind, from, to, line) => { const key = [kind, from, to].join('|'); if (!m.ties.some(t => t.key === key)) m.ties.push({ key, kind, from, to, line }); };
  for (const n of m.nodes.values()) {
    if (n.doc) continue; // a system standing inside has done this for itself
    if (SV.isCode(n) && !SV.hostOf(m, n.name)) err(n.line, `${n.kind} ${n.name} needs something to run in, like a process or a worker`);
    for (const u of n.uses || []) {
      const f = SV.find(m, u.name); if (f.error) { err(u.line, f.error); continue; }
      if (f.id === n.name) { err(u.line, `${u.name} can't use itself`); continue; }
      if (!SV.isCode(n) || !SV.isCode(m.nodes.get(f.id))) { err(u.line, '"uses" joins code to code. Between things that run, write a message in a flow'); continue; }
      if (SV.hostOf(m, n.name) !== SV.hostOf(m, f.id)) { err(u.line, `${u.name} runs somewhere else, so reach it with a message in a flow`); continue; }
      add('uses', n.name, f.id, u.line);
    }
    if (n.is && SV.isCode(n)) for (const i of m.nodes.values()) if (i.kind === 'interface' && [n.is, ...(n.also || [])].includes(SV.label(m, i.name)) && SV.hostOf(m, i.name) === SV.hostOf(m, n.name)) add('keeps', n.name, i.name, n.line);
    if (n.exposes) for (const e of n.exposes) if (!n.children.some(c => SV.label(m, c) === e)) err(n.line, `${n.name} exposes ${e}, but has no such part`);
    for (const way of ['takes', 'gives']) for (const t of n[way] || []) if (!m.types.has(t.replace(/[\[\]?]/g, ''))) err(n.line, `no type called ${t}`);
  }
  SV.notice(m);
};

// Things worth a look: not mistakes in the text, but what the text says about the code.
SV.notice = m => {
  const L = n => SV.label(m, n), say = (msg, at, tie) => { if (!m.notices.some(x => x.msg === msg)) m.notices.push({ msg, at, tie }); };
  const out = new Map();
  for (const t of m.ties) {
    if (t.kind !== 'uses') continue;
    const a = SV.moduleOf(m, t.from), b = SV.moduleOf(m, t.to), host = SV.hostOf(m, t.from), to = m.nodes.get(t.to);
    if (!a || !b || a === b) continue;
    if (!out.has(a)) out.set(a, new Set()); out.get(a).add(b);
    // Every module this line goes into has a say, not only the nearest.
    const way = SV.up(m, t.to), past = way.slice(1).find((q, i) => { const o = m.nodes.get(q); return o.kind === 'module' && !SV.up(m, t.from).includes(q) && o.exposes && !o.exposes.includes(L(t.to)) && !o.exposes.includes(L(way[i])); }), mod = past && m.nodes.get(past);
    if (mod) say(`${L(a)} reaches past what ${L(past)} exposes, into ${L(t.to)}`, host, t);
    else if (to.kind === 'class' && to.is && m.ties.some(k => k.kind === 'keeps' && k.from === t.to)) say(`${L(t.from)} uses ${L(t.to)} directly, past ${to.is}`, host, t);
  }
  const reach = (a, b, seen = new Set()) => { for (const c of out.get(a) || []) { if (c === b) return true; if (!seen.has(c)) { seen.add(c); if (reach(c, b, seen)) return true; } } return false; };
  const done = new Set();
  for (const a of out.keys()) {
    if (done.has(a) || !reach(a, a)) continue;
    const ring = [...out.keys()].filter(b => b === a || (reach(a, b) && reach(b, a))); ring.forEach(r => done.add(r));
    const names = ring.map(L).sort(); say(`${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} depend on each other`, SV.hostOf(m, a), null);
  }
};

SV.times = n => { const [x, y] = SV.P(34, -6, 0); return `<g transform="translate(${x.toFixed(1)} ${(y - 6).toFixed(1)})"><rect x="-15" y="-10" width="30" height="19" rx="9.500" class="plate"/><text y="4.500" font-size="13" text-anchor="middle" class="plated">×${n}</text></g>`; };
// One for each of something, at the same place.
SV.each = type => {
  const words = `1 per ${type}`, size = Math.min(12, 110 / SV.wide(words, 1)), w = SV.wide(words, size) + 16, [x, y] = SV.P(34, -6, 0);
  return `<g transform="translate(${x.toFixed(1)} ${(y - 6).toFixed(1)})"><rect x="-15" y="-10" width="${w.toFixed(1)}" height="19" rx="9.500" class="plate"/><text x="${(w / 2 - 15).toFixed(1)}" y="4.500" font-size="${size.toFixed(1)}" text-anchor="middle" class="plated">${SV.esc(words)}</text></g>`;
};
// The little nameplate that tells one product from another that does the same job.
SV.plate = tag => {
  const size = Math.min(12, 76 / SV.wide(tag, 1)), w = SV.wide(tag, size) + 10, [x, y] = SV.P(-w / 2, 38, 17);
  return `<g transform="matrix(.866 .5 0 1 ${x.toFixed(1)} ${y.toFixed(1)})"><rect width="${w.toFixed(1)}" height="17" rx="2" class="plate"/><text x="${(w / 2).toFixed(1)}" y="${(8.5 + size * .36).toFixed(1)}" font-size="${size.toFixed(1)}" text-anchor="middle" class="plated">${SV.esc(tag)}</text></g>`;
};
