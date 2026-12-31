// A text taken apart into lines and put together again is the same text, and the tree is the one the parser sees.
const { SV } = require('../../library/src/core.js'), { documents } = require('../../examples/read.js'), { read, write, straighten, rows } = require('../src/lines.js'), { match, shape, settle, treeOf } = require('../src/shape.js'), { change, replace } = require('../src/edits.js'), { Edit } = require('./kit.cjs');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
let seed = 7; const R = n => (seed = seed * 48271 % 2147483647) % n, pick = a => a[R(a.length)];

const texts = documents.flatMap(d => [d.text, d.before]);
ok(texts.every(t => write(read(t).root) === t), `every example and library comes back exactly, ${texts.length} texts`);
ok(texts.every(t => read(t).items.every(x => x.indent === undefined && x.lead === undefined)), 'and none of their lines needs to say how far in it stands');
const docs = new Map(documents.map(d => [d.name, { kind: d.kind, text: d.text }]));
for (const d of documents) { const m = SV.parse(d.text, { docs }), by = new Map(read(d.text).items.map(x => [x.line, x])); for (const n of m.nodes.values()) if (!n.doc && d.kind !== 'library' && by.get(n.line).parent.line !== (n.parent ? m.nodes.get(n.parent).line : undefined)) ok(false, `${d.name}: ${n.name} is inside what the parser says`); }
ok(true, 'the tree has every part where the parser has it');

const LEADS = ['', '  ', '    ', ' ', '\t', '   ', '\t ', '      '], LINES = ['server A', '# note', 'worker B # c', 'state: x', 'a -> b: T', '', '', ' ', '#ffffff', 'entity X', 'id: id', 'id: id'];
const odd = () => Array.from({ length: R(9) }, () => pick(LEADS) + pick(LINES)).join('\n') + (R(2) ? '\n' : '');
for (let i = 0; i < 20000; i++) { const t = odd(); if (write(read(t).root) !== t) ok(false, 'any text comes back exactly', t); }
ok(true, 'and so do 20,000 odd ones: tabs, crooked indentation, comments anywhere, no line break at the end');

// ---- From one text to another in a document ----
const docOf = text => { const e = new Edit({ root: '', nodes: new Map() }), root = e.insert({ parent: null, after: null }, 'model', {}), t = read(text); t.root.id = root; shape(e, t.root); return e.doc; };
const become = (doc, text) => { const e = new Edit(doc), t = read(text); match(treeOf(doc), t.root); shape(e, t.root); return e; };
const sameTree = (doc, text) => { const f = x => [x.text, x.kids.map(f)]; return JSON.stringify(f(treeOf(doc))) === JSON.stringify(f({ ...read(text).root, text: '' })); };
for (let i = 0; i < 6000; i++) { const a = odd(), b = odd(), e = become(docOf(a), b); if (write(treeOf(e.doc)) !== b || !sameTree(e.doc, b)) ok(false, 'any text becomes any other', [a, b, write(treeOf(e.doc))]); }
ok(true, 'any text becomes any other');
const t = documents.find(d => d.id === 'photos').text, doc = docOf(t), ops = next => become(doc, next).ops.map(o => o[0]).join();
ok(ops(t) === '', 'the same text changes nothing');
ok(ops(t.replace('  owner: User\n  taken', '  owner: Person\n  taken')) === 'set', 'one reworded line is one change to that line');
ok(ops(t.replace('  topic Photo events\n', '')) === 'delete' && ops(t.replace('  topic Photo events\n', '  topic Photo events\n  r2 Copies\n')) === 'insert', 'one line less or more is just that');
const [head, rest] = [t.slice(0, t.indexOf('cluster Kubernetes')), t.slice(t.indexOf('cluster Kubernetes'))], pod = rest.slice(0, rest.indexOf('database Postgres')), swapped = head.replace('cloud Cloudflare', pod + 'cloud Cloudflare') + rest.slice(pod.length);
ok(write(treeOf(become(doc, swapped).doc)) === swapped && ops(swapped).split(',').every(o => o === 'move' || o === 'set') && ops(swapped).split(',').filter(o => o === 'move').length === 1, 'a block that moves is one move', ops(swapped));
const wrapped = t.replace(/cloud Cloudflare\n(?:  .*\n)+/, m => 'external Provider\n' + m.replace(/^/gm, '  ').replace(/ +$/, '')); ok(ops(wrapped) === 'insert,set,move', 'a block that goes into a new one keeps its lines, and leaves it the empty line above', ops(wrapped));

// ---- Changes to the nodes that no text has asked for: moves and merges ----
for (let i = 0; i < 6000; i++) {
  let d = docOf(odd() || 'server A'); const lines = () => [...d.nodes.values()].filter(n => n.kind === 'line').map(n => n.id); if (lines().length < 2) continue;
  for (let k = 0; k < 3; k++) {
    const e = new Edit(d), id = pick(lines()), to = pick([d.root, ...lines()]); let up = to; while (up && up !== id) up = e.node(up).parent; if (up === id) continue;
    e.move(id, { parent: to, after: pick([null, ...e.node(to).children.filter(c => c !== id)]) }); const tree = treeOf(e.doc); straighten(tree);
    settle(e); const text = write(treeOf(e.doc)); if (!sameTree(e.doc, text)) ok(false, 'after any move the tree is the one the text reads as', text); d = e.doc;
  }
}
ok(true, 'after any move the tree is the one the text reads as');
{ // a move means what it says, whatever the indentation on either side
  const d = docOf('server A\n    process One\n    process Two\nserver B\n  process Three\n'), id = w => [...d.nodes.values()].find(n => n.props.text === w).id, e = new Edit(d);
  e.move(id('process Three'), { parent: id('server A'), after: null }); settle(e); ok(write(treeOf(e.doc)) === 'server A\n    process Three\n    process One\n    process Two\nserver B\n', 'a line that moves in takes the indentation there', write(treeOf(e.doc)));
}

// ---- Replacements ----
ok(replace('a\nb\nc\n', 'b', '').text === 'a\nc\n' && replace('ab\n', 'b', '').text === 'a\n' && replace('a', '', 'b').text === 'a\nb\n' && replace('a a', 'a', 'b').why === 'many' && replace('a', 'x', '').why === 'none', 'a replacement is exact, and taking out a line takes its line break too');
for (let i = 0; i < 20000; i++) { const a = odd(), b = odd(), c = change(a, b); if (c ? !a || replace(a, c.old, c.new).text !== b && c.old !== a : a !== b) { if (!a) continue; ok(false, 'what somebody typed becomes one replacement', [a, b, c]); } }
ok(true, 'what somebody typed becomes one replacement that gives the same text');
console.log('all good');
