// Renames everything that every example and library describes, one at a time, and lets the parser say whether anything came apart.
const { SV } = require('../../library/src/core.js'), { documents } = require('../../examples/read.js'), { read } = require('../src/lines.js'), { names, rename } = require('../src/names.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const TAIL = 'Zqx', apply = (items, r) => items.map(x => '\n'.repeat(+(x.gap || 0)) + x.at + (r.texts.get(x) ?? x.text)).join('\n') + '\n';
/** What a text says, without the lines it says it on. */
const says = (text, docs) => { const m = SV.parse(text, { docs }); return JSON.stringify([m.name, m.errors.map(e => e.msg), [...m.nodes.values()].map(({ line, shape, nature, ...x }) => [x, nature]), [...m.types.values()].map(({ line, drawn, ...x }) => x), m.links, m.flows, m.ties.map(({ line, ...t }) => t), [...m.contracts], [...m.shapes.values()].map(s => [s.name, s.like, s.in, s.is, s.nature, s.parts.map(p => p.icon)]), [...m.looks.keys()], [...m.icons.keys()], m.notices.filter(n => !n.design)], (k, v) => k === 'line' || k === 'fromLine' ? undefined : v instanceof Set ? [...v] : v); };

const count = {}; let slow = 0;
for (const d of documents) {
  const docs = new Map(documents.map(x => [x.name, { kind: x.kind, text: x.text }])), was = says(d.text, docs), own = read(d.text).items.flatMap(node => names(node).filter(n => n.own).map(n => ({ ...n, node })));
  const short = d.kind === 'library' && own.length > 60 ? own.filter((_, i) => i % 7 === 0) : own; // the large libraries hold hundreds of the same kind
  for (const n of short) {
    if (n.sort === 'kind' && SV.forms[n.name]) continue; // it stands in for a built-in kind, and is one only by its name
    const twins = own.filter(o => o.sort === n.sort && o.name === n.name).length > 1, from = twins ? `${n.node.home.name}/${n.name}` : n.name, { items } = read(d.text);
    const r = rename(items, from, n.name + TAIL, n.sort); if (r.why) ok(false, `${d.id}: ${n.sort} ${from} can be renamed`, r.why);
    const now = apply(items, r); docs.set(n.sort === 'system' ? n.name + TAIL : d.name, { kind: d.kind, text: now });
    const t = performance.now(), back = says(now, docs).replaceAll(TAIL, ''); slow = Math.max(slow, performance.now() - t); docs.set(d.name, { kind: d.kind, text: d.text });
    // An interface is a contract under the same name, and a part named like something else keeps its colour and place, so all of it has to be equal.
    if (back !== was) { let i = 0; while (back[i] === was[i]) i++; ok(false, `${d.id}: after renaming the ${n.sort} ${from} it says the same`, [was.slice(i - 90, i + 90), back.slice(i - 90, i + 90)]); }
    count[n.sort] = (count[n.sort] || 0) + 1;
  }
}
ok(true, `whatever is renamed, the text still says the same: ${Object.entries(count).map(([k, n]) => `${n} ${k}`).join(', ')}`);

const on = (text, ...a) => { const { items } = read(text), r = rename(items, ...a); return r.why ? r : { ...r, text: apply(items, r) }; };
const each = on('system A\nentity Order\nserver S\n  copies: one for each Order\n', 'Order', 'Sale', 'type'); ok(each.text.includes('copies: one for each Sale\n'), 'one for each of a type follows its name', each);
const same = on('system A\nserver An agent\nserver S\n  like: An agent\n', 'An agent', 'A helper', 'part'); ok(same.text.includes('  like: A helper\n'), 'what a part works like follows its name', same);
const lacks = on('system A\nentity missing\ncontract C\n  takes: int\nserver S\n  is: C\n    takes: missing\n', 'missing', 'gone', 'type'); ok(lacks.text.includes('    takes: missing\n'), 'and what is missing of a contract is no name', lacks);
const plan = on('system A\nentity Order\n  x: Order\n    planned: Order of May\n  planned: Order\n', 'Order', 'Sale', 'type'); ok(plan.text === 'system A\nentity Sale\n  x: Sale\n    planned: Order of May\n  planned: Sale\n', 'when a field will be built names no type', plan);
const TEXT = `system Shop
entity Order as page
  id: id
message PlaceOrder
  order: Order[]
server Order
  actor Desk
    note: Takes each Order once
    dead letters: Order # Order goes here
flow Buy every 3s
  Order or Desk -> Desk: new Order +ink
`;
ok(on(TEXT, 'Order', 'Sale').why === 'sorts', 'a name that means two things is not guessed');
const type = on(TEXT, 'Order', 'Sale', 'type');
ok(type.text.includes('entity Sale as page') && type.text.includes('order: Sale[]') && type.text.includes('server Order\n') && type.text.includes('Order or Desk -> Desk: new Sale +ink'), 'said which, only that one changes', type.text);
const part = on(TEXT, 'Order', 'Till', 'part');
ok(part.text.includes('server Till') && part.text.includes('dead letters: Till # Order goes here') && part.text.includes('Till or Desk -> Desk: new Order +ink') && part.text.includes('entity Order as page'), 'and the part without the type', part.text);
ok(part.words.map(x => x.line).join() === '8,9', 'sentences and comments stay, and are pointed out', part.words.map(x => x.text));
ok(on(TEXT, 'Desk', 'Order').why === 'taken' && on(TEXT, 'Nobody', 'X').why === 'none', 'a name in use, or one that isn\'t there, is refused');
{ // documents that travel with it have names of their own
  const text = 'system Shop\nwith library Shared\n  entity Order as page\n    id: id\n  message Place\n    order: Order\nwith system Design\n  use Shared\n  entity Thing\n    o: Order\n  server Front\n    process In\n  server Back\n    process Out\n  flow Go every 2s\n    In -> Out: Place\nuse Shared\nentity Thing\n  a: Order[]\nserver Front\n  process In\nserver Payments\n  from: Design\nflow Go every 3s\n  In -> Payments/Out: Place\n  In -> Payments/Back: Order\n';
  const lines = (...a) => { const r = on(text, ...a); return r.why ?? [r.text.split('\n').flatMap((l, i) => l === text.split('\n')[i] ? [] : i + 1).join(), r.copy].join(' ').trim() + (SV.parse(r.text).errors.length > 3 ? ' and it no longer reads' : ''); };
  const all = { 'Order Sale': '3,6,10,19,26 Shared', 'Thing It': '18', 'In Inlet': '21,25,26', 'Out Outlet': '14,16,25 Design', 'Back Rear': '13,26 Design', 'Go Run': '24', 'Shared Common': '2,8,17', 'Design Plan': '7,23', 'Place Order': 'taken' };
  for (const [k, v] of Object.entries(all)) ok(lines(...k.split(' ')) === v, `${k.replace(' ', ' becomes ')} where it means the same thing, and nowhere else`, lines(...k.split(' ')));
}
{ // a design that travels with what carries it out
  const text = 'system Real\ndoes Plan\nserver Jobs\n  does: Jobs, In/Door\nserver Other\nwith system Plan\n  server In\n    process Door\n  queue Jobs\n', lines = (...a) => { const r = on(text, ...a); return r.why ?? r.text.split('\n').flatMap((l, i) => l === text.split('\n')[i] ? [] : `${i + 1} ${l.trim()}`).join('|'); };
  ok(lines('Jobs', 'Work') === '3 server Work' && lines('Door', 'Gate') === '4 does: Jobs, In/Gate|8 process Gate' && lines('In', 'Entry') === '4 does: Jobs, Entry/Door|7 server Entry' && lines('Plan', 'Idea') === '2 does Idea|6 with system Idea', 'what a part does is named in the design', ['Jobs', 'Door', 'In', 'Plan'].map(n => lines(n, 'Zz')));
}
{ // groups of types
  const r = on('system A\ngroups:\n  Order: Order, Cake\n  Rest: Ordered\nentity Order\nentity Ordered\nentity Cake\nserver Order desk\n', 'Order', 'Sale'); ok(r.text === 'system A\ngroups:\n  Order: Sale, Cake\n  Rest: Ordered\nentity Sale\nentity Ordered\nentity Cake\nserver Order desk\n', 'a type with another name stays in its group, and the group keeps its own', r.text);
}
{ // a line that no flow runs along
  const r = on('system A\nentity X\nserver S\nserver T\nlink S or T -> S/T: X\nlink S -> T: X\n', 'X', 'Y'), t = on('system A\nentity X\nserver S\nserver T\nlink S -> T: X\n', 'S', 'U');
  ok(r.text.endsWith('S/T: Y\nlink S -> T: Y\n') && t.text.endsWith('server U\nserver T\nlink U -> T: X\n'), 'a new name reaches a line that no flow runs along', [r.text, t.text]);
}
console.log('all good');
