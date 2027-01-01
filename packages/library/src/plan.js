// How a system gets from today to where it is going, step by step.
//   steps: Web shop, Kitchen screen      once, at the left edge: the steps in their order
//   planned: Web shop                    under a part, a flow or a field: it is there once that step is done
//   until: Kitchen screen                it is there until that step is done, and gone from then on
// A point in the plan is a number: 0 is today, 1 is after the first step. What is planned, or goes away, without naming a
// step counts as after the last one. `null` is the whole plan at once: everything that is there at some point.
import { SV } from './sv.js';
const flat = s => String(s).trim().toLowerCase(), LATER = /^(later|some ?day)$/i, things = m => [...m.nodes.values(), ...m.flows];
SV.STEPS = /^steps\s*:\s*(.+)$/; SV.UNTIL = /^until\s*:\s*(.+)$/;
// Known before the rest is read, because a line under an interface is a method unless it names a step.
SV.stepsIn = text => { for (const l of text.split('\n')) { const r = SV.STEPS.test(l) && SV.bare(l).trim().match(SV.STEPS); if (r) return [...new Map(r[1].split(',').map(s => s.trim()).filter(Boolean).reverse().map(s => [flat(s), s])).values()].reverse(); } return []; };
SV.isStep = (m, words) => m.steps.some(s => flat(s) === flat(words));
const at = (m, words) => { const i = words === true ? -1 : m.steps.findIndex(s => flat(s) === flat(words)); return i < 0 ? m.steps.length + 1 : i + 1; };
/** Types and single fields that aren't built yet. They say so only for themselves, and they don't go away. */
const drawn = m => [...m.types.values()].filter(t => t.status !== 'removed').flatMap(t => [{ name: t.name, planned: t.planned, of: t }, ...t.fields.map(f => ({ name: `${t.name}.${f.name}`, planned: f.planned, of: t }))]).filter(x => x.planned);
const comes = (m, x) => x.planned ? at(m, x.planned) : 0, goes = (m, x) => x.until ? at(m, x.until) : Infinity;
const state = (from, to, step) => step === null ? '' : to <= step ? 'past' : from > step ? 'planned' : '';

// Why something isn't there at a point: 'planned', 'past', or '' when it is. What is inside a part comes and goes with it.
// Seen all at once, only what is planned stands out, as it isn't built yet.
SV.away = (m, name, step = null) => { if (step === null) return SV.planned(m, name) ? 'planned' : ''; const up = SV.up(m, name).map(n => m.nodes.get(n)); return state(Math.max(...up.map(x => comes(m, x))), Math.min(...up.map(x => goes(m, x))), step); };
SV.awayFlow = (m, f, step = null) => step === null ? f.planned ? 'planned' : '' : state(comes(m, f), goes(m, f), step);
/** The same for a type, or for one of its fields. */
SV.awayType = (m, name, step = null, field = null) => { const t = m.types.get(name), all = [t, field].filter(x => x && x.planned); return !all.length || step !== null && all.every(x => comes(m, x) <= step) ? '' : 'planned'; };
// A line needs both its ends, what it carries, and one of its flows if it has any.
SV.awayLine = (m, l, step = null) => {
  if (step === null) return SV.plannedLine(m, l) ? 'planned' : '';
  const ends = [SV.away(m, l.from, step), SV.away(m, l.to, step), l.type ? SV.awayType(m, l.type, step) : '']; if (ends.includes('past')) return 'past'; if (ends.includes('planned')) return 'planned';
  const runs = (l.flows || []).map(n => { const f = m.flows.find(q => q.name === n); return f ? SV.awayFlow(m, f, step) : ''; }); return !runs.length || runs.includes('') ? '' : runs.includes('planned') ? 'planned' : 'past';
};
SV.anyAway = (m, step) => step !== null && (things(m).some(x => x.steps ? SV.awayFlow(m, x, step) : SV.away(m, x.name, step)) || m.links.some(l => l.type && SV.awayType(m, l.type, step)));

// The points that a reader can choose from, in words. The place in the list is the point. Empty where `planned` is all there is.
SV.points = m => { const all = things(m); return !m.steps.length && !all.some(x => x.until) ? [] : ['Today', ...m.steps, ...([...all, ...drawn(m)].some(x => [comes(m, x), goes(m, x)].includes(m.steps.length + 1)) ? [m.steps.some(s => flat(s) === 'later') ? 'Some day' : 'Later'] : [])]; };
/** A point by its number or its name, or null for the whole plan. */
SV.point = (m, want) => {
  const last = m.steps.length + 1; if (want === null || want === undefined || want === '') return null;
  if (typeof want === 'number') return Number.isInteger(want) && want >= 0 && want <= last ? want : null;
  const i = m.steps.findIndex(s => flat(s) === flat(want)); return i >= 0 ? i + 1 : flat(want) === 'today' ? 0 : LATER.test(String(want).trim()) ? last : null;
};
// What a step brings and what goes with it. Only what says so itself, not what is inside it.
SV.moves = (m, step) => { const L = x => x.label || x.name, all = things(m); return { comes: step ? [...all, ...drawn(m)].filter(x => comes(m, x) === step).map(L) : [], goes: all.filter(x => goes(m, x) === step).map(L) }; };
// The model as it is at a point, without the rest.
SV.asOf = (m, step) => {
  if (step === null) return m; const there = n => !SV.away(m, n, step);
  return { ...m, roots: m.roots.filter(there), nodes: new Map([...m.nodes].filter(([n]) => there(n)).map(([n, x]) => [n, { ...x, children: x.children.filter(there) }])), links: m.links.filter(l => !SV.awayLine(m, l, step)), ties: m.ties.filter(t => !SV.awayLine(m, t, step)), flows: m.flows.filter(f => !SV.awayFlow(m, f, step)) };
};

// A plan that names a step that isn't there is easily a slip, and so is one that ends before it begins.
SV.checkPlan = m => {
  const say = (msg, x) => m.notices.push({ msg, at: x.steps || x.of ? null : x.name, tie: null }), L = x => x.label || x.name;
  for (const x of [...things(m), ...drawn(m).filter(d => !d.of.origin)]) if (!x.doc) {
    if (m.steps.length) for (const [k, how] of [['planned', 'is planned for'], ['until', 'is there until']]) if (typeof x[k] === 'string' && !SV.isStep(m, x[k]) && !LATER.test(x[k])) say(`${L(x)} ${how} "${x[k]}", and that isn't one of the steps: ${m.steps.join(', ')}`, x);
    if ((x.planned || x.until) && m.steps.length && !x.of) { const up = x.steps ? [x] : SV.up(m, x.name).map(n => m.nodes.get(n)), to = Math.min(...up.map(q => goes(m, q))); if (to <= m.steps.length && Math.max(...up.map(q => comes(m, q))) >= to) say(`${L(x)} is never there: it goes away before it is built`, x); }
  }
};
