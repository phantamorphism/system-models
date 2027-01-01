// Reads a description into one model. Indentation is containment.
// Every level, flow and change is drawn from what this returns.
import { SV } from './sv.js';
SV.HUES = 7;
SV.RESERVED = ['system', 'about', 'entity', 'message', 'event', 'contract', 'shape', 'look', 'flow', 'state', 'is', 'note', 'library', 'use', 'from', 'outside', 'uses', 'exposes', 'takes', 'gives', 'like', 'tag', 'module', 'interface', 'class', 'function', 'icon', 'delivers', 'keeps', 'retries', 'works', 'lag', 'limit', 'calls', 'fails', 'repeat', 'copies', 'file'];
SV.parse = function (text, ctx = {}) {
  ctx = { docs: ctx.docs || null, trail: ctx.trail || [] };
  const m = { name: SV.docName(text).name, kind: SV.docName(text).kind, about: '', steps: [], groups: [], does: null, design: null, deps: new Map(), carried: new Map(), packed: new Set(), clashes: [], ties: [], notices: [], twins: new Map(), types: new Map(), contracts: new Map(), shapes: new Map(), looks: new Map(), icons: new Map(), nodes: new Map(), roots: [], flows: [], links: [], errors: [] };
  const err = (n, msg) => m.errors.push({ line: n, msg });
  const list = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);
  const stack = []; // open blocks: { indent, what, obj }
  const later = [], { own, carried } = SV.unpack(text); if (carried.length) ctx = SV.carry(m, carried, ctx, err); let given = false; const grouped = []; if (m.kind === 'system') m.steps = SV.stepsIn(own);
  own.split('\n').forEach((raw, i) => {
    const n = i + 1, body = raw.replace(SV.COMMENT, ''); let line = body.trim();
    if (!line) return;
    const indent = body.match(/^\s*/)[0].replace(/\t/g, '  ').length;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    let top = stack[stack.length - 1], r;
    if (top && top.what === 'field') { // under a field stands only that it isn't built yet. Anything else there is a field like the rest
      if ((r = SV.bare(raw).trim().match(SV.PLANNED))) { top.obj.planned = r[1] || true; return; }
    }
    if (top && top.what === 'promise' && (r = SV.bare(raw).trim().match(SV.PROMISE))) { (top.obj.kept ??= []).push({ name: r[1], how: r[2].replace('kept in', 'in'), why: r[3] || null, line: n }); return; }
    if (top && ['field', 'promise'].includes(top.what)) top = stack.findLast(x => !['field', 'promise'].includes(x.what));
    line = SV.bare(raw, top && (top.what === 'type' || top.what === 'contract')).trim();
    if (top && top.what === 'type') {
      if ((r = line.match(/^about\s+([^\s:].*)$/))) { top.obj.about = r[1]; return; } // a field has a colon after its name, so one called about is still a field
      if ((r = line.match(/^planned(?:\s+([^\s:].*))?$/))) { top.obj.planned = r[1] || true; return; } // the same goes for planned
      if ((r = line.match(/^([\w?]+)\s*:\s*(.+)$/))) { const f = { name: r[1], type: r[2] }; top.obj.fields.push(f); stack.push({ indent, what: 'field', obj: f }); }
      else err(n, 'a field looks like "name: Type"');
      return;
    }
    if (top && top.what === 'groups') { const e = SV.groupLine(m, line, n, grouped); if (e) err(n, e); return; }
    if (top && top.what === 'contract') { if ((r = line.match(/^(\w+)\s*:\s*(.+)$/))) top.obj.rules.push({ name: r[1], types: list(r[2]), sig: r[2] }); else err(n, 'a contract line looks like "send: Order" or "find: id -> Order"'); return; }
    if (top && (top.what === 'shape' || top.what === 'look' || top.what === 'icon')) { const e = SV[top.what + 'Line'](top.obj, line); if (e) err(n, e); else if (top.what === 'shape' && /^is\s*:/.test(line)) stack.push({ indent, what: 'promise', obj: top.obj }); return; }
    if (top && top.what === 'flow') {
      if ((r = line.match(/^called\s*:\s*(.+)$/))) { top.obj.label = r[1]; return; }
      if ((r = line.match(SV.PLANNED)) && !/ (~>|->|<-) /.test(line)) { top.obj.planned = r[1] || true; return; }
      if ((r = line.match(SV.UNTIL))) { top.obj.until = r[1]; return; }
      if (!(r = line.match(/^(.+?)\s+(~>|->|<-)\s+(.+?)\s*:\s*(.+)$/))) return err(n, 'a flow line looks like "A -> B: Type"');
      const f = top.obj; later.push(() => link(f, r, n)); return;
    }
    if (top && top.what === 'node' && (r = line.match(SV.PLANNED)) && !(r[1] && top.obj.kind === 'interface' && !SV.isStep(m, r[1]))) { top.obj.planned = r[1] || true; return; }
    if (top && top.what === 'node' && (r = line.match(SV.UNTIL)) && !(top.obj.kind === 'interface' && !SV.isStep(m, r[1]))) { top.obj.until = r[1]; return; }
    if (top && top.what === 'node' && (r = line.match(/^file\s*:\s*(.+)$/)) && (top.obj.kind !== 'interface' || SV.isPlace(r[1]))) { if (SV.isPlace(r[1])) top.obj.file = r[1]; else err(n, 'file: takes a path from the top of the repository, such as "src/booking.ts:12", or a whole web address, with the https in front. A folder ends with a slash'); return; }
    if (top && top.what === 'node' && top.obj.kind === 'interface' && !/^(note|is|uses|called)\s*:/.test(line) && (r = line.match(/^(\w+)\s*:\s*(.+)$/))) { top.obj.methods.push({ name: r[1], sig: r[2] }); return; }
    if (top && top.what === 'node' && ((r = line.match(SV.NATURE)) || (r = line.match(SV.PARTLY)))) { const e = SV.natureLine(top.obj, r[1], r[2], true), { each } = top.obj.nature; if (e) err(n, e); else if (r[1] === 'copies' && each) later.push(() => { if (!m.types.has(each)) err(n, `no type called ${each}`); }); return; }
    if (top && top.what === 'node' && (r = line.match(/^like\s*:\s*(.+)$/))) { top.obj.like = r[1]; top.obj.likeLine = n; return; }
    if (top && top.what === 'node' && (r = line.match(/^does\s*:\s*(.+)$/))) { SV.doesLine(top.obj, r[1], n); return; }
    if (top && top.what === 'node' && (r = line.match(/^(uses|exposes|takes|gives)\s*:\s*(.+)$/))) {
      if (r[1] === 'uses') top.obj.uses.push(...list(r[2]).map(name => ({ name, line: n }))); else top.obj[r[1]] = list(r[2]); return;
    }
    if (top && top.what === 'node' && (r = line.match(/^(state|is|note|from|called)\s*:\s*(.+)$/))) {
      if (r[1] === 'called') { top.obj.label = r[2]; return; } // what is shown, where its name has to stay the same
      if (r[1] === 'from') { top.obj.fromLine = n; top.obj.from = r[2]; } else if (r[1] === 'state') top.obj.state = list(r[2]); else if (r[1] === 'is') { [top.obj.is, ...top.obj.also] = list(r[2]); stack.push({ indent, what: 'promise', obj: top.obj }); } else top.obj[r[1]] = r[2]; return;
    }
    if (!top) {
      if (/^(system|library)\s+\S/.test(line)) return;
      if ((r = line.match(/^use\s+(.+)$/))) { for (const name of list(r[1])) { const g = SV.fetchDoc(m, name, 'library', ctx); if (g.error) err(n, g.error); else { if (g.warn) err(n, g.warn); SV.bringIn(m, g.sub, 'all'); for (const c of m.clashes.splice(0)) err(n, `${c.word} ${c.name} comes from both ${c.a} and ${c.b}`); } } return; }
      if ((r = line.match(/^about\s+(.+)$/))) { m.about = r[1]; return; }
      if (SV.GROUPS.test(line)) { stack.push({ indent, what: 'groups' }); return; }
      if ((r = line.match(SV.STEPS))) { const all = list(r[1]), low = all.map(s => s.toLowerCase()), two = all.find((s, i) => low.indexOf(s.toLowerCase()) < i); if (m.kind === 'library') err(n, 'a library has no steps'); else if (given) err(n, 'the steps are given already, and one line holds them all'); else if (two) err(n, `${two} is in the steps twice`); given = true; return; }
      if (m.kind === 'system' && (r = line.match(/^does\s+(.+)$/))) { if (m.does) err(n, `it carries out ${m.does.name} already, and one is all it can`); else m.does = { name: r[1], line: n }; return; }
      if ((r = line.match(/^(entity|message|event)\s+(\w+)(?:\s+as\s+(\w+))?$/))) {
        const had = m.types.get(r[2]); if (had) { stack.push({ indent, what: 'type', obj: { fields: [] } }); return err(n, had.origin ? `${r[2]} already comes from ${had.origin}` : `${r[2]} is described twice`); }
        const t = { name: r[2], sort: r[1], look: r[3] || null, fields: [], line: n };
        m.types.set(t.name, t); stack.push({ indent, what: 'type', obj: t }); return;
      }
      if ((r = line.match(/^(shape|look|icon)\s+(\S+)$/))) {
        const w = r[2], all = m[r[1] + 's'];
        if (!/^[a-z]\w*$/.test(w)) { err(n, `${r[1] === 'icon' ? 'an' : 'a'} ${r[1]} is named with one word in small letters`); }
        else if (SV.RESERVED.includes(w)) err(n, `"${w}" already means something else here`);
        else if (all.has(w)) err(n, all.get(w).origin ? `${r[1]} ${w} already comes from ${all.get(w).origin}` : `${r[1]} ${w} is described twice`);
        const o = r[1] === 'shape' ? { name: w, about: null, parts: [], line: n } : { name: w, marks: [], line: n };
        if (!all.has(w)) all.set(w, o); stack.push({ indent, what: r[1], obj: o }); return;
      }
      if ((r = line.match(/^link\s+(.+?)\s+(~>|->|<-)\s+(.+?)\s*:\s*(.+)$/))) { const q = r; later.push(() => link({ steps: [] }, q, n)); return; } // a line that no flow runs along
      if ((r = line.match(/^contract\s+(\w+)$/))) { const c = { name: r[1], rules: [] }, had = m.contracts.get(c.name); if (had) err(n, had.origin ? `contract ${c.name} already comes from ${had.origin}` : `contract ${c.name} is described twice`); else m.contracts.set(c.name, c); stack.push({ indent, what: 'contract', obj: c }); return; }
      if ((r = line.match(/^flow\s+(.+?)\s+every\s+([\d.]+)\s*s?$/))) { const f = { name: r[1], every: Math.max(.3, +r[2] || 5), steps: [] }; m.flows.push(f); stack.push({ indent, what: 'flow', obj: f }); return; }
      if ((r = line.match(/^flow\s+(.+?)\s+when\s+(.+?)\s+gets\s+(\w+)(?:\s*,\s*1 in (\d+))?(?:\s*,\s*after ([\d.]+)\s*s)?$/))) {
        const f = { name: r[1], when: { node: r[2], type: r[3], nth: +(r[4] || 1) || 1, after: Math.min(20, +r[5] || 0) }, steps: [] };
        m.flows.push(f); stack.push({ indent, what: 'flow', obj: f });
        later.push(() => { if (!m.nodes.has(f.when.node)) err(n, `no part called ${f.when.node}`); if (!m.types.has(f.when.type)) err(n, `no type called ${f.when.type}`); });
        return;
      }
    }
    const outside = !top && /^outside\s+[a-z]\w*\s+\S/.test(line), said = outside ? line.replace(/^outside\s+/, '') : line;
    if ((r = said.match(/^([a-z]\w*)\s+(.+)$/)) && !(top && top.what !== 'node')) {
      let name = r[2].trim(), label;
      if (m.kind === 'library') { stack.push({ indent, what: 'node', obj: { name, children: [] } }); return err(n, 'a library holds types, shapes, looks and contracts, not parts'); }
      if (top && SV.CODE.includes(top.obj.kind) && !SV.CODE.includes(r[1])) { stack.push({ indent, what: 'node', obj: { name, kind: r[1], children: [], uses: [], methods: [] } }); return err(n, `code holds modules, interfaces, classes and functions, not a ${r[1]}`); }
      if (m.nodes.has(name) && top && SV.CODE.includes(r[1]) && SV.isCode(m.nodes.get(name)) && m.nodes.get(name).parent !== top.obj.name) {
        const had = m.nodes.get(name); if (!m.twins.has(name)) m.twins.set(name, [had.parent]); m.twins.get(name).push(top.obj.label || top.obj.name); label = name; name = top.obj.name + '/' + name;
      }
      if (m.nodes.has(name)) return err(n, `${name} is described twice`);
      const node = { name, kind: r[1], parent: top ? top.obj.name : null, children: [], state: [], is: null, also: [], note: null, outside, uses: [], exposes: null, takes: null, gives: null, methods: [], line: n }; if (label) node.label = label;
      m.nodes.set(name, node); (top ? top.obj.children : m.roots).push(name);
      stack.push({ indent, what: 'node', obj: node });
      return;
    }
    err(n, `can't read "${line.length > 32 ? line.slice(0, 32) + '…' : line}"`);
  });
  function leaf(name) { let x = m.nodes.get(name); while (x && x.children.length) x = m.nodes.get(x.children[0]); return x && x.name; }
  function link(f, r, n) {
    const found = [...r[1].split(/\s+or\s+/), r[3]].map(p => SV.find(m, p)), bad = found.find(x => x.error); if (bad) return err(n, bad.error);
    const ids = found.map(x => x.id), right = ids.pop(), left = ids;
    const s = { kind: { '~>': 'stream', '->': 'message', '<-': 'read' }[r[2]], marks: [], links: [], fresh: false };
    for (const w of r[4].split(/\s+/)) if (w[0] === '+') s.marks.push(w.slice(1)); else if (w === 'new') s.fresh = true; else if (s.type && w === 'by') s.by = ''; else if (s.by === '') s.by = w; else s.type = w;
    if (!m.types.has(s.type)) return err(n, `no type called ${s.type || '?'}`);
    const R = leaf(right);
    for (const p of left.map(leaf)) {
      const from = s.kind === 'read' ? R : p, to = s.kind === 'read' ? p : R;
      if (from === to) return err(n, `${p} can't talk to itself`);
      const key = [from, s.kind, to, s.type].join('|');
      let l = m.links.find(x => x.key === key);
      if (!l) { m.links.push(l = { key, from, to, kind: s.kind, type: s.type, flows: [] }); const e = SV.checkPorts(m, l), t = m.nodes.get(to); if (e) err(n, e); else if (s.kind !== 'read' && t.takes && !t.takes.includes(s.type)) err(n, `${SV.label(m, to)} doesn't take ${s.type}`); else { const no = SV.reaches(m, l); if (no) err(n, no); } }
      if (to === (s.kind === 'read' ? p : right)) l.named = true; // the text names this very part, not one around it
      if (f.name && !l.flows.includes(f.name)) l.flows.push(f.name);
      s.links.push(l);
    }
    if (s.by !== undefined) { // which operation of the other end's contract this is
      const end = m.nodes.get(R), host = SV.up(m, R).map(x => m.nodes.get(x)).find(x => x.is && m.contracts.has(x.is)), c = host && m.contracts.get(host.is);
      if (!c) err(n, `${SV.label(m, R)} has no contract, so it has no "${s.by}"`); else if (!c.rules.some(q => q.name === s.by)) err(n, `${c.name} has no "${s.by}". It has ${c.rules.map(q => q.name).join(', ')}`);
      for (const l of s.links) if (!(l.ops = l.ops || []).includes(s.by)) l.ops.push(s.by);
    }
    s.init = left.map(leaf); s.land = s.kind === 'read' ? s.init[0] : R;
    // A step starts once whoever starts it was last reached in this flow.
    s.pred = null;
    for (let j = f.steps.length - 1; j >= 0; j--) if (s.init.includes(f.steps[j].land)) { s.pred = j; break; }
    f.steps.push(s);
  }
  // Systems that stand inside a part go in before any line refers to them.
  for (const x of [...m.nodes.values()]) if (x.from && !x.doc) {
    if (x.children.length) { err(x.fromLine, `${x.name} already has parts of its own, so ${x.from} can't stand in it`); continue; }
    const g = SV.fetchDoc(m, x.from, 'system', ctx); if (g.error) { err(x.fromLine, g.error); continue; }
    if (g.warn) err(x.fromLine, g.warn);
    SV.bringIn(m, g.sub); for (const c of m.clashes.splice(0)) err(x.fromLine, `${c.name} means different things in ${c.a} and ${c.b}. Put it in a library to share it`);
    SV.mount(m, x.name, g.sub, x.line);
  }
  if (m.kind === 'library' && m.flows.length) { err(1, 'a library has no flows'); m.flows = []; later.length = 0; }
  for (const x of m.nodes.values()) if (x.kind === 'interface' && !m.contracts.has(SV.label(m, x.name))) m.contracts.set(SV.label(m, x.name), { name: SV.label(m, x.name), inCode: true, rules: x.methods.map(q => ({ name: q.name, types: q.sig.split(/[\s,()>-]+/).filter(Boolean) })) });
  for (const s of m.shapes.values()) for (const p of s.parts) if (p.k === 'icon' && !p.art) { p.art = m.icons.get(p.icon); if (!p.art) err(p.line || s.line, `no icon called ${p.icon}`); }
  for (const x of m.nodes.values()) if (!x.act) x.act = SV.actsAs(m, x.kind);
  SV.natures(m); SV.alike(m, err);
  for (const x of m.nodes.values()) { for (const i of [x.is, ...(x.also || [])]) if (i && !m.contracts.has(i)) err(x.line, `no contract or interface called ${i}`); if (!x.act) x.act = SV.actsAs(m, x.kind); }
  SV.promises(m, err);
  later.forEach(f => f()); SV.group(m, grouped, err);
  SV.deadLines(m, err);
  SV.tie(m, err);
  for (const x of m.nodes.values()) { const s = !x.doc && m.shapes.get(x.kind); if (s && s.in && !SV.up(m, x.name).slice(1).some(u => s.in.includes(m.nodes.get(u).kind))) err(x.line, `a ${x.kind} lives in a ${s.in.join(' or a ')}`); }
  for (const s of m.shapes.values()) if (!s.parts.length && !s.like) err(s.line, `shape ${s.name} has nothing in it yet`);
  for (const s of m.shapes.values()) if (s.like && !s.origin && !m.shapes.has(s.like) && SV.kindOf(s.like) === 'block' && s.like !== 'block') err(s.line, `nothing called ${s.like} to be like`);
  for (const s of m.looks.values()) if (!s.marks.length) err(s.line, `look ${s.name} has nothing in it yet`);
  for (const s of m.icons.values()) if (!s.marks.length) err(s.line, `icon ${s.name} has nothing in it yet`);
  for (const t of m.types.values()) if (t.look && !t.drawn && !m.looks.has(t.look) && m.icons.has(t.look)) t.drawn = { name: t.look, marks: [SV.iconLook(m.icons.get(t.look))] };
  for (const t of m.types.values()) if (t.look && !t.drawn && !m.looks.has(t.look) && !SV.looks.includes(t.look)) err(t.line, `no look called ${t.look}`);
  m.flows.forEach(f => { if (f.when && m.nodes.has(f.when.node)) f.when.node = leaf(f.when.node); });
  // Colour belongs to the noun. A message takes the colour of the entity it carries.
  SV.paint(m);
  const bare = s => s.replace(/[\[\]?]/g, '');
  const carries = (t, seen = []) => {
    if (t.sort === 'entity') return t.name;
    for (const f of t.fields) { const o = m.types.get(bare(f.type)); if (o && !seen.includes(o.name)) { const c = carries(o, [...seen, t.name]); if (c) return c; } }
    return null;
  };
  for (const t of m.types.values()) { t.entity = carries(t); if (t.sort !== 'entity') t.hue = t.entity ? m.types.get(t.entity).hue : -1; }
  SV.foresee(m); SV.misread(m); SV.checkPlan(m); if (m.kind === 'system') SV.carryOut(m, ctx, err);
  if (m.kind === 'library') { // a library is shown as two shelves
    const shelf = (name, kind, list, group) => { if (!list.length) return; const up = group ? `${name}: ${group}` : name; m.nodes.set(up, { name: up, ...(group && { label: group }), kind: 'shelf', parent: null, children: list.map(x => name + '/' + x.name), state: [], is: null, note: null, line: 1 }); m.roots.push(up); for (const x of list) m.nodes.set(name + '/' + x.name, { name: name + '/' + x.name, label: x.name, kind: kind || x.name, holds: kind ? x.name : null, parent: up, children: [], state: [], is: null, note: null, line: x.line }); };
    shelf('Shapes', null, [...m.shapes.values()].filter(x => (x.parts.length || x.like) && !x.origin)); shelf('Icons', 'sample', m.shapes.size && [...m.shapes.values()].some(x => !x.origin) ? [] : [...m.icons.values()].filter(x => !x.origin)); const groups = SV.typeGroups(m), own = groups.some(g => g.own); if (own) for (const g of groups) shelf('Types', 'exhibit', g.types, g.name); else shelf('Types', 'exhibit', [...m.types.values()]);
    for (const x of m.nodes.values()) x.act = SV.actsAs(m, x.kind);
    SV.natures(m);
  }
  for (const d of m.carried.values()) if (!m.deps.has(d.name)) m.notices.push({ msg: `${d.name} travels with this document, and nothing here uses it`, at: null, tie: null });
  m.errors.sort((a, b) => a.line - b.line);
  return m;
};
SV.up = (m, name) => { const a = []; for (let x = m.nodes.get(name); x; x = m.nodes.get(x.parent)) a.push(x.name); return a; }; // self first
// Not built yet: `planned`, or `planned: second version`, under a part, a flow or a field. Under a type it has no colon, so that
// it isn't a field. What is inside such a part isn't built either.
// A line is planned when one of its ends is, or what it carries, or every flow that it is in.
SV.PLANNED = /^planned(?:\s*:\s*(.+))?$/;
SV.planned = (m, name) => SV.up(m, name).find(x => m.nodes.get(x).planned) || null;
SV.plannedLine = (m, l) => !!(SV.planned(m, l.from) || SV.planned(m, l.to) || l.type && m.types.get(l.type)?.planned) || !!l.flows && l.flows.length > 0 && l.flows.every(f => m.flows.some(q => q.name === f && q.planned));
SV.anyPlanned = m => m.flows.some(f => f.planned) || m.links.some(l => m.types.get(l.type)?.planned) || [...m.nodes.values()].some(n => n.planned);
SV.leaves = (m, name) => { const x = m.nodes.get(name); return x.children.length ? x.children.flatMap(c => SV.leaves(m, c)) : [name]; };

