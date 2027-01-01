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
  ok(back === text && graph.flows[0].props.planned === 'in spring', 'what is planned comes back as planned', back);
  const at = (g, label) => g.nodes.find(n => n.label === label), says = n => `${n.status} ${n.props?.planned}`; ok(says(at(graph, 'Two')) === 'planned undefined' && says(at(graph, 'Three')) === 'planned second version' && says(at(graph, 'One')) === 'undefined undefined', 'its status says so, and its prop when', graph.nodes);
  const old = { ...graph, nodes: graph.nodes.map(({ status, ...n }) => status ? { ...n, props: { planned: n.props?.planned ?? 'yes' } } : n) }; ok(toText(old).text === toText(graph).text && sorted(whole(fromText(toText(old).text, { had: old }))) === sorted(graph), 'what was stored before it had a status still is, and gets one', toText(old).text);
  const live = { ...graph, nodes: graph.nodes.map(n => n.label === 'One' ? { ...n, status: 'deprecated' } : n) }, built = whole(fromText(toText(live).text.replace('    planned\n', ''), { had: live })); ok(at(built, 'Two').status === undefined && at(built, 'One').status === 'deprecated', 'once it is built it has none, and another status stays', built.nodes);
}

// Text that names a type says so, which is what Blueprint answers "what depends on this" from. And flows say what starts them.
{
  const { kinds, edgeKinds, flow } = systemPack(all).layers[0], named = [kinds.entity.props.fields.item.type, edgeKinds.message.props.type, flow.props.gets, kinds.server.props.takes]; ok(named.every(p => p.names.join() === 'entity,message,event') && kinds.server.props.is.names.join() === 'contract' && !kinds.entity.props.fields.item.name.names, 'what names a type is known to');
  ok(flow.label.every(p => flow.props[p.prop]) && flow.stepProps[flow.alternative].type === 'boolean', 'and what starts a flow can be said');
}

// What a type means is its summary.
{
  const text = 'system Means\n\nentity Photo\n  about One picture\n  id: id\nmessage Send\n\nserver S\n', graph = whole(fromText(text)); ok(toText(graph).text === text && graph.nodes.find(n => n.id === 'Photo').summary === 'One picture', 'what a type means comes back', toText(graph).text);
  ok(whole(fromText(text.replace('  about One picture\n', ''), { had: graph })).nodes.find(n => n.id === 'Photo').summary === 'One picture', 'and stays when a description leaves it out');
}

// A document that travels with a system is one node, with its text as it is.
{
  const text = 'system Shop\nuse Cloudflare, Shared types\n\nserver S\n  hopper H\nserver T\nserver P\n  from: Design\n\nflow Go every 2s\n  S -> T: Place\n\nwith library Shared types\n  entity Order as page   # one thing\n    id: id\n\n  message Place\n    order: Order\n  shape hopper\n    tag: HOP\n    box 30 30 30\n\nwith system Design\n  server Deep\n    process Inner\n', r = fromText(text, { documents: all }), graph = whole(r);
  ok(toText(graph).text === text && r.uses.join() === 'Cloudflare' && graph.nodes.filter(n => n.kind === 'document').map(n => n.id).join() === 'document.shared-types,document.design' && r.kinds.hopper.traits.carried === 'Shared types', 'documents that travel with a system come back as they were', [toText(graph).text, r.uses]);
  if (sorted(whole(fromText(toText(graph, { ids: true }).text, { documents: all, had: graph }))) !== sorted(graph)) ok(false, 'and keep their ids');
}

