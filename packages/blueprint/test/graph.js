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
  const close = { ...graph, nodes: graph.nodes.map(n => n.id === at('Look').id ? { ...n, label: 'reader' } : n) }, said = toText(close).text; ok(said.includes('  database reader\n') && sorted(whole(fromText(said, { had: close }))) === sorted(close), 'names that differ only in a capital stay apart, and keep their ids', said);
  const odd = { ...close, nodes: close.nodes.map(n => n.label === 'Reader' ? { ...n, label: 'A, B' } : n) }; ok(toText(odd).text.includes('database look\n    called: reader'), 'a part that is called what another part goes by still goes by its id');
  const topic = whole(fromText('system A\nentity X\nserver L\n  topic Events\nserver S\nflow G every 2s\n  S -> Events: X\n')), next = 'system A\n\nentity X\n\nserver L\nserver Store\n  table events\nserver S\n  step Events\n\nflow G every 2s\n  Events -> events: X\n', moved = whole(fromText(next, { had: topic })), id = label => moved.nodes.find(n => n.label === label).id;
  ok(id('Events') === 'events' && id('events') === 'events-2' && toText(moved).text === next, 'and a new one doesn\'t take the id of the one it is nearly called like', moved.nodes);
}

// Where the code of a part is, is what Blueprint calls its reference, so its own board can show the file.
{
  const text = 'system T\n\nserver S\n  file: https://example.com/shop\n  step A\n    note: First\n    file: src/a.ts:12\n  step B\n', graph = whole(fromText(text)), at = (g, l) => g.nodes.find(n => n.label === l);
  ok(JSON.stringify([at(graph, 'S').ref, at(graph, 'A').ref, at(graph, 'B').ref]) === JSON.stringify([{ type: 'url', value: 'https://example.com/shop' }, { type: 'file', value: 'src/a.ts:12' }, undefined]) && toText(graph).text === text, 'where the code is goes into the graph and comes back', toText(graph).text);
  const more = { ...graph, nodes: graph.nodes.map(n => n.label === 'B' ? { ...n, ref: { type: 'ticket', value: 'T-1' } } : n) };
  ok(toText(more).text === text && sorted(whole(fromText(text, { had: more, all: true }))) === sorted(more), 'a ticket has no words here, and stays', at(whole(fromText(text, { had: more, all: true })), 'B'));
  const less = text.replace('    file: src/a.ts:12\n', ''); ok(!('ref' in at(whole(fromText(less, { had: graph, all: true })), 'A')) && at(whole(fromText(less, { had: graph })), 'A').ref.value === 'src/a.ts:12', 'taken out of the whole text it is gone, and a text that only left it out changes nothing');
}

// A line between two tables that nothing runs along is a reference, and not something that is sent.
{
  const text = 'system T\n\nentity A\n  b: B\nentity B\n\ntable as\ntable bs\nserver S\n\nlink as -> bs: B\nlink S -> as: A\n', graph = whole(fromText(text)), kinds = g => g.edges.map(e => `${e.id} ${e.kind}`).join(); ok(toText(graph).text === text && kinds(graph) === 'line-1 reference,line-2 message', 'a line between tables is a reference', [toText(graph).text, graph.edges]);
  const old = { ...graph, edges: graph.edges.map(e => ({ ...e, kind: 'message' })) }; ok(toText(old).text === text && kinds(whole(fromText(text, { had: old }))) === kinds(graph), 'and one that was stored as a message is still read, and keeps its id when it becomes one');
  ok(kinds(whole(fromText(text.replace('link as -> bs: B\n', '') + '\nflow F every 2s\n  as -> bs: B\n'))).includes('message') && !kinds(whole(fromText(text.replace('link as -> bs: B\n', '') + '\nflow F every 2s\n  as -> bs: B\n'))).includes('reference'), 'what a flow sends from one to another is a message');
}

