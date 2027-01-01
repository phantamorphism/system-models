// How one document refers to another.
//   use Finance            brings in a library's shapes, looks, types and contracts
//   from: Provider platform    lets a whole system stand inside a part of this one
//   with library Finance       carries a copy of it, for where only this one document is at hand
// `docs.get(name)` finds a document by the name on its first line: { kind, text }.
import { SV } from './sv.js';
SV.docName = text => { const r = text.match(/^(system|library)[ \t]+(.+?)[ \t]*(#.*)?$/m); return r ? { kind: r[1], name: r[2] } : { kind: 'system', name: 'Untitled' }; };
// A document can carry others with it: "with library Shared types" or "with system Shop design" at the left edge, and the
// whole of that document inside. It is a copy, so whoever has this text has all it needs. Returns what the text says for
// itself and the documents it carries, each with its lines where they stand here, so that a line number means one thing.
SV.WITH = /^with[ \t]+(system|library)[ \t]+(.+?)[ \t]*(#.*)?$/;
SV.unpack = text => {
  const lines = text.split('\n'), carried = []; if (!lines.some(l => SV.WITH.test(l))) return { own: text, carried };
  let open = null, step = null;
  const own = lines.map((l, i) => {
    const r = l.match(SV.WITH); if (r) { open = { kind: r[1], name: r[2], line: i + 1, lines: [...Array(i).fill(''), `${r[1]} ${r[2]}`] }; carried.push(open); step = null; return ''; }
    if (!open) return l;
    const bare = !/\S/.test(l) || /^\s*#(?![0-9a-f]{6}(\s|$))/i.test(l); if (!bare && /^\S/.test(l)) { open = null; return l; }
    if (!bare && step === null) step = l.match(/^\s*/)[0];
    open.lines.push(step && l.startsWith(step) ? l.slice(step.length) : bare || step === null ? l.trimStart() : l.replace(/^\s/, '')); return '';
  });
  return { own: own.join('\n'), carried: carried.map(({ lines, ...x }) => ({ ...x, text: lines.join('\n') })) };
};
SV.COMMENT = /(^|\s)#(?![0-9a-f]{6}(\s|$)).*$/i;
// A line without its comment. In a line of words, such as a note, "#12" and "#design" are words too, and only "# " starts a
// comment. `typed`: the line stands in a type or a contract, where what looks like a note is a field.
SV.bare = (raw, typed) => raw.replace(/^\s*(about|planned)\s+[^\s:]/.test(raw) || !typed && /^\s*(note|about|called|file|planned|until|steps|state|limit)\s*:|^\s*\w+\s*:\s*((kept\s+)?in part|kept|missing)\s*,/.test(raw) ? /(^|\s)#(\s.*)?$/ : SV.COMMENT, '');
SV.sameText = (a, b) => { const flat = s => s.split('\n').map(l => SV.bare(l).trimEnd()).filter(Boolean).join('\n'); return flat(a) === flat(b); };
// Puts the carried documents on the shelf, in front of any other of their name, and says what is wrong inside them.
SV.carry = (m, carried, ctx, err) => {
  const docs = new Map(ctx.docs || []);
  for (const d of carried) {
    if (d.name === m.name) { err(d.line, `${d.name} is this document itself, so it can't travel with it`); continue; }
    if (m.carried.has(d.name)) { err(d.line, `${d.name} is in here twice`); continue; }
    const real = docs.get(d.name); if (real && !SV.sameText(real.text, d.text)) m.notices.push({ msg: `The copy of ${d.name} in here isn't the same as ${d.name} itself`, at: null, tie: null });
    m.carried.set(d.name, d); m.packed.add(d.name); docs.set(d.name, { kind: d.kind, text: d.text });
  }
  const inner = { docs, trail: [...ctx.trail, m.name] };
  for (const d of m.carried.values()) for (const e of SV.parse(d.text, inner).errors) err(e.line, e.msg);
  return { ...ctx, docs };
};
SV.label = (m, name) => { const n = m.nodes.get(name); return n && n.label || name; };
SV.sameType = (a, b) => a.sort === b.sort && a.fields.map(f => f.name + f.type).join() === b.fields.map(f => f.name + f.type).join();

// Reads the document a line names, or says why it can't. ctx.trail is the way we came, so a circle is caught.
SV.fetchDoc = (m, name, want, ctx) => {
  if (name === m.name || ctx.trail.includes(name)) return { error: `${name} already leads back here, so this goes round in a circle` };
  const d = ctx.docs && ctx.docs.get(name);
  if (!d) return { error: `no ${want} called ${name}` };
  if (d.kind !== want) return { error: want === 'library' ? `${name} is a system. To stand it in here, write "from: ${name}" under a part` : `${name} is a library. To import it, write "use ${name}"` };
  const sub = SV.parse(d.text, { docs: ctx.docs, trail: [...ctx.trail, m.name] });
  m.deps.set(name, d.kind);
  sub.deps.forEach((k, n) => m.deps.set(n, k)); sub.packed.forEach(n => m.packed.add(n));
  const own = m.carried.has(name) ? 0 : sub.errors.length; // a document that travels here has its own lines to point at
  return { sub, warn: own ? `${name} has ${own === 1 ? 'a line' : own + ' lines'} to fix` : null };
};

// Copies what a document defines. The same thing arriving twice from one origin is fine; two different things under one name are not.
SV.bringIn = (m, sub, say) => {
  for (const [what, word] of [['types', 'type'], ['shapes', 'shape'], ['looks', 'look'], ['contracts', 'contract'], ['icons', 'icon']]) for (const [name, x] of sub[what]) {
    const origin = x.origin || sub.name, mine = m[what].get(name);
    if (!mine) { m[what].set(name, { ...x, ...(x.placed && { placed: false }), origin, drawn: x.look && sub.looks ? sub.looks.get(x.look) || x.drawn : x.drawn }); continue; }
    if ((mine.origin || m.name) === origin) continue;
    if (what === 'types' && SV.sameType(mine, x)) continue;
    if (what === 'types' || say === 'all') m.clashes.push({ word, name, a: mine.origin || m.name, b: origin });
  }
};

// Stands a system inside a part. Its "outside" parts are only stand-ins for whoever it talks to, so they fall away,
// and what they used to send now has to come from here.
SV.mount = (m, at, sub, line) => {
  const id = n => at + '/' + n, host = m.nodes.get(at), away = new Set();
  for (const n of sub.nodes.values()) if (SV.up(sub, n.name).some(x => sub.nodes.get(x).outside)) away.add(n.name);
  for (const n of sub.nodes.values()) {
    if (away.has(n.name)) continue;
    m.nodes.set(id(n.name), { ...n, name: id(n.name), label: n.label || n.name, parent: n.parent ? id(n.parent) : at, children: n.children.map(id), shape: n.shape || sub.shapes.get(n.kind) || null, act: n.act, like: n.like && !away.has(n.like) ? id(n.like) : undefined, nat: n.nat && { ...n.nat, dead: n.nat.dead && id(n.nat.dead) }, doc: n.doc || sub.name, line });
    if (!n.parent) host.children.push(id(n.name));
  }
  for (const [k, v] of sub.twins) m.twins.set(id(k), v);
  for (const t of sub.ties) if (!away.has(t.from) && !away.has(t.to)) m.ties.push({ ...t, key: [t.kind, id(t.from), id(t.to)].join('|'), from: id(t.from), to: id(t.to) });
  for (const x of sub.notices) m.notices.push({ ...x, at: x.at && id(x.at), tie: null });
  for (const l of sub.links) if (l.dead && !away.has(l.from) && !away.has(l.to)) m.links.push({ ...l, key: [id(l.from), l.kind, id(l.to), l.type].join('|'), from: id(l.from), to: id(l.to), flows: [] });
  const ports = { takes: new Set(), gives: new Set() };
  for (const l of sub.links) {
    if (away.has(l.from) && !away.has(l.to)) ports.takes.add(id(l.to) + '|' + l.type);
    if (!away.has(l.from) && away.has(l.to)) ports.gives.add(id(l.from) + '|' + l.type);
  }
  host.ports = ports;
  sub.flows.forEach(f => {
    // Cut the flow where it crosses the edge: each arrival from outside starts its own piece.
    const piece = [], pieces = new Map(); // step index -> piece key
    f.steps.forEach((s, i) => {
      const fromAway = s.init.some(x => away.has(x)) && !away.has(s.land), toAway = away.has(s.land), out = s.kind === 'read' && s.links.some(l => away.has(l.from));
      piece[i] = fromAway && !out ? 'in' + i : toAway ? null : s.pred === null ? 'base' : piece[s.pred];
      if (fromAway && !out) pieces.set(piece[i], { when: { node: id(s.land), type: s.type, nth: 1 }, idx: [] });
      else if (piece[i] && !out) { if (!pieces.has(piece[i])) pieces.set(piece[i], { idx: [] }); pieces.get(piece[i]).idx.push(i); }
    });
    let k = 0;
    for (const [key, p] of pieces) {
      if (!p.idx.length) continue;
      const g = { name: id(f.name) + (k ? ' ' + (k + 1) : ''), label: f.label || f.name, doc: f.doc || sub.name, steps: [], ...(f.planned && { planned: f.planned }), ...(f.until && { until: f.until }) }; k++;
      if (key === 'base') { if (f.every) g.every = f.every; else { if (away.has(f.when.node)) continue; g.when = { ...f.when, node: id(f.when.node) }; } } else g.when = p.when;
      for (const i of p.idx) {
        const s = f.steps[i], links = s.links.map(l => {
          const key2 = [id(l.from), l.kind, id(l.to), l.type].join('|'); let o = m.links.find(x => x.key === key2);
          if (!o) m.links.push(o = { key: key2, from: id(l.from), to: id(l.to), kind: l.kind, type: l.type, flows: [] });
          if (!o.flows.includes(g.name)) o.flows.push(g.name);
          return o;
        });
        let q = s.pred; while (q !== null && !p.idx.includes(q)) q = f.steps[q].pred; const j = q === null ? -1 : p.idx.indexOf(q);
        g.steps.push({ ...s, links, init: s.init.map(id), land: id(s.land), pred: j < 0 ? null : j });
      }
      m.flows.push(g);
    }
  });
};
// A line that crosses into a mounted system has to match what that system says it takes and gives.
SV.checkPorts = (m, l) => {
  const over = (end, other, way) => {
    const host = SV.up(m, end).slice(1).find(x => m.nodes.get(x).ports && !SV.up(m, other).includes(x));
    if (!host) return null; const h = m.nodes.get(host);
    return h.ports[way].has(end + '|' + l.type) ? null : `${h.from} doesn't say that ${SV.label(m, end)} ${way} ${l.type}`;
  };
  return over(l.to, l.from, 'takes') || over(l.from, l.to, 'gives');
};
// Brought-in entities keep their library's colour, unless two would match. Local ones take what is left.
SV.paint = m => {
  const taken = new Set(), free = () => { for (let h = 0; h < SV.HUES; h++) if (!taken.has(h)) return h; return null; }; let spare = 0;
  const give = (t, want) => { let h = want !== undefined && want >= 0 && !taken.has(want) ? want : free(); if (h === null) h = spare++ % SV.HUES; taken.add(h); t.hue = h; };
  const all = [...m.types.values()].filter(t => t.sort === 'entity');
  all.filter(t => t.origin).forEach(t => give(t, t.hue)); all.filter(t => !t.origin).forEach(t => give(t));
};
