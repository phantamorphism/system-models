// Following the lines: everything that a part can reach, or that can reach it, however many steps away.
import { SV } from './sv.js';
{
/** The lines as they move something along: what is sent or read goes from `from` to `to`. In code a change goes the other way, from what is used to who uses it. */
const moves = (m, not) => [...m.links.filter(l => l.status !== 'removed' && !not.has(l.kind)).map(l => [l.from, l.to, l]), ...m.ties.filter(t => t.status !== 'removed' && !not.has(t.kind)).map(t => t.kind === 'uses' ? [t.to, t.from, t] : [t.from, t.to, t])];
/** Where a line begins or ends. A dependency can name a whole module, and then it is about all that is in it. */
const ends = (m, n) => SV.leaves(m, n);
/**
 * way: 'from' is what it reaches, 'to' what reaches it. { at: how many steps away each part is, by: the line that got there first, lines: all that were followed, far }
 * `not`: the kinds of lines that aren't followed. Parts are the innermost ones. What is inside the part that one asks about is where it starts, so it isn't in `at`.
 */
SV.reach = (m, name, way, not = new Set()) => {
  const start = new Set(ends(m, name)), at = new Map(), by = new Map(), lines = new Set(), out = new Map();
  for (const [a, b, l] of moves(m, not)) for (const x of ends(m, way === 'to' ? b : a)) { if (!out.has(x)) out.set(x, []); out.get(x).push([ends(m, way === 'to' ? a : b), l, x]); }
  let edge = [...start], far = 0;
  for (let step = 1; edge.length; step++) {
    const next = [];
    for (const x of edge) for (const [to, l] of out.get(x) || []) { const on = to.filter(n => !start.has(n)); if (!on.length) { if (step > 1) lines.add(l); continue; } lines.add(l); for (const n of on) if (!at.has(n)) { at.set(n, step); by.set(n, { line: l, from: x }); next.push(n); far = step; } }
    edge = next;
  }
  return { name, way, start, at, by, lines, far };
};
}