// What isn't built yet stays that way.
{
  const text = 'system Plans\n\nentity X\n\nserver One\n  process Two\n    planned\nserver Three\n  note: Later\n  planned: second version\n\nflow Go every 4s\n  planned: in spring\n  Two -> Three: X\nflow Come every 5s\n  planned\n  Three -> Two: X\n', graph = whole(fromText(text)), back = toText(graph).text.replace(/\n\nflow Come/, '\nflow Come');
  ok(back === text && graph.flows[0].props.planned === 'in spring', 'what is planned comes back as planned', back);
  const at = (g, label) => g.nodes.find(n => n.label === label), says = n => `${n.status} ${n.props?.planned}`; ok(says(at(graph, 'Two')) === 'planned undefined' && says(at(graph, 'Three')) === 'planned second version' && says(at(graph, 'One')) === 'undefined undefined', 'its status says so, and its prop when', graph.nodes);
  const stepped = text.replace('\nentity X', 'steps: in spring, second version\n\nentity X').replace('  planned: in spring\n', '  planned: in spring\n  until: second version\n').replace('server One\n', 'server One\n  until: second version\n'), g2 = whole(fromText(stepped)), b2 = toText(g2).text.replace(/\n\nflow Come/, '\nflow Come'); ok(b2 === stepped && g2.nodes.find(n => n.kind === 'plan').props.steps.map(s => s.name).join() === 'in spring,second version' && g2.nodes.find(n => n.label === 'One').props.until === 'second version' && g2.flows[0].props.until === 'second version' && !compare(stepped, toText(g2, { ids: true }).text).changes.some(c => c.plan), 'so do the steps of a plan, and what goes away', b2);
  const old = { ...graph, nodes: graph.nodes.map(({ status, ...n }) => status ? { ...n, props: { planned: n.props?.planned ?? 'yes' } } : n) }; ok(toText(old).text === toText(graph).text && sorted(whole(fromText(toText(old).text, { had: old }))) === sorted(graph), 'what was stored before it had a status still is, and gets one', toText(old).text);
  const live = { ...graph, nodes: graph.nodes.map(n => n.label === 'One' ? { ...n, status: 'deprecated' } : n) }, built = whole(fromText(toText(live).text.replace('    planned\n', ''), { had: live })); ok(at(built, 'Two').status === undefined && at(built, 'One').status === 'deprecated', 'once it is built it has none, and another status stays', built.nodes);
}

// The same for a type and for one of its fields.
{
  const text = 'system Plans\n\nentity X\n  planned second version\n  id: id\nentity Y\n  planned\nmessage Z\n  x: X\n    planned: in spring\n  n: int\n    planned\n\nserver S\n', graph = whole(fromText(text)), at = id => graph.nodes.find(n => n.id === id);
  ok(toText(graph).text === text && at('X').status === 'planned' && at('X').props.planned === 'second version' && at('Y').status === 'planned' && !at('Y').props && at('Z').props.fields.map(f => f.planned).join() === 'in spring,yes', 'planned types and fields come back as planned', [toText(graph).text, graph.nodes]);
  const cards = ['entity', 'message', 'event'].map(k => systemPack(all).layers[0].kinds[k]); ok(cards.every(k => k.display.list.planned === 'planned' && k.props.fields.item.planned), 'the card of a type says which of its fields are');
  const built = whole(fromText(text.replace('  planned second version\n', '').replace('    planned: in spring\n', ''), { had: graph })).nodes; ok(built.find(n => n.id === 'X').status === undefined && !('planned' in built.find(n => n.id === 'Z').props.fields[0]), 'and once they are built nothing says so');
}

// One of a part for each of a type.
{
  const text = 'system Each\n\nentity Order\n\nserver S\n  copies: one for each Order\nserver T\n  copies: 3\n', graph = whole(fromText(text)), p = l => graph.nodes.find(n => n.label === l).props; ok(toText(graph).text === text && p('S').each === 'Order' && p('S').copies === undefined && p('T').copies === 3, 'one for each of a type comes back', [toText(graph).text, graph.nodes]);
}

// A part that works like another.
{
  const text = 'system Like\n\nserver An agent\n  repeat: safe\n  queue Inbox\nserver Builder\n  like: An agent\n', graph = whole(fromText(text)), p = l => graph.nodes.find(n => n.label === l); ok(toText(graph).text === text && p('Builder').props.like === p('An agent').id && !('repeat' in p('Builder').props), 'works like another comes back, and nothing it has from there', [toText(graph).text, graph.nodes]);
}

