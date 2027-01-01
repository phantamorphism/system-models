// Where a description names something, so that a new name reaches every place. It follows the order in which SV.parse
// tries what a line can be, because the same word can be a part in one place and a type in another.
import { said } from './lines.js';

const NATURE = /^(called by|written by|calls)\s*:\s*/, WORD = /[A-Za-z_]\w*/g;
/** Every name in a line as { from, to, name, sort, own }. `own`: this is where it is described. Numbers its places in the line. Takes the lines in their order. */
export function names(node) {
  const line = said(node.text), out = []; let up = node.parent; while (up && !up.what) up = up.parent;
  node.carrier = up && up.what === 'with' ? up : up ? up.carrier : null; // the line of the document that travels here and holds this one
  if (up === node.carrier) up = null; // what stands right inside that line is at the left edge of its own document
  node.home = up;
  const add = (sort, name, from, own) => { if (name) out.push({ sort, name, from, to: from + name.length, own: !!own }); };
  const each = (sort, from, by = /,/) => { let at = from; for (const piece of line.slice(from).split(by)) { const lead = piece.match(/^\s*/)[0].length; add(sort, piece.trim(), at + lead); at += piece.length + 1; } };
  const types = from => { for (const r of line.slice(from).matchAll(WORD)) add('type', r[0], from + r.index); };
  const value = () => line.match(/^[^:]*:\s*/)[0].length;
  let r; const inside = up && up.what;
  if (!line) return out;

  if (inside === 'type') { if (node.parent !== up && /^planned(\s*:|$)/.test(line)) return out; if (/^[\w?]+\s*:/.test(line)) types(value()); return out; }
  if (inside === 'groups') { if (/^[^:]+:/.test(line)) each('type', value()); return out; }
  if (inside === 'contract') { if (/^\w+\s*:/.test(line)) types(value()); return out; }
  if (inside === 'shape') {
    if (node.parent !== up && /^\w+\s*:\s*((kept )?in part|kept|missing)\s*(,|$)/.test(line)) return out;
    if (/^(like|in)\s*:/.test(line) || NATURE.test(line)) each('kind', value()); else if (/^is\s*:/.test(line)) each('contract', value());
    else if ((r = line.match(/^(icon )([a-z]\w*)/))) add('look', r[2], r[1].length);
    return out;
  }
  if (inside === 'look') return out;
  const step = start => { // "A or B -> C: Type", from this place in the line on
    if (!(r = line.slice(start).match(/^(.+?)(\s+(?:~>|->|<-)\s+)(.+?)(\s*:\s*)(.+)$/))) return;
    let at = start; for (const p of r[1].split(/(\s+or\s+)/)) { if (!/^\s+or\s+$/.test(p)) add('part', p, at); at += p.length; }
    add('part', r[3], at += r[2].length); at += r[3].length + r[4].length;
    let type = null, by = false; for (const w of r[5].matchAll(/\S+/g)) { if (w[0][0] === '+' || w[0] === 'new') continue; if (type && w[0] === 'by') { by = true; continue; } if (by) { by = false; continue; } type = w; }
    if (type) add('type', type[0], at + type.index);
  };
  if (inside === 'flow') { step(0); return out; }
  if (inside === 'part') {
    if (up.kind === 'interface' && !/^(note|is|uses)\s*:/.test(line) && /^\w+\s*:/.test(line)) { types(value()); return out; }
    if (node.parent !== up && /^is\s*:/.test(said(node.parent.text)) && /^\w+\s*:\s*((kept )?in part|kept|missing)\s*(,|$)/.test(line)) return out; // what it keeps of a contract
    if (NATURE.test(line)) { each('kind', value()); return out; }
    if (/^(dead letters|like)\s*:/.test(line)) { add('part', line.slice(value()), value()); return out; }
    if (/^uses\s*:/.test(line)) { each('part', value()); return out; }
    if (/^exposes\s*:/.test(line)) { each('child', value()); return out; }
    if (/^(takes|gives)\s*:/.test(line)) { types(value()); return out; }
    if (/^is\s*:/.test(line)) { each('contract', value()); return out; }
    if (/^from\s*:/.test(line)) { add('system', line.slice(value()), value()); return out; }
    if (/^does\s*:/.test(line)) { each('does', value()); return out; }
    if ((r = line.match(/^(copies\s*:\s*one for each )(\w+)$/))) { add('type', r[2], r[1].length); return out; }
    if (/^(state|note|delivers|keeps|retries|works|lag|limit|repeat|fails|copies|planned)\s*:/.test(line)) return out;
  } else {
    if ((r = line.match(/^((system|library)\s+)(\S.*)$/))) { add('system', r[3], r[1].length, true); return out; }
    if ((r = line.match(/^(with\s+(system|library)\s+)(\S.*)$/))) { node.what = 'with'; add('system', r[3], r[1].length, true); return out; }
    if (/^groups\s*:$/.test(line)) { node.what = 'groups'; return out; }
    if (/^use\s/.test(line)) { each('system', 3); return out; }
    if (/^about\s/.test(line)) return out;
    if ((r = line.match(/^link\s+/)) && / (?:~>|->|<-) /.test(line)) { step(r[0].length); return out; }
    if ((r = line.match(/^(does\s+)(\S.*)$/))) { add('design', r[2], r[1].length); return out; }
    if ((r = line.match(/^((?:entity|message|event)\s+)(\w+)(?:(\s+as\s+)(\w+))?$/))) { node.what = 'type'; add('type', r[2], r[1].length, true); if (r[4]) add('look', r[4], r[1].length + r[2].length + r[3].length); return out; }
    if ((r = line.match(/^((shape|look|icon)\s+)(\S+)$/))) { node.what = r[2] === 'shape' ? 'shape' : 'look'; add(r[2] === 'shape' ? 'kind' : 'look', r[3], r[1].length, true); return out; }
    if ((r = line.match(/^(contract\s+)(\w+)$/))) { node.what = 'contract'; add('contract', r[2], r[1].length, true); return out; }
    if ((r = line.match(/^(flow\s+)(.+?)\s+every\s+[\d.]+\s*s?$/))) { node.what = 'flow'; add('flow', r[2], r[1].length, true); return out; }
    if ((r = line.match(/^(flow\s+)(.+?)(\s+when\s+)(.+?)(\s+gets\s+)(\w+)/))) {
      node.what = 'flow'; let at = r[1].length; add('flow', r[2], at, true); add('part', r[4], at += r[2].length + r[3].length); add('type', r[6], at + r[4].length + r[5].length); return out;
    }
  }
  if ((r = line.match(/^((?:outside\s+)?)([a-z]\w*)(\s+)(.+)$/)) && !(inside && r[1])) {
    node.what = 'part'; node.kind = r[2]; node.name = r[4]; add('kind', r[2], r[1].length); add('part', r[4], r[1].length + r[2].length + r[3].length, true);
  }
  return out;
}

