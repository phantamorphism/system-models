// The type as an agent meets it: create, read, write, edit and rename, with what each answers.
const { kit, Document } = require('./kit.cjs'), { typeWith } = require('../dist/core.js'), { documents } = require('../../examples/read.js'), { SV } = require('../../library/src/core.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const type = typeWith(kit), make = text => new Document(type, text), refused = (f, code) => { try { f(); } catch (e) { return (e.code === code) && e.message; } return false; };
const photos = documents.find(d => d.id === 'photos');

for (const d of documents) for (const text of [d.text, d.before]) {
  const doc = make(text); if (doc.text !== text.trimEnd() + '\n') ok(false, `${d.name} can be made`); // creating one ends it with a single line break
  doc.run('write', { text: text + '\n' }); doc.run('write', { text }); if (doc.text !== text || !doc.read.startsWith(text)) ok(false, `${d.name} comes back exactly`);
  const other = make('system Other'); other.run('write', { text: doc.read }); if (other.text !== text) ok(false, `${d.name} comes back exactly after it was read and written`);
}
ok(true, 'every example and library comes back exactly and again when what was read is written into another document');

const doc = make(photos.text);
ok(doc.read === photos.text, 'reading gives the text and nothing else when all is well');
ok(type.title(doc.doc) === 'Photo sharing', 'its title is the name on its first line');
let said = doc.run('edit', { edits: [{ old: '  topic Photo events\n', new: '  topic Photo events\n  r2 Copies\n' }, { old: '  thumb: url', new: '  thumb: link' }] });
ok(said === 'Every line can be read.' && doc.count('insert') === 1 && doc.count('set') === 1 && doc.ops.length === 2, 'an edit touches the lines it changes', [said, doc.ops]);
said = doc.run('edit', { edits: [{ old: '', new: 'flow Copy when Photo events gets PhotoReady\n  Photo events -> Copyist: PhotoReady\n' }] });
ok(/^1 new problem\. It is stored/.test(said) && /line \d+ "Photo events -> Copyist: PhotoReady": no part called Copyist/.test(said), 'half finished is stored, and the reply says which line can\'t be read', said);
ok(doc.read.startsWith(doc.text + '#! 1 line to fix.') && doc.read.trimEnd().split('\n').at(-1).startsWith('#! line '), 'and so does reading it', doc.read.slice(-300));
said = doc.run('edit', { edits: [{ old: 'cluster Kubernetes\n', new: 'server Spare\n  process Copyist\n\ncluster Kubernetes\n' }] });
ok(said === 'Every line can be read.' && !doc.read.includes('#!'), 'until the rest is there', said);
said = doc.run('edit', { edits: [{ old: 'system Photo sharing\n', new: 'system Photo sharing\nuse Cloudflare\n' }, { old: '  r2 Copies\n', new: '  cfqueue Copies\n' }] });
ok(said === 'Every line can be read.', 'the platform libraries are there', said);
const was = doc.text;
ok(/occurs \d+ times \(edit 2 of 2, none were applied\)/.test(refused(() => doc.run('edit', { edits: [{ old: 'thumb: link', new: 'x: y' }, { old: '  id: id', new: '' }] }), 'ambiguous')) && doc.text === was, 'text that occurs twice is refused, with everything beside it');
ok(/other indentation/.test(refused(() => doc.run('edit', { edits: [{ old: 'process Copyist\nserver', new: '' }] }), 'not_found')) === false && /other indentation/.test(refused(() => doc.run('edit', { edits: [{ old: 'server Spare\nprocess Copyist', new: '' }] }), 'not_found')), 'and text that isn\'t there says why');

said = doc.run('rename', { from: 'Photo files', to: 'Originals' });
ok(/^Photo files is now Originals, in 3 lines\.\nEvery line can be read\.$/.test(said) && !doc.text.includes('Photo files') && doc.count('set') === 3 && doc.ops.length === 3, 'a new name reaches every place', [said, doc.ops, doc.text.match(/.*Photo files.*/)]);
said = doc.run('rename', { from: 'Photo', to: 'Picture' });
ok(doc.text.includes('photos: Picture[]') && doc.text.includes('entity Picture as picture') && doc.text.includes('system Photo sharing') && !/no type/.test(said), 'a type inside other types too', said);
ok(/library holds it/.test(refused(() => doc.run('rename', { from: 'cfqueue', to: 'q' }), 'no_such_node')) && refused(() => doc.run('rename', { from: 'Picture', to: 'User' }), 'exists') && refused(() => doc.run('rename', { from: 'Picture', to: 'Two words' }), 'bad_input') && refused(() => doc.run('rename', { from: 'Originals', to: 'A # b' }), 'bad_input'), 'a name that can\'t be is refused, and one from a library');

ok(refused(() => doc.run('write', { text: '\n\n' }), 'bad_input') && refused(() => doc.run('write', { text: 'system X\n'.repeat(5001) }), 'schema') && refused(() => doc.run('write', { text: `system X\n${'x'.repeat(8001)}` }), 'schema'), 'nothing at all, too many lines and an endless line are refused');
said = doc.run('write', { text: 'This is\r\n  Not a description <at all> & "never"\r\n' }); ok(/2 new problems/.test(said) && doc.text === 'This is\n  Not a description <at all> & "never"\n', 'anything else is stored', said);
ok(type.title(doc.doc) === 'Untitled' && type.view(doc.doc).includes('&lt;at all&gt; &amp; '), 'also without a name, and the plain view shows it as text');
const empty = new Document(type); ok(empty.text === 'system New\n' && !empty.read.includes('#!'), 'a new one starts with its name');

{ // a set of types for two models
  const lib = 'library Shared types   # for both\nabout What both say.\n\nentity Order as page\n  id: id\n\nmessage Place\n  order: Order\n', d = make('system Shop\nuse Shared types\nserver S\nserver T\nflow Go every 2s\n  S -> T: Place\n'), start = d.text;
  ok(/1 line to fix|2 lines to fix/.test(d.read), 'a model can\'t look into another one');
  said = d.run('bring', { text: lib + '#! 1 line to fix. These remarks are not in the document:\n' }); ok(said === 'A copy of Shared types is in here now.\nEvery line can be read.' && d.text.startsWith(start) && d.text.endsWith('\nwith library Shared types   # for both\n  about What both say.\n\n  entity Order as page\n    id: id\n\n  message Place\n    order: Order\n'), 'but it can carry a copy', [said, d.text]);
  const id = d.id('message Place'); d.run('edit', { edits: [{ old: '', new: 'server Last\n' }] }); ok(d.run('bring', { text: lib }) === 'The copy of Shared types in here is already the same.', 'the same again changes nothing');
  said = d.run('bring', { text: lib.replace('  id: id\n', '  id: id\n  total: Money\n\nentity Money\n  value: decimal\n') }); ok(/^The copy of Shared types in here is up to date now\.\nWhat is different in it:\n- Order: \+ total: Money\n- Money: new entity\nEvery line can be read\.$/.test(said) && d.text.endsWith('    order: Order\nserver Last\n') && d.id('message Place') === id && d.count('insert') === 3, 'a newer one goes in its place, what stays keeps its history, and the reply says what is different', [said, d.text, d.ops]);
  ok(/in 2 lines\.\nThat is in the copy of Shared types in here\. Shared types itself still says Order\./.test(d.run('rename', { from: 'Order', to: 'Sale' })), 'a new name for something in the copy says so');
  ok(refused(() => d.run('bring', { text: 'entity Order' }), 'bad_input') && /called Shop too/.test(refused(() => d.run('bring', { text: 'system Shop\nserver A\n' }), 'bad_input')), 'a text without a name, or with the name of this one, is refused');
  const e = make('system Other\nserver Host\n\tprocess A\n'); said = e.run('bring', { text: 'system Inner\n  # inside\nserver X\n\tprocess Y\n' }); ok(/Write "from: Inner" under a part/.test(said) && !SV.parse(e.text).errors.length && SV.parse(e.text + 'server P\n\tfrom: Inner\n').nodes.has('P/Y'), 'a whole system goes in the same way, in the indentation of this one', [said, e.text]);
}
{ // as people and merges change it, one line at a time
  const d = make('system S\nserver A\n  process One\n  process Two\nserver B\n');
  d.type_(d.id('process One'), 'process Uno'); ok(d.text.includes('  process Uno\n') && d.ops.length === 1, 'typing in one line of the plain view changes that line');
  d.type_(d.id('process Two'), ' '); ok(d.text === 'system S\nserver A\n  process Uno\nserver B\n', 'an emptied line goes');
  ok(refused(() => d.type_(d.id('server A'), ''), 'bad_input'), 'but not one that holds others');
  d.move(d.id('server A'), { parent: d.id('server B'), after: null }); ok(d.text === 'system S\nserver B\n  server A\n    process Uno\n', 'a part moves with everything in it', d.text);
  ok(type.read(d.doc, d.id('server A')) === '  server A\n    process Uno', 'and is read with everything in it');
}
{ // what goes to the viewer
  const d = make(photos.text), wire = () => new Map(type.viewer.data(d.doc).lines), a = wire(); d.run('edit', { edits: [{ old: '  topic Photo events\n', new: '  topic Photo news\n  bucket More\n' }] }); const b = wire();
  ok([...b].filter(([id, t]) => a.get(id) !== t).length === 2, 'a change to one line sends that line');
}
{ // no line, however odd, keeps the server busy
  let worst = 0; const time = text => { const t = performance.now(); try { make(text); } catch (e) { if (!e.code) throw e; } worst = Math.max(worst, performance.now() - t); };
  for (const l of ['a -> '.repeat(1500), 'a'.repeat(8000), ' a'.repeat(4000), 'a or '.repeat(1500) + '-> b: T', 'flow ' + 'a when '.repeat(1100), 'flow ' + 'a gets '.repeat(1100), 'a ' + ' '.repeat(7900) + 'b', 'path M' + '0 '.repeat(3900) + 'x', '#'.repeat(8000), ' #'.repeat(4000)]) for (const head of ['system S\n', 'system S\nflow F every 1s\n  ', 'system S\nlook l\n  ', 'system S\nserver A\n  ']) time(head + l);
  time('system S\n' + Array.from({ length: 4990 }, (_, i) => `server S${i}`).join('\n')); console.log(`   slowest odd text: ${Math.round(worst)} ms`); ok(worst < 5000, 'no text keeps the server busy for long');
}
console.log('all good');
