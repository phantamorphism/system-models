// The type in the real server, on Blueprint: what an agent does with it over its tools. "npm run blueprint -- --check".
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { compare, parse } from '../../library/src/parse.js';
import { documents } from '../../examples/read.js';
import { puts } from '../../artifact/test/put.mjs';

const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x, null, 1)); throw new Error(s); } console.log('ok', s); };
const all = documents.map(d => d.text), START = `system Bakery
use Cloudflare

shape oven
  tag: Oven
  like: queue
  box 70 40 30
entity Bread as page
  id: id
message Order
  bread: Bread

person Guest
cfworker Counter
oven The oven
database Shelf

flow Order every 6s
  Guest -> Counter: Order
  Counter -> The oven: Order
flow Bake when The oven gets Order
  The oven -> Shelf: Bread
`;

export async function run({ client, base, dir }) {
  const { contentOf } = await import('../dist/core.js'), mia = { id: 'mia', name: 'Mia' }, as = (agent, name) => client.as({ agent, name, for: mia, session: agent }, { share: 'edit', max: 'manage' }), a = as('one', 'One'), b = as('two', 'Two');
  const good = async (who, name, input) => { const r = await who.call(name, input); if (!r.ok) ok(false, `${name} works`, r); return r.text; }, bad = async (name, input, words, what) => { const r = await a.call(name, input); ok(!r.ok && words.test(r.text), what, r); };
  const ask = (artifact, q, ...words) => good(b, 'artifact_systemmodel_query', { artifact, ask: q, words }), graph = async name => JSON.parse((await good(b, 'artifact_read', { artifact: name })).replace(/\n#! .*/g, '')), text = async name => (await ask(name, 'text')).replace(/\n#! .*/g, '');
  const edit = (artifact, ...ops) => good(a, 'artifact_systemmodel_edit', { artifact, ops });

  // Every example, created from its description, is the same system when it is read as one again.
  const systems = documents.filter(d => d.kind === 'system');
  await Promise.all(systems.map(d => good(a, 'artifact_create', { artifact: `ex-${d.id}`, type: 'systemmodel', title: d.name, content: contentOf(d.text) })));
  for (const d of systems) {
    const back = await text(`ex-${d.id}`), at = back.indexOf('system '), { changes } = compare(d.text, back.slice(at), { documents: all }), said = parse(d.text, { documents: all }).notices.length, issues = await ask(`ex-${d.id}`, 'issues');
    ok(!changes.length && (issues.match(/worth-a-look/g) || []).length === said, `${d.name}: in the server and back, with the ${said} things that are worth a look`, { changes, issues, back });
  }

  await puts({ client, base, start: '../../blueprint/example/start.js', unread: 'refused' });

  await good(a, 'artifact_create', { artifact: 'bakery', type: 'systemmodel', title: 'Bakery' });
  await bad('artifact_systemmodel_describe', { artifact: 'bakery', text: START.replace('Counter -> The oven', 'Counter -> The owen') }, /line 20.*owen/s, 'a description with a mistake changes nothing, and says where it is');
  await good(a, 'artifact_systemmodel_describe', { artifact: 'bakery', text: START });
  let g = await graph('bakery'); const line = g.edges.find(e => e.to === 'shelf');
  ok(g.nodes.some(n => n.id === 'the-oven' && n.kind === 'oven') && line.props.type === 'Bread' && !compare(START, await text('bakery'), { documents: all }).changes.length, 'a system from a description, with a kind of its own and one from a library', g);
  await good(a, 'artifact_systemmodel_describe', { artifact: 'bakery', text: START.replace('person Guest', 'person Guest\n  note: Hungry').replace(/database Shelf/, 'database Shelf\n  copies: 2') });
  g = await graph('bakery'); ok(g.edges.find(e => e.to === 'shelf').id === line.id && g.nodes.find(n => n.id === 'shelf').props.copies === 2, 'described again, what is still there keeps its id');

  await good(a, 'artifact_systemmodel_describe', { artifact: 'bakery', text: (await text('bakery')).replace('  id: id\n', '  planned in May\n  id: id\n').replace('  bread: Bread\n', '  bread: Bread\n    planned\n') }); ok(/entity Bread as page\n {2}planned in May\n {2}id: id\n/.test(await text('bakery')) && / {2}bread: Bread\n {4}planned\n/.test(await text('bakery')), 'a type and a field that aren\'t built yet', await text('bakery'));
  await edit('bakery', { op: 'updateNode', id: 'shelf', set: { props: { ...(await graph('bakery')).nodes.find(n => n.id === 'shelf').props, copies: null, each: 'Bread' } } }); ok(/database Shelf\n {2}copies: one for each Bread\n/.test(await text('bakery')), 'one of a part for each of a type', await text('bakery'));
  await edit('bakery', { op: 'addNode', node: { id: 'till', kind: 'server', label: 'Till', props: { like: 'counter' } } }); ok(/server Till\n {2}like: Counter\n/.test(await text('bakery')), 'a part that works like another', await text('bakery'));
  await good(a, 'artifact_systemmodel_describe', { artifact: 'bakery', text: (await text('bakery')).replace('server Till\n', 'server Till\n  is: Seller\n    refund: in part, same day\n    sell: kept\n').replace('\nperson Guest', '\ncontract Seller\n  sell: Order\n  refund: Order\n\nperson Guest') }); ok(/ {2}is: Seller\n {4}refund: in part, same day\n {4}sell: kept\n/.test(await text('bakery')), 'what a part keeps of its contract', await text('bakery'));
  await edit('bakery', { op: 'updateNode', id: 'counter', set: { label: 'Front desk' } }); ok(/cfworker Front desk/.test(await text('bakery')) && /Guest -> Front desk: Order/.test(await text('bakery')), 'one word gives a part another name, everywhere');
  await edit('bakery', { op: 'updateNode', id: 'counter', set: { label: 'Order' } }); ok(/cfworker Order\n/.test(await text('bakery')) && /Guest -> Order: Order/.test(await text('bakery')), 'also the name of the message that it gets'); await edit('bakery', { op: 'updateNode', id: 'counter', set: { label: 'Front desk' } });
  await bad('artifact_systemmodel_edit', { artifact: 'bakery', ops: [{ op: 'addEdge', edge: { from: 'shelf', to: 'guest', kind: 'message', props: { type: 'Bred' } } }] }, /Bred/, 'a line that carries something unknown is refused');
  await edit('bakery', { op: 'addNode', node: { id: 'bin', kind: 'bucket', label: 'Bin' } }, { op: 'addEdge', edge: { from: 'shelf', to: 'bin', kind: 'message', props: { type: 'Bread' } } }); ok(/link Shelf -> Bin: Bread/.test(await text('bakery')), 'a line that no flow runs along is there too');
  await good(a, 'artifact_systemmodel_kind', { artifact: 'bakery', name: 'basket', lines: 'tag: Basket\nlike: queue\ncylinder 20 30' }); await edit('bakery', { op: 'addNode', node: { id: 'basket', kind: 'basket', label: 'Basket' } }); ok(/shape basket\n {2}tag: Basket/.test(await text('bakery')), 'a kind of its own, defined on its own');
  const lib = 'library Bakery words\nentity Cake as box\n  name: text\nshape cakestand\n  cylinder 20 10\n'; await good(a, 'artifact_systemmodel_bring', { artifact: 'bakery', text: lib }); await edit('bakery', { op: 'addNode', node: { id: 'stand', kind: 'cakestand', label: 'Cake stand' } }, { op: 'addEdge', edge: { from: 'shelf', to: 'stand', kind: 'message', props: { type: 'Cake' } } });
  ok(/use .*Bakery words\n/.test(await text('bakery')) && /link Shelf -> Cake stand: Cake/.test(await text('bakery')) && /\nwith library Bakery words\n {2}entity Cake as box\n/.test(await text('bakery')), 'a library that is brought in, with a type and a kind from it', await text('bakery'));
  await good(a, 'artifact_systemmodel_bring', { artifact: 'bakery', text: lib.replace('name: text', 'name: text\n  price: money') }); ok(/price: money/.test(await text('bakery')), 'and brought up to date');
  await good(a, 'artifact_systemmodel_group', { artifact: 'bakery', name: 'Baking', types: ['Bread', 'Cake'] }); g = await graph('bakery'); const baking = g.nodes.find(n => n.label === 'Baking');
  ok(baking?.parent === 'types' && g.nodes.find(n => n.id === 'Bread').parent === baking.id && g.edges.find(e => e.to === 'shelf').id === line.id && /\ngroups:\n {2}Baking: Bread, Cake\n/.test(await text('bakery')), 'types in a group, one of them from the library, and what uses them stays', await text('bakery'));
  await good(a, 'artifact_systemmodel_rename', { artifact: 'bakery', from: 'Bread', to: 'Loaf' }); g = await graph('bakery'); ok(g.nodes.some(n => n.id === 'Loaf') && !/Bread/.test(await text('bakery')) && g.edges.find(e => e.to === 'shelf').id === line.id, 'a type gets another name everywhere', await text('bakery'));
  await bad('artifact_systemmodel_edit', { artifact: 'bakery', ops: [{ op: 'updateNode', id: 'Loaf', set: { label: 'Roll' } }] }, /rename/, 'and not by its label alone');
  await bad('artifact_systemmodel_kind', { artifact: 'bakery', name: 'pan', lines: 'boks 10 10 10' }, /boks|line/i, 'and one that can\'t be drawn is refused');

  const run = await ask('ex-orders', 'run', '120'); ok(/took in \d+/.test(run), 'acted out, it says what each part went through', run); console.log(run.split('\n').slice(0, 6).join('\n'));

  // Text, as somebody types it in the viewer, while an agent changes the same system.
  const { Browser, until } = await import(pathToFileURL(path.join(dir, 'test/e2e/browser.mjs'))), browser = new Browser(); await browser.open(await client.link(mia, { document: 'bakery', seconds: 600 }));
  const frame = await until(() => browser.pages.find(p => p.url.pathname.startsWith('/frame/') && p.window.document.querySelector('[data-view=text]')), 'the frame'), $ = s => frame.window.document.querySelector(s); $('[data-view=text]').click();
  const area = await until(() => $('.typed textarea'), 'the text'), type = v => { area.value = v; area.oninput(); }; ok(area.value === await text('bakery') && !area.readOnly, 'the viewer shows the text that the server has', [area.value, await text('bakery')]);
  type(area.value.replace('person Guest', '# who comes\nperson Guest')); await edit('bakery', { op: 'updateNode', id: 'shelf', set: { summary: 'By the door' } }); await until(() => area.value.includes('note: By the door'), 'the change of an agent'); ok(area.value.includes('# who comes\nperson Guest'), 'what an agent changes goes in around what somebody types');
  type(area.value.replace('person Guest\n  note: Hungry', 'person Guest\n  note: Very hungry')); area.onblur(); await until(async () => /note: Very hungry/.test(await text('bakery')), 'the words to arrive'); ok(/note: By the door/.test(await text('bakery')) && area.value.includes('# who comes') && /a comment is left out/.test($('.says').textContent), 'what is typed arrives, and a comment is said not to be kept', $('.says').textContent);
  type(area.value + 'What?\n'); area.onblur(); await until(() => /Not saved yet/.test($('.says').textContent), 'the mistake'); ok(!/What\?/.test(await text('bakery')), 'a mistake is pointed out, and isn\'t sent');
  const last = (await client.changes('bakery')).at(-1); ok(last.name === 'Mia' && !browser.blocked.length && !browser.errors.length, 'in the name of whoever typed it, with nothing blocked and no errors', [last.name, browser.blocked, browser.errors]); browser.close();

  await good(a, 'artifact_read', { artifact: 'bakery' }); await good(a, 'artifact_fork', { artifact: 'bakery', draft: 'two' }); await edit('bakery@two', { op: 'updateNode', id: 'guest', set: { label: 'Customer' } });
  await good(a, 'artifact_merge', { artifact: 'bakery@two', commit: true }); ok(/person Customer/.test(await text('bakery')), 'a draft, merged');
}