// A design, and what carries it out.
{
  const D = id => documents.find(d => d.id === id).text, into = t => { const [a, ...b] = t.trimEnd().split('\n'); return `\nwith ${a}\n${b.map(l => l ? '  ' + l : '').join('\n')}\n`; }, text = D('lockers-on-cell') + into(D('locker-words')) + into(D('lockers')), few = documents.filter(d => d.kind === 'library' && d.id !== 'locker-words').map(d => d.text), r = fromText(text, { documents: few }), graph = whole(r);
  ok(!compare(text, toText(graph).text, { documents: few }).changes.length && graph.nodes.find(n => n.label === 'Parcel lockers').props.design && graph.nodes.find(n => n.label === 'Records').props.does === 'Doors, Letters to send', 'a design and who does what in it come back', toText(graph).text.slice(0, 900));
  const pack = systemPack(few), kinds = Object.assign({}, ...pack.layers.map(l => l.kinds), r.kinds), said = pack.queries.design.run({ graph: { ...r.graph, vocabulary: ['@system-models/base', ...r.uses.map(layerOf)] }, vocab: { kinds, origin: { kinds: {} } } }, []);
  ok(/\nLetters to send: by Records, Send again\. Lost: keeps what nobody has taken for 1 day; .*\. Different: tries again 3 times\. Here it tries again 6 times\n/.test(said) && /\nUndelivered: nothing does it\n/.test(said), 'and the query says what was lost', said);
}

// A run of a flow goes through everything it sets off, along lines that are there.
const pack = systemPack(all), run = id => {
  const r = fromText(documents.find(d => d.id === id).text, { documents: all }), kinds = Object.assign({}, ...pack.layers.map(l => l.kinds), r.kinds), graph = { ...r.graph, vocabulary: r.uses.map(layerOf) };
  return { graph, vocab: { kinds, origin: { kinds: Object.fromEntries(Object.keys(kinds).map(k => [k, r.kinds[k] ? 'vocab.own.json' : 'a library'])) } } };
};
{
  const input = (r, kinds = r.kinds, graph = { ...r.graph, vocabulary: ['@system-models/base'] }) => { const k = Object.assign({}, ...pack.layers.map(l => l.kinds), kinds); return { graph, vocab: { kinds: k, origin: { kinds: Object.fromEntries(Object.keys(k).map(x => [x, kinds[x] ? 'vocab.own.json' : 'a library'])) } } }; }, { bring } = pack.commands;
  const shop = input(fromText('system B\n\nentity Order\n  id: id\nmessage Place\n  order: Order\n\nserver S\nserver T\n\nflow G every 2s\n  S -> T: Place\n')), lib = 'library Shared types\nentity Order\n  id: id\nmessage Place\n  order: Order\nshape hopper\n  box 9 9 9\n';
  const one = bring.run(shop, { text: lib }), next = input(one, one.kinds, one.graph), ids = g => g.nodes.map(n => n.id).join(); ok(ids(one.graph) === 'types,document.shared-types,s,t' && one.graph.edges[0].id === shop.graph.edges[0].id && !pack.check(next).length, 'a library that is brought in takes the place of the same types here', [ids(one.graph), pack.check(next)]);
  const two = bring.run(next, { text: lib.replace('hopper', 'hod').replace('  id: id', '  id: id\n  n: int') }); ok(ids(two.graph) === ids(one.graph) && Object.keys(two.kinds).join() === 'hod' && /n: int/.test(two.graph.nodes[1].props.text), 'and a newer one the place of the copy', [ids(two.graph), Object.keys(two.kinds)]);
  let why = ''; try { bring.run(shop, { text: lib.replace('  id: id', '  n: int') }); } catch (e) { why = e.message; } ok(/Order already comes from Shared types/.test(why), 'types that say something else are not thrown away', why);
}
const orders = run('orders'), [walk] = pack.simulate(orders), first = orders.graph.flows.find(f => `run.${f.id}` === walk.id);
ok(walk.steps.length > first.steps.length && walk.steps.every(s => orders.graph.edges.some(e => e.id === s.ref)), `"${walk.name}" has ${walk.steps.length} steps, and the flow itself ${first.steps.length}`);
ok(!pack.check(orders).some(i => i.severity === 'error') && pack.check({ ...orders, graph: { ...orders.graph, edges: orders.graph.edges.map((e, i) => i ? e : { ...e, props: { type: 'Nonsense' } }) } }).some(i => i.severity === 'error' && /Nonsense/.test(i.message) && i.nodeId), 'a line that carries something unknown is a mistake, and it says at which part');