// What a part keeps of its contract.
{
  const text = 'system Lacks\n\ncontract Host\n  run: text\n  sleep: text\n\nshape tiny\n  is: Host\n    run: missing\n  box 9 9 9\n\nserver S\n  is: Host\n    sleep: missing\n    run: in part, no folders\ntiny T\n', graph = whole(fromText(text)), p = l => graph.nodes.find(n => n.label === l).props; ok(toText(graph).text === text && p('S').promise.map(k => `${k.name} ${k.how} ${k.why}`).join() === 'sleep missing undefined,run in part no folders' && !p('T'), 'what it lacks of a contract comes back, and its kind\'s own stays with the kind', [toText(graph).text, graph.nodes]);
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
  const D = id => documents.find(d => d.id === id).text, into = t => { const [a, ...b] = t.trimEnd().split('\n'); return `\nwith ${a}\n${b.map(l => l ? '  ' + l : '').join('\n')}\n`; }, text = D('lockers-on-cell').replace('does: Doors\n', 'does: Doors, Letters to send\n') + into(D('locker-words')) + into(D('lockers')), few = documents.filter(d => d.kind === 'library' && d.id !== 'locker-words').map(d => d.text), r = fromText(text, { documents: few }), graph = whole(r);
  ok(!compare(text, toText(graph).text, { documents: few }).changes.length && graph.nodes.find(n => n.label === 'Parcel lockers').props.design && graph.nodes.find(n => n.label === 'Records').props.does === 'Doors, Letters to send', 'a design and who does what in it come back', toText(graph).text.slice(0, 900));
  const pack = systemPack(few), kinds = Object.assign({}, ...pack.layers.map(l => l.kinds), r.kinds), said = pack.queries.design.run({ graph: { ...r.graph, vocabulary: ['@system-models/base', ...r.uses.map(layerOf)] }, vocab: { kinds, origin: { kinds: {} } } }, []);
  ok(/\nLetters to send: by Records, Letter queue\. Lost: what is given up on goes to Undelivered\. Different: keeps what nobody has taken for 1 day\. Here it keeps what nobody has taken for as long as it takes\n/.test(said) && /\nUndelivered: nothing does it\n/.test(said), 'and the query says what was lost', said);
}