const SORTS = { part: 'part', type: 'type', kind: 'kind of part', look: 'look or icon', contract: 'contract', flow: 'flow', system: 'document' };
/** Which document of a text describes what a line names: the one it stands in, or one that it uses. */
function scopes(all) {
  const own = new Map(), docs = new Map(), uses = new Map(), parts = new Map(), designs = new Map(), of = (m, k) => { if (!m.has(k)) m.set(k, new Map()); return m.get(k); };
  for (const n of all) {
    const { carrier, home, what } = n.node; if (n.sort === 'design') designs.set(carrier, n.name);
    if (n.sort === 'system') { if (!n.own) { of(uses, carrier).set(n.name, true); if (home) of(parts, carrier).set(home.name, n.name); } else if (what === 'with') of(docs, carrier).set(n.name, n.node); }
    else if (n.own) of(own, carrier).set(`${n.sort} ${n.name}`, true);
  }
  const named = (from, name) => { for (let c = from; ; c = c.carrier) { const d = of(docs, c).get(name); if (d) return d; if (!c) return null; } };
  const reach = (from, seen = new Set()) => { if (!seen.has(from)) { seen.add(from); for (const name of of(uses, from).keys()) { const d = named(from, name); if (d) reach(d, seen); } } return seen; };
  const known = new Map(), reached = from => { if (!known.has(from)) known.set(from, [...reach(from)]); return known.get(from); };
  return {
    where: (from, sort, name) => reached(from).find(d => of(own, d).has(`${sort} ${name}`)),
    sees: (from, to) => reached(from).includes(to) || reached(to).includes(from),
    does: (from, doc) => designs.has(from) && named(from, designs.get(from)) === doc,
    stands: (from, part, doc) => { const name = of(parts, from).get(part); return !!name && named(from, name) === doc; },
  };
}

/**
 * Gives something another name wherever it is named. `items` are the lines of read(). Returns { texts: Map of node to its
 * new text, sort, words: lines that name it in a sentence or a comment }, or { why }.
 */
