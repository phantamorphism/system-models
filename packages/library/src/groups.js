// Groups of types, so that a lot of them stays readable. They say what belongs together and nothing else: a type keeps its
// name, and whatever uses it goes on using that.
//   groups:                                   once, at the left edge
//     Orders: Order, PlaceOrder, CakeReady    one a line. A group that is named twice holds both lists
// A type that comes from a library stays in the group it has there, unless it is put in another here.
import { SV } from './sv.js';
const CROWD = 20, SORTS = [['entity', 'Entities'], ['message', 'Messages'], ['event', 'Events']]; // this many names are still taken in at a glance
SV.CROWD = CROWD;
SV.GROUPS = /^groups\s*:$/;
SV.groupLine = (m, line, n, put) => { const r = line.match(/^([^:]*[^:\s])\s*:\s*(.+)$/); if (!r) return 'a group looks like "Orders: Order, PlaceOrder"'; if (!m.groups.includes(r[1])) m.groups.push(r[1]); for (const t of r[2].split(',').map(s => s.trim()).filter(Boolean)) put.push({ group: r[1], type: t, line: n }); };
SV.group = (m, put, err) => {
  const had = new Map(); for (const { group, type, line } of put) {
    const t = m.types.get(type); if (!t) { err(line, `no type called ${type}`); continue; }
    if (had.has(type)) { if (had.get(type) !== group) err(line, `${type} is in the group ${had.get(type)} already`); continue; } had.set(type, group); t.group = group; t.placed = true;
  }
};
/**
 * The types of a model, or some of them, in the groups that were written, and then the rest: [{ name, own, types }]. Where
 * nobody wrote a group, they are one list without a name, and entities, messages and events apart once there are many.
 */
SV.typeGroups = (m, list = [...m.types.values()], others = 'Other types') => {
  const names = [...new Set([...m.groups, ...list.map(t => t.group)])].filter(Boolean), out = names.map(name => ({ name, own: true, types: list.filter(t => t.group === name) })).filter(g => g.types.length), rest = list.filter(t => !t.group), sorts = new Set(rest.map(t => t.sort));
  if (!rest.length) return out; if (rest.length <= CROWD || sorts.size < 2) return [...out, { name: out.length ? others : null, own: false, types: rest }];
  return [...out, ...SORTS.map(([sort, name]) => ({ name, own: false, types: rest.filter(t => t.sort === sort) })).filter(g => g.types.length)];
};
// What a change did to the groups, one entry for each and not one for each type.
SV.groupDiff = (a, m) => {
  const held = (x, name) => [...x.types.values()].filter(t => t.group === name && t.status !== 'removed').map(t => t.name), all = x => new Set([...x.types.values()].filter(t => t.status !== 'removed').map(t => t.group).filter(Boolean)), was = all(a), now = all(m);
  return [...new Set([...now, ...was])].map(name => {
    const A = held(a, name), B = held(m, name), plus = B.filter(t => !A.includes(t)), less = A.filter(t => !B.includes(t)); if (!plus.length && !less.length) return null;
    return { s: !was.has(name) ? 'added' : now.has(name) ? 'changed' : 'removed', group: name, text: name, sub: !was.has(name) ? `a new group: ${B.join(', ')}` : !now.has(name) ? 'the group is gone' : [plus.length && `now holds ${plus.join(', ')}`, less.length && `no longer holds ${less.join(', ')}`].filter(Boolean).join('; ') };
  }).filter(Boolean);
};