SV.says = n => JSON.stringify([n.exposes, n.takes, n.gives, n.methods || [], n.words || []]);

SV.reword = (was, now) => { const W = new Map(was), N = new Map(now), low = s => s[0].toLowerCase() + s.slice(1); return [...new Set([...N.keys(), ...W.keys()])].filter(k => W.get(k) !== N.get(k)).map(k => N.has(k) ? `${low(k)} ${N.get(k)}${W.has(k) ? `, before ${W.get(k)}` : ', which it didn\'t say before'}` : k === 'Dead letters' ? `no longer has dead letters go to ${W.get(k)}` : k === 'Same thing twice' ? 'getting the same thing twice may do harm' : `no longer ${low(k)} ${W.get(k)}`); };

// What sets a flow off and what it does, in words. `L`: how to call a part.
SV.flowWords = (f, L) => {
  const w = f.when;
  return { start: w ? `when ${L(w.node)} gets ${w.type}${w.nth > 1 ? `, 1 in ${w.nth}` : ''}${w.after ? `, after ${w.after} s` : ''}` : `every ${f.every} s`,
    steps: f.steps.map(s => `${s.kind === 'read' ? `${L(s.init[0])} reads ${s.type} from ${L(s.links[0].from)}` : `${s.init.map(L).join(' or ')} ${s.kind === 'stream' ? 'streams' : 'sends'} ${s.fresh ? 'a new ' : ''}${s.type} to ${L(s.land)}`}${s.by ? ` by ${s.by}` : ''}${s.marks.length ? `, marked ${s.marks.join(', ')}` : ''}`) };
};
SV.flowDiff = (a, o, m, f) => {
  // Compared by name, and told as people read it, so that a part that is only called something else doesn't change every flow.
  const both = (x, g) => { const key = SV.flowWords(g, n => n), say = SV.flowWords(g, n => SV.label(x, n)); return { key, start: say.start, say: new Map(key.steps.map((k, i) => [k, say.steps[i]])) }; };
  const was = both(a, o), now = both(m, f), out = [], without = (x, y) => { const left = [...y.key.steps]; return x.key.steps.filter(s => { const i = left.indexOf(s); if (i >= 0) left.splice(i, 1); return i < 0; }).map(s => x.say.get(s)); };
  if (was.key.start !== now.key.start) out.push(`starts ${now.start}, before ${was.start}`);
  const plus = without(now, was), less = without(was, now), few = list => list.length > 4 ? `${list.slice(0, 3).join('; ')}; and ${list.length - 3} more` : list.join('; ');
  if (plus.length) out.push(`now ${few(plus)}`); if (less.length) out.push(`no longer ${few(less)}`); if (!plus.length && !less.length && was.key.steps.join() !== now.key.steps.join()) out.push('the same steps in another order');
  return out;
};

