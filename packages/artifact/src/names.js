// Where a description names something, so that a new name reaches every place. It follows the order in which SV.parse
// tries what a line can be, because the same word can be a part in one place and a type in another.
import { said } from './lines.js';

const NATURE = /^(called by|written by|calls)\s*:\s*/, WORD = /[A-Za-z_]\w*/g;
/** Every name in a line as { from, to, name, sort, own }. `own`: this is where it is described. Numbers its places in the line. */
export function names(node) {
  const line = said(node.text), out = []; let up = node.parent; while (up && !up.what) up = up.parent;
  node.home = up;
  const add = (sort, name, from, own) => { if (name) out.push({ sort, name, from, to: from + name.length, own: !!own }); };
  const each = (sort, from, by = /,/) => { let at = from; for (const piece of line.slice(from).split(by)) { const lead = piece.match(/^\s*/)[0].length; add(sort, piece.trim(), at + lead); at += piece.length + 1; } };
  const types = from => { for (const r of line.slice(from).matchAll(WORD)) add('type', r[0], from + r.index); };
  const value = () => line.match(/^[^:]*:\s*/)[0].length;
  let r; const inside = up && up.what;
  if (!line) return out;

  if (inside === 'type') { if (/^[\w?]+\s*:/.test(line)) types(value()); return out; }
  if (inside === 'contract') { if (/^\w+\s*:/.test(line)) types(value()); return out; }
  if (inside === 'shape') {
    if (/^(like|in)\s*:/.test(line) || NATURE.test(line)) each('kind', value()); else if (/^is\s*:/.test(line)) each('contract', value());
    else if ((r = line.match(/^(icon )([a-z]\w*)/))) add('look', r[2], r[1].length);
    return out;
  }
  if (inside === 'look') return out;
  if (inside === 'flow') {
    if (!(r = line.match(/^(.+?)(\s+(?:~>|->|<-)\s+)(.+?)(\s*:\s*)(.+)$/))) return out;
    let at = 0; for (const p of r[1].split(/(\s+or\s+)/)) { if (!/^\s+or\s+$/.test(p)) add('part', p, at); at += p.length; }
    add('part', r[3], at += r[2].length); at += r[3].length + r[4].length;
    let type = null, by = false; for (const w of r[5].matchAll(/\S+/g)) { if (w[0][0] === '+' || w[0] === 'new') continue; if (type && w[0] === 'by') { by = true; continue; } if (by) { by = false; continue; } type = w; }
    if (type) add('type', type[0], at + type.index);
    return out;
  }
  if (inside === 'part') {
    if (up.kind === 'interface' && !/^(note|is|uses)\s*:/.test(line) && /^\w+\s*:/.test(line)) { types(value()); return out; }
    if (NATURE.test(line)) { each('kind', value()); return out; }
    if (/^dead letters\s*:/.test(line)) { add('part', line.slice(value()), value()); return out; }
    if (/^uses\s*:/.test(line)) { each('part', value()); return out; }
    if (/^exposes\s*:/.test(line)) { each('child', value()); return out; }
    if (/^(takes|gives)\s*:/.test(line)) { types(value()); return out; }
    if (/^is\s*:/.test(line)) { each('contract', value()); return out; }
    if (/^(state|note|from|delivers|keeps|retries|works|lag|limit|repeat|fails|copies|planned)\s*:/.test(line)) return out;
  } else {
    if ((r = line.match(/^((system|library)\s+)(\S.*)$/))) { add('system', r[3], r[1].length, true); return out; }
    if (/^(use|about)\s/.test(line)) return out;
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
/**
 * Gives something another name wherever it is named. `items` are the lines of read(). Returns { texts: Map of node to its
 * new text, sort, words: lines that name it in a sentence or a comment }, or { why }.
 */
export function rename(items, from, to, what) {
  const all = items.flatMap(node => names(node).map(n => ({ ...n, node })));
  const cut = from.lastIndexOf('/'), inside = cut > 0 ? from.slice(0, cut) : null, last = from.slice(cut + 1);
  // Two functions may share a name, and then the module's stands in front.
  let found = all.filter(n => n.own && n.name === from), path = false;
  if (!found.length && inside) { found = all.filter(n => n.own && n.sort === 'part' && n.name === last && n.node.home && n.node.home.name === inside); path = found.length > 0; }
  if (what) found = found.filter(n => n.sort === what);
  if (!found.length) return { why: 'none', named: all.some(n => n.name === from) };
  const sorts = [...new Set(found.map(n => n.sort))]; if (sorts.length > 1) return { why: 'sorts', sorts };
  if (found.length > 1) return { why: 'many', lines: found.map(n => n.node) };
  const [it] = found, name = it.name, { sort } = it, twins = sort === 'part' && all.filter(n => n.own && n.sort === 'part' && n.name === name).length > 1, home = it.node.home;
  if (all.some(n => n.sort === sort && n.name === to && (n.own || sort === 'kind') && !(twins || path))) return { why: 'taken', sort };

  const texts = new Map(), swap = (n, a, b, now) => { if (!texts.has(n.node)) texts.set(n.node, []); texts.get(n.node).push([n.from + a, n.from + b, now]); };
  for (const n of all) {
    if (n.own) { if (n === it) swap(n, 0, name.length, to); continue; }
    if (sort === 'part') {
      if (n.sort === 'child') { if (n.name === name && n.node.home === home) swap(n, 0, name.length, to); continue; }
      if (n.sort === 'contract') { if (it.node.kind === 'interface' && n.name === name) swap(n, 0, name.length, to); continue; }
      if (n.sort !== 'part') continue;
      if (n.name === name) { if (!twins) swap(n, 0, name.length, to); }
      else if (home && n.name === `${home.name}/${name}`) swap(n, n.name.length - name.length, n.name.length, to);
      else if (!twins && n.name.startsWith(name + '/')) swap(n, 0, name.length, to); // something inside it
    } else if (n.sort === sort && n.name === name) swap(n, 0, name.length, to);
  }
  for (const [node, list] of texts) { let s = node.text; for (const [a, b, now] of list.sort((x, y) => y[0] - x[0])) s = s.slice(0, a) + now + s.slice(b); texts.set(node, s); }
  const loose = new RegExp(`(^|[^\\p{L}\\p{N}_])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}\\p{N}_])`, 'u');
  const words = items.filter(x => { const now = texts.get(x) ?? x.text, own = said(now); return loose.test(now.slice(own.length)) || !own && loose.test(now) || /^(about\s|note\s*:|state\s*:)/.test(own) && loose.test(own); });
  return { texts, sort, called: SORTS[sort], words };
}
