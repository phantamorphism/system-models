// From one tree to another, in few changes to the document. A line keeps its node when it stays, when it moves and when
// it is reworded, so its history goes with it, drafts merge by line, and only what changed goes over the wire.
import { read, rows, straighten } from './lines.js';

const PROPS = ['text', 'gap', 'indent', 'lead'];
/** The lines of a document as a tree. */
export const treeOf = doc => {
  const at = id => { const { props, children } = doc.nodes.get(id), node = { id, kids: children.filter(c => doc.nodes.get(c).kind === 'line').map(at) }; for (const k in props) node[k] = props[k]; node.text ??= ''; return node; };
  return at(doc.root);
};

const words = s => s.toLowerCase().match(/[\p{L}\p{N}_]+|[^\s\p{L}\p{N}_]+/gu) || [], key = s => (s.match(/^([\w ?]+?)\s*:/) || [])[1];
/** How much two lines are the same thing said differently, from 0 to 1. */
const alike = (a, b) => {
  if (key(a) !== undefined || key(b) !== undefined) return key(a) === key(b) ? 1 : 0;
  const [x, y] = [words(a), words(b)], left = [...y]; let both = 0;
  for (const w of x) { const i = left.indexOf(w); if (i >= 0) { left.splice(i, 1); both++; } }
  return Math.max(x[0] === y[0] ? .5 : 0, 2 * both / (x.length + y.length || 1)); // "server Shop" and "server Till" may be one server under a new name
};
/** The same for a line that holds others: what is inside says as much as its own words. */
const same = (a, b) => { const s = alike(a.text, b.text); if (s > .9 || !a.kids.length || !b.kids.length) return s; const had = new Set(a.kids.map(x => x.text)); return Math.max(s, .9 * b.kids.filter(x => had.has(x.text)).length / Math.max(a.kids.length, b.kids.length)); };

/** Gives the lines of the new tree the IDs of the old ones that they are. */
export function match(old, now) {
  const used = new Set(), pair = (a, b) => { b.id = a.id; used.add(a); within(a, b); };
  const free = list => list.filter(x => !used.has(x)), open = list => list.filter(x => x.id === undefined);
  const within = (a, b) => {
    const equal = new Map(); for (const x of free(a.kids)) { if (!equal.has(x.text)) equal.set(x.text, []); equal.get(x.text).push(x); }
    for (const y of open(b.kids)) { const x = equal.get(y.text)?.shift(); if (x) pair(x, y); }
    const near = []; const olds = free(a.kids);
    if (olds.length * open(b.kids).length < 250_000) open(b.kids).forEach((y, j) => olds.forEach((x, i) => { const s = same(x, y); if (s >= .5) near.push([s, Math.abs(i - j), x, y]); }));
    near.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
    for (const [, , x, y] of near) if (!used.has(x) && y.id === undefined) pair(x, y);
  };
  now.id = old.id; within(old, now);
  // What went somewhere else: only where there is no doubt which one it is.
  const all = node => node.kids.flatMap(x => [x, ...all(x)]), count = list => list.reduce((m, x) => m.set(x.text, (m.get(x.text) || 0) + 1), new Map());
  const olds = free(all(old)), news = open(all(now)), [a, b] = [count(olds), count(news)], by = new Map(olds.map(x => [x.text, x]));
  for (const y of news) if (y.id === undefined && a.get(y.text) === 1 && b.get(y.text) === 1 && !used.has(by.get(y.text))) pair(by.get(y.text), y);
}

/** Makes the document say what the tree says. Nodes of the tree without an ID are new. */
export function shape(edit, tree) {
  const kept = new Set(), collect = x => { if (x.id !== undefined) kept.add(x.id); x.kids.forEach(collect); }; collect(tree);
  const had = [...edit.doc.nodes.values()].filter(n => n.kind === 'line' && !kept.has(n.id)).map(n => n.id), set = (id, node, props) => { for (const k of props) edit.set(id, k, node[k] ?? null); };
  set(tree.id, tree, ['unit', 'end']);
  const place = node => {
    const order = new Map(edit.node(node.id).children.map((id, i) => [id, i])), stay = longest(node.kids.map(x => order.get(x.id)));
    let after = null;
    node.kids.forEach((x, i) => {
      if (x.id === undefined) x.id = edit.insert({ parent: node.id, after }, 'line', Object.fromEntries(PROPS.filter(k => x[k] !== undefined).map(k => [k, x[k]])));
      else { set(x.id, x, PROPS); if (!stay.has(i)) edit.move(x.id, { parent: node.id, after }); }
      after = x.id; place(x);
    });
  };
  place(tree);
  for (const id of had) if (edit.node(id)) edit.remove(id); // whatever was inside and stays has left by now
}
function longest(list) { // the places of the longest run that is in order already. Whoever isn't in it moves
  const tails = [], before = [];
  list.forEach((v, i) => { if (v === undefined) return; let k = tails.findIndex(t => list[t] >= v); if (k < 0) k = tails.length; before[i] = k ? tails[k - 1] : -1; tails[k] = i; });
  const stay = new Set(); for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = before[i]) stay.add(i); return stay;
}

/**
 * Brings a document in order after a change to its nodes: a move, a merge, somebody typing in one line. Then the tree is
 * again the one that its text reads as. Puts in no nodes, because a merge can't.
 */
export function settle(edit) {
  const tree = treeOf(edit.doc); straighten(tree);
  const was = rows(tree), now = read(was.map(r => r.text).join('\n') + '\n');
  now.items.forEach((x, i) => { x.id = was[i].node.id; });
  now.root.id = tree.id; now.root.end = tree.end;
  shape(edit, now.root);
}
