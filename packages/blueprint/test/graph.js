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

// A part and what it is sent may share a name: a type's id is its name, and the part gets another id beside it.
{
  const text = 'system Shared names\n\nentity Look\n  id: id\nmessage Record\n  look: Look\n\nservice Record\n  step Add\n  database Look\nworker Reader\n\nflow Keep every 4s\n  Reader -> Record: Record\n  Add -> Look: Look\n';
  const graph = whole(fromText(text)), back = toText(graph).text, at = name => graph.nodes.find(n => n.label === name && n.kind !== 'message' && n.kind !== 'entity');
  ok(back === text && !compare(text, back).changes.length && at('Record').id !== 'Record' && graph.nodes.some(n => n.id === 'Record' && n.kind === 'message'), 'a part with the name of a message, and one with the name of an entity, come back as themselves', back);
  // What was stored before this was mended has the same ids, and was written out with `called`. Both are read into it.
  const old = text.replace('service Record\n', 'service record\n  called: Record\n').replace('-> Record: Record', '-> record: Record'); for (const t of [old, back, toText(graph, { ids: true }).text]) if (sorted(whole(fromText(t, { had: graph }))) !== sorted(graph)) ok(false, 'and keep their ids', t);
  ok(toText({ ...graph, nodes: graph.nodes.map(n => n.id === at('Look').id ? { ...n, label: 'reader' } : n) }).text.includes('database look\n    called: reader'), 'a part that is called what another part goes by still goes by its id');
}

// What isn't built yet stays that way.
{
  const text = 'system Plans\n\nentity X\n\nserver One\n  process Two\n    planned\nserver Three\n  note: Later\n  planned: second version\n\nflow Go every 4s\n  planned: in spring\n  Two -> Three: X\nflow Come every 5s\n  planned\n  Three -> Two: X\n', graph = whole(fromText(text)), back = toText(graph).text.replace(/\n\nflow Come/, '\nflow Come');
  ok(back === text && graph.flows[0].props.planned === 'in spring' && graph.nodes.find(n => n.label === 'Two').props.planned === 'yes', 'what is planned comes back as planned', back);
}

// A run of a flow goes through everything it sets off, along lines that are there.
const pack = systemPack(all), run = id => {
  const r = fromText(documents.find(d => d.id === id).text, { documents: all }), kinds = Object.assign({}, ...pack.layers.map(l => l.kinds), r.kinds), graph = { ...r.graph, vocabulary: r.uses.map(layerOf) };
  return { graph, vocab: { kinds, origin: { kinds: Object.fromEntries(Object.keys(kinds).map(k => [k, r.kinds[k] ? 'vocab.own.json' : 'a library'])) } } };
};
const orders = run('orders'), [walk] = pack.simulate(orders), first = orders.graph.flows.find(f => `run.${f.id}` === walk.id);
ok(walk.steps.length > first.steps.length && walk.steps.every(s => orders.graph.edges.some(e => e.id === s.ref)), `"${walk.name}" has ${walk.steps.length} steps, and the flow itself ${first.steps.length}`);
ok(!pack.check(orders).some(i => i.severity === 'error') && pack.check({ ...orders, graph: { ...orders.graph, edges: orders.graph.edges.map((e, i) => i ? e : { ...e, props: { type: 'Nonsense' } }) } }).some(i => i.severity === 'error' && /Nonsense/.test(i.message) && i.nodeId), 'a line that carries something unknown is a mistake, and it says at which part');