// What a change did. The result is the new model with the old, removed pieces kept as ghosts.
SV.diff = function (before, after, docsBefore, docsAfter) {
  const a = SV.parse(before, { docs: docsBefore }), m = SV.parse(after, { docs: docsAfter }), out = [];
  const L = n => SV.label(m, n), by = x => x.origin ? `, from ${x.origin}` : '';
  for (const x of [a, m]) if (x.kind !== 'library') for (const n of x.nodes.values()) n.words = SV.natureWords(x, n).filter(w => !/^(Reached|Can send)/.test(w[0]));
  const tag = (x, n) => (x.shapes.get(n.kind) || {}).tag || n.kind;
  const mark = (o, s) => { o.status = s; };
  const doing = n => (n.does || []).map(q => q.name).join(', ');
  const inside = n => n.parent ? ` in ${L(n.parent)}` : '';
  const how = (n, k) => { const q = n.promise && n.promise.get(k); return !q ? 'kept' : q.how + (q.why ? ` (${q.why})` : ''); }, says = (n, k) => how(n, k).replace(/^in/, 'kept in'), holds = (o, n) => [...new Set([...(o.is === n.is && o.promise ? o.promise.keys() : []), ...(n.promise ? n.promise.keys() : [])])].filter(k => how(n, k) !== (o.is === n.is ? how(o, k) : 'kept')).map(k => `${k} of ${n.is} is ${says(n, k)} now${o.is === n.is ? `, before ${says(o, k)}` : ''}`);
  const ends = (o, n) => (o.until || '') !== (n.until || '') && (n.until ? `goes away with ${n.until}${o.until ? `, before with ${o.until}` : ''}` : `stays, and was to go away with ${o.until}`);
  const plans = (o, n) => (o.planned || '') === (n.planned || '') ? false : !o.planned === !n.planned ? n.planned !== o.planned && `planned${n.planned === true ? '' : ` for ${n.planned}`}, before ${o.planned === true ? 'without saying when' : o.planned}` : n.planned ? `not built any more, only planned${n.planned === true ? '' : `: ${n.planned}`}` : 'built now, and was only planned';
  for (const n of m.nodes.values()) {
    const o = a.nodes.get(n.name);
    if (!o) { mark(n, 'added'); if (!n.parent || a.nodes.has(n.parent)) out.push({ s: 'added', node: n.name, text: L(n.name), sub: m.kind === 'library' ? 'new in this library' : `new ${tag(m, n)}${inside(n)}${SV.planned(m, n.name) ? ', not built yet' : ''}` }); }
    else if (o.parent !== n.parent || L(n.name) !== SV.label(a, o.name) || o.kind !== n.kind || o.state.join() !== n.state.join() || o.is !== n.is || (o.planned || '') !== (n.planned || '') || ends(o, n) || doing(o) !== doing(n) || (o.note || '') !== (n.note || '') || !SV.samePlace(o.file, n.file) || holds(o, n).length || SV.says(o) !== SV.says(n)) {
      const M = x => (x.methods || []).map(q => `${q.name}: ${q.sig}`), asks = M(n).filter(q => !M(o).includes(q)), drops = M(o).filter(q => !M(n).includes(q));
      const add = n.state.filter(s => !o.state.includes(s)), del = o.state.filter(s => !n.state.includes(s));
      mark(n, 'changed'); out.push({ s: 'changed', node: n.name, text: L(n.name), sub: [plans(o, n), ends(o, n), doing(o) !== doing(n) && (doing(n) ? `now does ${doing(n)}${doing(o) ? `, before ${doing(o)}` : ''}` : `no longer does ${doing(o)}`), o.parent !== n.parent && `moved from ${o.parent ? SV.label(a, o.parent) : 'the top'} to ${n.parent ? L(n.parent) : 'the top'}`, L(n.name) !== SV.label(a, o.name) && `was called ${SV.label(a, o.name)}`, add.length && `now holds ${add.join(', ')}`, del.length && `no longer holds ${del.join(', ')}`, o.kind !== n.kind && `was ${/^[aeiou]/i.test(tag(a, o)) || /^[FHLMNRSX][A-Z]/.test(tag(a, o)) ? 'an' : 'a'} ${tag(a, o)}`, o.is !== n.is && !(o.given || n.given) && (n.is ? `now keeps ${n.is}${o.is ? `, before ${o.is}` : ''}` : `no longer keeps ${o.is}`), ...holds(o, n), ...SV.reword(o.words || [], n.words || []), asks.length && `now asks for ${asks.join(', ')}`, drops.length && `no longer asks for ${drops.join(', ')}`, ...['exposes', 'takes', 'gives'].map(k => (o[k] || []).join() !== (n[k] || []).join() && `${k} ${(n[k] || ['nothing in particular']).join(', ')}, before ${(o[k] || ['nothing in particular']).join(', ')}`), (o.note || '') !== (n.note || '') && (n.note ? `${o.note ? 'its note now says' : 'noted'}: ${n.note.length > 120 ? n.note.slice(0, 119) + '…' : n.note}` : 'its note is gone'), !SV.samePlace(o.file, n.file) && (n.file ? `its code is in ${n.file} now${o.file ? `, before in ${o.file}` : ''}` : 'no longer says where its code is')].filter(Boolean).join('; ') || 'changed' });
    }
  }
  for (const o of a.nodes.values()) if (!m.nodes.has(o.name)) {
    const g = { ...o, status: 'removed', children: [...o.children] };
    g.parent = o.parent && (m.nodes.has(o.parent) || a.nodes.has(o.parent)) ? o.parent : null;
    m.nodes.set(g.name, g);
    if (!g.parent) m.roots.push(g.name); else if (a.nodes.has(o.parent) && m.nodes.has(o.parent) && !m.nodes.get(o.parent).children.includes(g.name)) m.nodes.get(o.parent).children.push(g.name);
    if (!o.parent || !a.nodes.get(o.parent) || m.nodes.get(o.parent)?.status !== 'removed') out.push({ s: 'removed', node: g.name, text: L(g.name), sub: m.kind === 'library' ? 'gone from this library' : `${tag(a, o)} gone${inside(o)}${(o.words || []).length ? '. It ' + o.words.filter(w => /^(Delivers|Keeps|Tries|Works|Same|Dead)/.test(w[0])).map(([k, v]) => ({ Delivers: `delivered ${v}`, Keeps: `kept things ${/^\d/.test(v) ? 'for ' + v : v}`, 'Tries again': `tried again ${v}`, Works: `worked ${v}`, 'Same thing twice': 'did no harm when a thing came twice', 'Dead letters': `had dead letters go to ${v}` })[k]).join(', ') : ''}`.replace(/\. It $/, '') });
  }
  for (const [k, t] of a.types) if (!m.types.has(k)) { m.types.set(k, { ...t, status: 'removed' }); out.push({ s: 'removed', type: k, text: k, sub: `${t.sort} gone${by(t)}` }); }
  for (const l of m.links) if (!a.links.some(o => o.key === l.key)) { mark(l, 'added'); out.push({ s: 'added', link: l, text: `${L(l.from)} → ${L(l.to)}`, sub: `new: ${l.type}` }); }
  for (const l of a.links) if (!m.links.some(o => o.key === l.key) && m.nodes.has(l.from) && m.nodes.has(l.to) && m.types.has(l.type)) {
    const g = { ...l, status: 'removed' }; m.links.push(g); out.push({ s: 'removed', link: g, text: `${L(l.from)} → ${L(l.to)}`, sub: `no longer sent: ${l.type}` });
  }
  const word = { uses: ['now depends on it', 'no longer depends on it'], keeps: ['now keeps this interface', 'no longer keeps this interface'] };
  for (const t of m.ties) if (!a.ties.some(o => o.key === t.key)) { mark(t, 'added'); if (word[t.kind]) out.push({ s: 'added', link: t, tie: true, text: `${L(t.from)} → ${L(t.to)}`, sub: word[t.kind][0] }); }
  for (const t of a.ties) if (!m.ties.some(o => o.key === t.key) && m.nodes.has(t.from) && m.nodes.has(t.to)) { const g = { ...t, status: 'removed' }; m.ties.push(g); if (word[t.kind]) out.push({ s: 'removed', link: g, tie: true, text: `${L(t.from)} → ${L(t.to)}`, sub: word[t.kind][1] }); }
  m.fresh = m.notices.filter(x => !a.notices.some(o => o.msg === x.msg)); m.eased = a.notices.filter(x => !m.notices.some(o => o.msg === x.msg));
  for (const t of m.types.values()) {
    if (t.status === 'removed') continue; const o = a.types.get(t.name), show = f => `${f.name}: ${f.type}`, when = o ? [plans(o, t), ...t.fields.map(f => { const g = o.fields.find(g => show(g) === show(f)), p = g && plans(g, f); return p && `${f.name}: ${p}`; })].filter(Boolean) : [];
    if (!o) { t.status = 'added'; out.push({ s: 'added', type: t.name, text: t.name, sub: `new ${t.sort}${by(t)}${t.planned ? ', not built yet' : ''}` }); continue; }
    const add = t.fields.filter(f => !o.fields.some(g => show(g) === show(f))), del = o.fields.filter(f => !t.fields.some(g => show(g) === show(f)));
    const means = (o.about || '') !== (t.about || '') && (t.about ? `now means: ${t.about}` : 'no longer says what it means');
    if (add.length || del.length || means || when.length) {
      t.status = 'changed'; t.added = add.map(f => f.name); t.removed = del;
      const n = new Set(m.links.filter(l => l.type === t.name || m.types.get(l.type).entity === t.name).flatMap(l => [l.from, l.to]).concat([...m.nodes.values()].filter(x => [...(x.takes || []), ...(x.gives || [])].some(q => q.replace(/[\[\]?]/g, '') === t.name)).map(x => x.name))).size;
      out.push({ s: 'changed', type: t.name, text: t.name, sub: [...when, ...add.map(f => '+ ' + show(f) + (f.planned ? ', not built yet' : '')), ...del.map(f => '− ' + show(f)), means].filter(Boolean).join(', ') + by(t) + (m.kind === 'library' ? '' : `. Reaches ${n} parts`) });
    }
  }
  for (const [k, s] of a.shapes) if (!m.shapes.has(k)) m.shapes.set(k, s); // removed things keep their shape
  for (const [k, word] of [['shapes', 'shape'], ['looks', 'look'], ['contracts', 'contract'], ['icons', 'icon']]) for (const [name, x] of m[k]) {
    const o = a[k].get(name), body = y => JSON.stringify([y.parts ? y.parts.map(p => ({ ...p, art: 0 })) : y.marks || y.rules, y.like, y.tag, y.nature, y.published, (y.kept || []).map(k => [k.name, k.how, k.why])]); if (x.inCode) continue; if (!o || body(o) === body(x)) continue;
    const user = [...m.nodes.values()].find(z => z.status !== 'removed' && (word === 'contract' ? z.is === name : word === 'shape' && z.kind === name));
    out.push({ s: 'changed', def: name, at: user ? user.name : null, text: name, sub: (word === 'contract' ? (() => { const S = y => y.rules.map(r => `${r.name}: ${r.sig || r.types.join(', ')}`), plus = S(x).filter(r => !S(o).includes(r)), less = S(o).filter(r => !S(x).includes(r)); return [plus.length && `now has ${plus.join(', ')}`, less.length && `no longer has ${less.join(', ')}`].filter(Boolean).join('; ') || 'the contract reads differently'; })() : word === 'shape' && JSON.stringify(o.nature) !== JSON.stringify(x.nature) ? 'it behaves differently' : word === 'shape' && SV.sameKept(o, x) === false ? 'it keeps other lines of its contract' : `the ${word} is drawn differently`) + by(x) });
  }
  if (m.kind !== 'library') for (const [x, y, s, w] of [[m, a, 'added', 'new flow'], [a, m, 'removed', 'flow gone']]) for (const f of x.flows) if (!f.doc && !y.flows.some(q => q.name === f.name)) out.push({ s, flow: f.name, text: f.label || f.name, sub: w + (s === 'added' && f.planned ? ', not built yet' : '') });
  if (m.kind !== 'library') for (const f of m.flows) { const o = a.flows.find(q => q.name === f.name); if (!o || f.doc) continue; const p = [plans(o, f), ends(o, f), (f.label || f.name) !== (o.label || o.name) && `was called ${o.label || o.name}`, ...SV.flowDiff(a, o, m, f)].filter(Boolean); if (p.length) out.push({ s: 'changed', flow: f.name, text: f.label || f.name, sub: p.join('; ') }); }
  if (a.steps.join() !== m.steps.join()) out.push({ s: !a.steps.length ? 'added' : m.steps.length ? 'changed' : 'removed', plan: true, text: 'Steps', sub: [m.steps.length && m.steps.join(', '), a.steps.length && `before: ${a.steps.join(', ')}`].filter(Boolean).join('. ') });
  out.push(...SV.groupDiff(a, m));
  for (const d of m.carried.values()) { const o = a.carried.get(d.name); if (!o || !SV.sameText(o.text, d.text)) out.push({ s: o ? 'changed' : 'added', doc: d.name, text: d.name, sub: o ? 'the copy in here reads differently' : 'a copy of it is in here now' }); }
  for (const d of a.carried.values()) if (!m.carried.has(d.name)) out.push({ s: 'removed', doc: d.name, text: d.name, sub: 'the copy of it is no longer in here' });
  m.changes = out;
  m.errors = m.errors.concat(a.errors.map(e => ({ line: e.line, msg: `before: ${e.msg}` })));
  return m;
};
