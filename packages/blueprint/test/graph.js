// Every example as a graph and back, without Blueprint.
import { compare, parse } from '../../library/src/parse.js';
import { documents } from '../../examples/read.js';
import { fromText, toText } from '../src/graph.js';
import { systemPack } from '../src/pack.js';
import { layerOf } from '../src/vocabulary.js';

const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const all = documents.map(d => d.text), systems = documents.filter(d => d.kind === 'system').flatMap(d => d.changed ? [[d.name, d.text], [`${d.name}, before`, d.before]] : [[d.name, d.text]]), sorted = g => JSON.stringify([g.nodes, g.edges, g.flows]);
const whole = r => ({ ...r.graph, uses: r.uses, kinds: r.kinds });
for (const [name, text] of systems) {
  const had = parse(text, { documents: all }), first = whole(fromText(text, { documents: all })), back = toText(first).text, m = parse(back, { documents: all });
  const { changes } = compare(text, back, { documents: all });
  ok(m.errors.length === had.errors.length && !changes.length && m.notices.map(n => n.msg).join() === had.notices.map(n => n.msg).join(), `${name}: the same system comes back (${first.nodes.length} nodes, ${first.edges.length} lines, ${first.flows.length} flows)`, { errors: m.errors, changes, lines: back.split('\n').slice(0, 200).join('\n') });
  const flows = x => x.flows.filter(f => !f.doc).map(f => [f.label || f.name, f.every, f.when && [f.when.type, f.when.nth, f.when.after], f.steps.map(s => [s.kind, s.type, s.marks, s.fresh, s.by, s.pred, s.links.length])]);
  if (JSON.stringify(flows(m)) !== JSON.stringify(flows(had))) ok(false, `${name}: its flows go the same way`, [flows(had), flows(m)]);
  const byId = toText(first, { ids: true }), n = parse(byId.text, { documents: all }); if (n.errors.length !== had.errors.length || JSON.stringify(flows(n)) !== JSON.stringify(flows(had))) ok(false, `${name}: and so it does by its ids`, [n.errors, byId.text]);
  if (byId.at.length < byId.text.split('\n').length - 1) ok(false, 'every line knows what it is about');
  for (const t of [text, back, byId.text]) { const again = whole(fromText(t, { documents: all, had: first })); if (sorted(again) !== sorted(first)) ok(false, `${name}: read again, everything keeps its id`, [first, again].map(g => [g.nodes.map(x => x.id).join(' '), g.edges.map(e => e.id).join(' '), JSON.stringify(g.flows)])); }
}

// A run of a flow goes through everything it sets off, along lines that are there.
const pack = systemPack(all), run = id => {
  const r = fromText(documents.find(d => d.id === id).text, { documents: all }), kinds = Object.assign({}, ...pack.layers.map(l => l.kinds), r.kinds), graph = { ...r.graph, vocabulary: r.uses.map(layerOf) };
  return { graph, vocab: { kinds, origin: { kinds: Object.fromEntries(Object.keys(kinds).map(k => [k, r.kinds[k] ? 'vocab.own.json' : 'a library'])) } } };
};
const orders = run('orders'), [walk] = pack.simulate(orders), first = orders.graph.flows.find(f => `run.${f.id}` === walk.id);
ok(walk.steps.length > first.steps.length && walk.steps.every(s => orders.graph.edges.some(e => e.id === s.ref)), `"${walk.name}" has ${walk.steps.length} steps, and the flow itself ${first.steps.length}`);
ok(!pack.check(orders).some(i => i.severity === 'error') && pack.check({ ...orders, graph: { ...orders.graph, edges: orders.graph.edges.map((e, i) => i ? e : { ...e, props: { type: 'Nonsense' } }) } }).some(i => i.severity === 'error' && /Nonsense/.test(i.message) && i.nodeId), 'a line that carries something unknown is a mistake, and it says at which part');