// What people write about a part may name an issue.
{
  const text = 'system Notes\n\nserver S\n  note: Waits for #12 and then goes\n', graph = whole(fromText(text)); ok(graph.nodes.find(n => n.label === 'S').summary === 'Waits for #12 and then goes' && toText(graph).text === text, 'a note with a number after # comes back whole', toText(graph).text);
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
  const { rename } = pack.commands, named = rename.run(next, { from: 'Order', to: 'Sale' }); ok(ids(named.graph) === ids(one.graph) && /entity Sale/.test(named.graph.nodes[1].props.text), 'a new name for a type in the copy goes into the copy');
  const far = rename.run(shop, { from: 'Place', to: 'Buy' }); ok(ids(far.graph) === 'types,Order,Buy,s,t' && far.graph.edges[0].props.type === 'Buy' && far.graph.edges[0].id === shop.graph.edges[0].id && !pack.check(input(far, far.kinds, far.graph)).length, 'a type gets another name wherever it is used, and the rest keeps its ids', far.graph);
  const no = given => { try { rename.run(shop, given); return ''; } catch (e) { return e.message; } }; ok(/already a type called Order/.test(no({ from: 'Place', to: 'Order' })) && /is called Nothing/.test(no({ from: 'Nothing', to: 'X' })) && /can't be its name/.test(no({ from: 'Place', to: 'two words' })), 'unless the name is taken or can\'t be one', [no({ from: 'Place', to: 'Order' }), no({ from: 'Place', to: 'two words' })]);
  ok(pack.check({ ...shop, graph: { ...shop.graph, nodes: shop.graph.nodes.map(n => n.id === 'Order' ? { ...n, label: 'Sale' } : n) } }).some(i => i.severity === 'error' && i.nodeId === 'Order' && /rename/.test(i.message)), 'a type that is only shown as something else is a mistake');
  let why = ''; try { bring.run(shop, { text: lib.replace('  id: id', '  n: int') }); } catch (e) { why = e.message; } ok(/Order already comes from Shared types/.test(why), 'types that say something else are not thrown away', why);
}
// Groups of types are shelves in the shelf of all types.
{
  const input = r => { const k = Object.assign({}, ...pack.layers.map(l => l.kinds), r.kinds); return { graph: { ...r.graph, vocabulary: ['@system-models/base'] }, vocab: { kinds: k, origin: { kinds: {} } } }; }, tell = g => g.nodes.filter(n => n.kind === 'shelf').map(s => `${s.label}: ${g.nodes.filter(n => n.parent === s.id).map(n => n.id).join(' ')}`).join('; ');
  const text = 'system B\n\ngroups:\n  Orders: Order, Place\n  Kitchen: Cake\n\nentity Order\n  id: id\nentity Cake\nentity Oven\nmessage Place\n  order: Order\n\nserver S\nserver T\n\nflow G every 2s\n  S -> T: Place\n', r = fromText(text), { group } = pack.commands;
  ok(toText(r.graph).text === text && tell(r.graph) === 'Types and contracts: types.orders types.kitchen Oven; Orders: Order Place; Kitchen: Cake' && !pack.check(input(r)).length, 'groups of types are shelves, and come back as groups', [toText(r.graph).text, tell(r.graph), pack.check(input(r))]);
  const moved = group.run(input(r), { name: 'Kitchen', types: ['Oven', 'Order'] }), made = group.run(input(moved), { name: 'New: one', types: ['Cake'] }), out = group.run(input(made), { types: ['Cake', 'Oven', 'Order'] });
  ok(tell(moved.graph) === 'Types and contracts: types.orders types.kitchen; Orders: Place; Kitchen: Order Cake Oven' && tell(made.graph).endsWith('New one: Cake') && made.graph.nodes.some(n => n.id === 'types.new-one') && tell(out.graph) === 'Types and contracts: types.orders Order Cake Oven; Orders: Place' && moved.graph.edges[0].id === r.graph.edges[0].id, 'a command puts types in a group and takes them out again', [moved, made, out].map(x => tell(x.graph)));
  let why = ''; try { group.run(input(r), { name: 'X', types: ['Nobody'] }); } catch (e) { why = e.message; } ok(why === 'no type called Nobody', 'only types that are there', why);
  const lib = 'library Words\nentity Money\n', far = 'system C\nuse Words\n\ngroups:\n  Pay: Bill, Money\n\nentity Bill\n  sum: Money\n\nserver S\n\nwith library Words\n  entity Money\n', f = fromText(far); ok(toText(f.graph).text === far && f.graph.nodes.find(n => n.label === 'Pay').props.more === 'Money', 'one that comes from a document it carries can be in a group too', toText(f.graph).text);
  const many = `system D\n\n${[...'ABCDEFGHIJKL'].map(c => `entity E${c}`).join('\n')}\n${[...'ABCDEFGHIJKL'].map(c => `message M${c}`).join('\n')}\n\nserver S\n`, d = fromText(many), flat = { ...d, graph: { ...d.graph, nodes: d.graph.nodes.filter(n => !n.id.startsWith('sorted.')).map(n => n.parent?.startsWith('sorted.') ? { ...n, parent: 'types' } : n) } };
  ok(toText(d.graph).text === many && /^Types and contracts: sorted.entities sorted.messages; Entities: EA .*; Messages: MA /.test(tell(d.graph)) && tell(group.run(input(flat), {}).graph) === tell(d.graph), 'many that nobody grouped stand apart by what they are, and the text says nothing of it', [toText(d.graph).text, tell(d.graph)]);
}
const orders = run('orders'), [walk] = pack.simulate(orders), first = orders.graph.flows.find(f => `run.${f.id}` === walk.id);
ok(walk.steps.length > first.steps.length && walk.steps.every(s => orders.graph.edges.some(e => e.id === s.ref)), `"${walk.name}" has ${walk.steps.length} steps, and the flow itself ${first.steps.length}`);
ok(!pack.check(orders).some(i => i.severity === 'error') && pack.check({ ...orders, graph: { ...orders.graph, edges: orders.graph.edges.map((e, i) => i ? e : { ...e, props: { type: 'Nonsense' } }) } }).some(i => i.severity === 'error' && /Nonsense/.test(i.message) && i.nodeId), 'a line that carries something unknown is a mistake, and it says at which part');
