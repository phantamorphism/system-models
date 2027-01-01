// A description as a tree with one node per line, and back to exactly the same text.
//
// A node is { text, gap, indent, lead, kids }, and `id` once the document has given it one. `text` is the line without
// its indentation, comment included. The other three are there only where a line differs from the usual:
//   gap      the empty lines above it. A number, or the white space itself
//   indent   how much further in than its parent it stands, when that isn't one unit. A number of spaces, or the white space
//   lead     the same from the left edge, for a line that doesn't start with its parent's white space
// The outermost node has `unit`, one step of indentation when that isn't two spaces, and `end`, what follows the last
// line when that isn't one line break.

const COMMENT = /(^|\s)#(?![0-9a-f]{6}(\s|$)).*$/i; // as the library reads it, apart from lines of words, which name nothing. See SV.bare
/** A line without its comment. Empty for a line that is only one. */
export const said = line => line.replace(COMMENT, '').trim();
export const tidy = text => text.replace(/\r\n?/g, '\n');

const width = lead => lead.replace(/\t/g, '  ').length;
const pack = (s, one) => s.split(one).join('') === '' ? String(s.length) : s, unpack = (s, one) => /^\d+$/.test(s) ? one.repeat(+s) : s;
const stepOf = (root, parent) => parent === root ? '' : unpack(root.unit ?? '2', ' ');

/** One step of indentation in a text that read() has read. */
export const unitOf = root => stepOf(root, null);

/** Reads a text. `items` are the same nodes in the order of the lines, each with its line number and its parent. */
export function read(text) {
  const root = { kids: [], w: -1, at: '' }, items = []; let gap = [];
  text.split('\n').forEach((raw, i) => {
    if (!raw.trim()) { gap.push(raw); return; }
    const at = raw.match(/^\s*/)[0];
    items.push({ text: raw.slice(at.length), kids: [], at, w: width(at), real: said(raw) !== '', line: i + 1, above: gap.map(g => g + '\n').join('') }); gap = [];
  });
  const end = items.length ? gap.map(g => '\n' + g).join('') : gap.join('\n'); if (end !== '\n') root.end = pack(end, '\n');

  // A comment never holds or ends anything. It goes in as deep as it stands, but not out of a block that goes on after it,
  // and not further in than the comment above it.
  let open = [root], waiting = [];
  const settle = () => { for (const { note, deep, was } of waiting) note.parent = was[Math.max(deep, open.length - 1)]; waiting = []; };
  for (const x of items) {
    if (!x.real) { let deep = open.length - 1; while (open[deep].w >= x.w) deep--; if (waiting.length) deep = Math.min(deep, waiting[waiting.length - 1].deep); waiting.push({ note: x, deep, was: [...open] }); continue; }
    while (open[open.length - 1].w >= x.w) open.pop();
    x.parent = open[open.length - 1]; settle(); open.push(x);
  }
  open = [root]; settle();
  for (const x of items) x.parent.kids.push(x);

  const first = items.find(x => x.real && x.parent !== root && x.at.startsWith(x.parent.at)); if (first) { const unit = pack(first.at.slice(first.parent.at.length), ' '); if (unit !== '2') root.unit = unit; }
  for (const x of items) {
    if (x.above) x.gap = pack(x.above, '\n');
    const from = x.parent.at;
    if (x.at === from + stepOf(root, x.parent)) continue;
    if (x.at.startsWith(from) && (x.real || x.w > x.parent.w)) x.indent = pack(x.at.slice(from.length), ' '); else x.lead = pack(x.at, ' ');
  }
  return { root, items };
}

/** The lines of a tree in order: { node, text }, with the empty lines above and the indentation. Together with a line break between them, and `endOf` after, they are the text. */
export function rows(root) {
  const out = [];
  const visit = (node, from) => { for (const x of node.kids) { const at = leadOf(root, node, x, from); out.push({ node: x, at, text: (x.gap ? unpack(x.gap, '\n') : '') + at + x.text }); visit(x, at); } };
  visit(root, ''); return out;
}
const leadOf = (root, parent, x, from) => x.lead !== undefined ? unpack(x.lead, ' ') : from + (x.indent !== undefined ? unpack(x.indent, ' ') : stepOf(root, parent));
export const endOf = root => root.end === undefined ? '\n' : unpack(root.end, '\n');
export const write = root => rows(root).map(r => r.text).join('\n') + endOf(root);
/** One line with everything inside it, as it stands in the text. */
export const block = (root, node) => { const all = rows(root), inside = new Set(), add = x => { inside.add(x); x.kids.forEach(add); }; add(node); return all.filter(r => inside.has(r.node)).map((r, i) => i ? r.text : r.at + r.node.text).join('\n'); };

/**
 * Where a change of place left lines beside each other with indentations that would make one part of another, gives
 * them all the usual one. Beside each other they may stand further out than the line before, never further in.
 */
export function straighten(root) {
  const visit = (node, from, w) => {
    const real = node.kids.filter(x => said(x.text)); let last = Infinity;
    if (!real.every(x => { const own = width(leadOf(root, node, x, from)), fits = own > w && own <= last; last = own; return fits; })) for (const x of real) { delete x.indent; delete x.lead; }
    for (const x of node.kids) { const at = leadOf(root, node, x, from); visit(x, at, said(x.text) ? width(at) : w); }
  };
  if (root.unit !== undefined && !width(unpack(root.unit, ' '))) delete root.unit;
  visit(root, '', -1);
}