export function rename(items, from, to, what) {
  const all = items.flatMap(node => names(node).map(n => ({ ...n, node })));
  const cut = from.lastIndexOf('/'), inside = cut > 0 ? from.slice(0, cut) : null, last = from.slice(cut + 1);
  const at = scopes(all);
  // Two functions may share a name, and then the module's stands in front.
  let found = all.filter(n => n.own && n.name === from), path = false;
  if (!found.length && inside) { found = all.filter(n => n.own && n.sort === 'part' && n.name === last && n.node.home && n.node.home.name === inside); path = found.length > 0; }
  if (what) found = found.filter(n => n.sort === what);
  if (found.some(n => !n.node.carrier)) found = found.filter(n => !n.node.carrier); // the document itself goes before those that travel with it
  if (!found.length) return { why: 'none', named: all.some(n => n.name === from) };
  const sorts = [...new Set(found.map(n => n.sort))]; if (sorts.length > 1) return { why: 'sorts', sorts };
  if (found.length > 1) return { why: 'many', lines: found.map(n => n.node) };
  const [it] = found, name = it.name, { sort } = it, place = it.node.carrier, near = all.filter(n => n.node.carrier === place), twins = sort === 'part' && near.filter(n => n.own && n.sort === 'part' && n.name === name).length > 1, home = it.node.home;
  if ((sort === 'system' ? all : near).some(n => n.sort === sort && n.name === to && (n.own || sort === 'kind') && !(twins || path)) || sort !== 'part' && sort !== 'flow' && all.some(n => n.sort === sort && n.name === to && n.own && at.sees(n.node.carrier, place))) return { why: 'taken', sort };

  const texts = new Map(), swap = (n, a, b, now) => { if (!texts.has(n.node)) texts.set(n.node, []); texts.get(n.node).push([n.from + a, n.from + b, now]); };
  for (const n of all) {
    if (n.own) { if (n === it) swap(n, 0, name.length, to); continue; }
    if (sort === 'system' && n.sort === 'design') { if (n.name === name) swap(n, 0, name.length, to); continue; }
    if (n.sort === 'does') { // it names a part of the design, not one of its own document
      const k = n.name === name || n.name.startsWith(name + '/') ? 0 : home && n.name === `${home.name}/${name}` ? n.name.length - name.length : -1; if (sort === 'part' && k >= 0 && place && at.does(n.node.carrier, place)) swap(n, k, k + name.length, to); continue;
    }
    if (sort === 'part' && n.node.carrier !== place) { // a line that leads into a system standing in a part: "Payment provider/Payment record"
      const cut = n.sort === 'part' && place ? n.name.indexOf('/') : -1, rest = n.name.slice(cut + 1), lead = home ? `${home.name}/${name}` : name;
      if (cut < 0 || !at.stands(n.node.carrier, n.name.slice(0, cut), place)) continue;
      const k = rest === lead ? lead.length - name.length : rest === name || rest.startsWith(name + '/') ? 0 : -1; if (k >= 0 && !(twins && k === 0)) swap(n, cut + 1 + k, cut + 1 + k + name.length, to);
      continue;
    }
    if (sort === 'part') {
      if (n.sort === 'child') { if (n.name === name && n.node.home === home) swap(n, 0, name.length, to); continue; }
      if (n.sort === 'contract') { if (it.node.kind === 'interface' && n.name === name) swap(n, 0, name.length, to); continue; }
      if (n.sort !== 'part') continue;
      if (n.name === name) { if (!twins) swap(n, 0, name.length, to); }
      else if (home && n.name === `${home.name}/${name}`) swap(n, n.name.length - name.length, n.name.length, to);
      else if (!twins && n.name.startsWith(name + '/')) swap(n, 0, name.length, to); // something inside it
    } else if ((n.sort === sort || sort === 'contract' && n.sort === 'type' && !at.where(n.node.carrier, 'type', name)) && n.name === name && (sort === 'system' || at.where(n.node.carrier, sort, name) === place)) swap(n, 0, name.length, to);
  }
  for (const [node, list] of texts) { let s = node.text; for (const [a, b, now] of list.sort((x, y) => y[0] - x[0])) s = s.slice(0, a) + now + s.slice(b); texts.set(node, s); }
  const loose = new RegExp(`(^|[^\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}_])`, 'u');
  const words = items.filter(x => { const now = texts.get(x) ?? x.text, own = said(now); return loose.test(now.slice(own.length)) || !own && loose.test(now) || /^(about\s|note\s*:|state\s*:)/.test(own) && loose.test(own); });
  return { texts, sort, called: SORTS[sort], words, copy: place && sort !== 'system' ? said(place.text).replace(/^with\s+\w+\s+/, '') : null };
}
