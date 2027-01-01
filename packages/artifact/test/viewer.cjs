// The script for the browser in a simulated page, with a stand-in for what artifacts gives it there.
const { JSDOM } = require(process.env.JSDOM || 'jsdom'), { kit, Document } = require('./kit.cjs'), { typeWith } = require('../dist/core.js'), { documents } = require('../../examples/read.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const type = typeWith(kit), photos = documents.find(d => d.id === 'photos').text, wait = ms => new Promise(r => setTimeout(r, ms));

/** A document on show. `refuse` makes the server say no, `hold` keeps its answers back. */
function open(text, more = {}) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="viewer"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: false }), w = dom.window, doc = new Document(type, text), errors = [];
  let q = new Map(), n = 0, clock = 0; w.requestAnimationFrame = f => (q.set(++n, f), n); w.cancelAnimationFrame = i => q.delete(i); w.ResizeObserver = class { observe() {} disconnect() {} }; w.matchMedia = () => ({ matches: false }); w.Element.prototype.setPointerCapture = () => {}; w.structuredClone = v => w.JSON.parse(JSON.stringify(v));
  const page = { w, doc, errors, picked: null, sent: [], editable: true, theme: 'light', ...more, tick(k = 1) { while (k--) { clock += 33; const a = q; q = new Map(); a.forEach(f => f(clock)); } }, frames: () => q.size };
  const now = (changed = null) => w.JSON.parse(JSON.stringify({ data: type.viewer.data(page.merged ?? doc.doc), ...(page.past && { before: type.viewer.data(page.past) }), editable: page.editable, theme: page.theme, user: 'Mia', changed }));
  page.show = ids => page.running.update(now(ids && { ids, by: 'Leo', color: '#c05' }));
  page.others = (old, next) => { doc.run('edit', { edits: [{ old, new: next }] }); page.show([...new Set(doc.ops.filter(o => o[0] !== 'delete').map(o => o[1]))]); };
  w.artifact = {
    viewer(start) { page.running = start(w.document.querySelector('#viewer'), now()); },
    async run(command, input) { page.sent.push(input); await page.held; if (page.refuse) return { ok: false, text: 'no' }; try { doc.run(command, input); } catch (e) { return { ok: false, text: e.message }; } page.show([]); return { ok: true, text: '' }; },
    select(ids, words) { page.picked = { ids: [...ids], words }; },
  };
  w.eval(type.viewer.script);
  page.$ = s => w.document.querySelector(s); page.root = page.$('.system-model').shadowRoot; page.parts = () => [...page.root.querySelectorAll('#layers > :last-child [data-node]')].map(e => e.dataset.node);
  page.part = name => [...page.root.querySelectorAll('#layers [data-node]')].find(e => e.dataset.node === name); page.tap = name => { for (const t of ['pointerdown', 'pointerup']) { const e = new w.Event(t, { bubbles: true }); Object.assign(e, { pointerId: 1, clientX: 5, clientY: 5 }); page.part(name).dispatchEvent(e); } };
  page.area = page.$('textarea'); page.type = value => { page.area.value = value; page.area.oninput(); };
  page.button = words => [...w.document.querySelectorAll('#viewer button')].find(b => b.textContent === words);
  page.view = () => { page.tick(2); return page.root.querySelector('#layers').lastElementChild.getAttribute('transform'); };
  return page;
}
const lit = p => [...p.root.querySelectorAll('.lit')].map(e => e.parentElement.dataset.node).concat([...p.root.querySelectorAll('[data-lit]')].map(e => `[${e.dataset.slab}]`)).sort().join();

(async () => {
  { // drawing, selecting, following
    const p = open(photos), id = w => p.doc.id(w); p.tick(20);
    ok(p.parts().includes('Photo files') && p.root.querySelector('#panel h1').textContent === 'Photo sharing', 'the model and its panel are drawn');
    ok(p.picked && !p.picked.ids.length && p.$('.wrong').hidden, 'nothing is selected and nothing is wrong');
    p.tap('Photo files'); ok(p.picked.ids.join() === id('bucket Photo files') && p.picked.words === '  bucket Photo files', 'a part that is picked is selected by the ID of its line', p.picked);
    p.root.querySelector('#panel [data-type="Photo"]').click(); ok(p.picked.ids.join() === id('entity Photo as picture') && p.picked.words.includes('\n  owner: User'), 'and a type, with its fields', p.picked);
    p.root.querySelector('[data-crumb=""]').click(); p.root.querySelector('#panel [data-flow="Browse"]').click(); ok(p.picked.ids.join() === id('flow Browse every 7s'), 'and a flow', p.picked);
    p.root.querySelector('[data-crumb=""]').click(); p.tick(30); p.tap('Photos API'); p.tick(30); ok(p.picked.ids.join() === id('worker Photos API') && p.root.querySelector('#crumbs').textContent.includes('Photos API'), 'inside a part, that part is', p.picked);
    p.root.querySelector('#in').click(); const zoom = p.view(); p.theme = 'dark'; p.show(); ok(p.$('.system-model').dataset.theme === 'dark' && p.view() === zoom, 'another theme keeps the level and the zoom');
    p.others('      step Name the file\n', '      step Name the file\n        note: By its hash\n'); ok(p.view() === zoom && p.root.querySelector('#crumbs').textContent.includes('Photos API'), 'and so does a change by somebody else');
    ok(lit(p).length > 0, 'which lights up', lit(p));
    p.running.end(); ok(p.frames() === 0 && !p.$('.system-model'), 'after the end nothing runs');
  }
  { // what lights up
    const p = open(photos); p.tick(10); const after = (a, b) => { p.others(a, b); return lit(p); };
    ok(after('bucket Photo files\n', 'bucket Photo files\n    note: Kept for good\n') === 'Photo files', 'a line about a part lights up the part');
    ok(after('        state: visible photos', '        state: visible photos, cursor') !== '' && !lit(p).includes('Photo grid'), 'a part that is out of sight lights up what holds it', lit(p));
    ok(/Photo files/.test(after('  Thumbnailer <- Photo files: Photo\n', '  Thumbnailer <- Photo files: Photo # once\n')) && lit(p).split(',').length === 2, 'a step lights up both its ends', lit(p));
    ok(after('event PhotoReady\n', 'event PhotoReady # soon\n').includes('Photo events'), 'a type lights up whoever sends or gets it', lit(p));
    const q = open('system A\nserver S\nserver T\nserver U\n  from: Inner\nflow Go every 2s\n  S -> T: Place\nuse Shared\nwith library Shared\n  message Place\n  message Other\nwith system Inner\n  server X\n'); q.tick(5); const then = (a, b) => { q.others(a, b); return lit(q); };
    const three = [then('  message Place\n', '  message Place\n    n: int\n'), then('  message Other\n', '  message Other\n    n: int\n'), then('  server X\n', '  server X\n    state: y\n')]; ok(three.join('|') === 'S,T||[U]', 'a line in a document that travels here lights up whoever uses it', three);
    q.root.querySelector('#panel [data-type="Place"]').click(); ok(q.picked.ids.join() === q.doc.id('message Place'), 'and its types are selected there', q.picked);
    ok(after('# Then what exists.', '# What exists.') === '', 'a comment lights up nothing', lit(p));
  }
  { // what can't be read
    const p = open('system S\nserver A\nWhat?\n'); p.tick(2); ok(!p.$('.wrong').hidden && /^Line 3: can't read "What\?"$/.test(p.$('.wrong').textContent) && p.parts().includes('A'), 'a line that can\'t be read is pointed out, and the rest is drawn', p.$('.wrong').textContent);
    p.$('.wrong').click(); ok(!p.$('.text').hidden && p.area.value.slice(p.area.selectionStart, p.area.selectionEnd) === 'What?', 'and a press leads to it');
    p.others('What?\n', 'server B\n'); ok(p.$('.wrong').hidden && p.area.value === 'system S\nserver A\nserver B\n', 'until somebody mends it');
  }
  { // typing in the text
    const p = open('system S\nserver A\nserver B\nserver C\n'); p.tick(2); p.button('Text').click();
    p.type('system S\nserver A\nserver Beta\nserver C\n'); await p.area.onblur(); ok(p.doc.text.includes('server Beta') && p.sent.length === 1 && p.sent[0].edits[0].old === 'server B' && p.parts().includes('Beta'), 'what is typed goes to the document as one small replacement, and is drawn', p.sent);
    p.type('system S\nserver A\nserver Beta\nserver Gamma\n'); p.others('server A\n', 'server A\n  process One\n'); ok(p.area.value === 'system S\nserver A\n  process One\nserver Beta\nserver Gamma\n', 'somebody else\'s change goes in around it', p.area.value);
    await p.area.onblur(); ok(p.doc.text === p.area.value, 'and both are kept');
    let go; p.held = new Promise(r => { go = r; }); p.type(p.area.value.replace('Gamma', 'Delta')); const sending = p.area.onblur(); p.type(p.area.value.replace('Delta', 'Delta two')); p.others('server Beta\n', 'server Bee\n'); go(); await sending; p.held = null;
    ok(p.area.value.includes('server Delta two') && p.area.value.includes('server Bee'), 'also while an earlier one is on its way', p.area.value); await p.area.onblur(); ok(p.doc.text === p.area.value && p.$('.text p').hidden, 'and all of it arrives', [p.doc.text, p.area.value]);
    p.type(p.area.value.replace('server Bee', 'server Mine')); p.others('server Bee\n', 'server Theirs\n'); ok(/same lines/.test(p.$('.text p').textContent) && p.area.value.includes('server Mine') && p.doc.text.includes('server Theirs'), 'the same line changed by both: neither is lost, and it says so');
    await p.area.onblur(); ok(p.doc.text.includes('server Theirs'), 'theirs is not written over'); p.button('Drop mine').click(); ok(p.area.value === p.doc.text && p.$('.text p').hidden, 'and mine can go');
    p.refuse = true; p.type(p.area.value + 'server Late\n'); await p.area.onblur(); ok(/Not saved: no/.test(p.$('.text p').textContent) && p.area.value.includes('Late'), 'a refusal keeps the words and says why');
    p.refuse = false; p.editable = false; p.show(); ok(p.area.readOnly && /can't be changed/.test(p.$('.text p').textContent), 'whoever may only look can\'t type');
    const sent = p.sent.length; await p.area.onblur(); ok(p.sent.length === sent, 'and sends nothing');
  }
  { const p = open('system S\nserver A\n', { editable: false }); p.button('Text').click(); ok(p.area.readOnly && p.area.value === 'system S\nserver A\n' && p.$('.text p').hidden, 'a reader can still see the text'); }
  { // a draft beside main: what it adds, changes and takes away
    const main = photos, p = open(main, { editable: true }), was = p.doc.doc, id = w => p.doc.id(w), bucket = id('bucket Photo files'), marks = s => [...p.root.querySelectorAll(`#layers > :last-child .item.${s}`)].map(e => e.dataset.node).sort().join();
    p.doc.run('edit', { edits: [{ old: '  bucket Photo files\n', new: '  r2 Originals\n' }, { old: 'Name the file ~> Photo files', new: 'Name the file ~> Originals' }, { old: 'Thumbnailer <- Photo files', new: 'Thumbnailer <- Originals' }, { old: '  topic Photo events\n', new: '  topic Photo events\n    keeps: 7 days\n' }] });
    // Said again as a removal and an addition, because a reworded line keeps its ID.
    const merged = p.doc.doc, old = merged.nodes.get(bucket); if (old) { const { Edit } = require('./kit.cjs'), e = new Edit(merged), at = old.parent, c = merged.nodes.get(at).children; e.remove(bucket); e.insert({ parent: at, after: c[c.indexOf(bucket) - 1] ?? null }, 'line', { ...old.props }); p.doc.doc = e.doc; }
    p.show(); p.tick(30); p.tap('Photos API'); p.tick(30); ok(!marks('added') && !p.root.querySelector('#changes'), 'a draft on its own shows no comparison');
    p.past = was; p.editable = false; p.show(); p.tick(30);
    ok(marks('added') === 'Originals' && marks('removed') === 'Photo files' && marks('changed').includes('Photo events'), 'compared, parts that are new, gone and altered are marked', ['added', 'removed', 'changed'].map(marks));
    ok(p.root.querySelector('#panel h2').textContent === 'What changed' && /Originals/.test(p.root.querySelector('#panel').textContent), 'and listed, from the top');
    p.tap('Photo files'); ok(p.picked.ids.join() === bucket && p.picked.words === '  bucket Photo files', 'a part that is gone is selected by the line it had', p.picked);
    p.tap('Originals'); ok(p.picked.ids.join() === id('r2 Originals'), 'a new one by the line it has', p.picked);
    p.root.querySelector('[data-crumb=""]').click(); p.tap('Photos API'); p.tick(30); p.root.querySelector('#in').click(); const zoom = p.view();
    p.doc.run('edit', { edits: [{ old: '      step Read a page\n', new: '      step Read a page\n        note: Ten at a time\n' }] }); p.show([id('note: Ten at a time')]); ok(p.view() === zoom && lit(p) !== '' && p.root.querySelector('#crumbs').textContent.includes('Photos API'), 'a change meanwhile keeps the level and the zoom, and lights up', lit(p));
    p.past = null; p.editable = true; p.show(); p.tick(3); ok(!marks('removed') && !p.parts().includes('Photo files'), 'and afterwards it is the draft alone');
    p.running.end();
    const q = open(main, { past: was, editable: false }); q.tick(2); ok(q.root.querySelector('#panel h2')?.textContent === 'What changed', 'a viewer that starts while they compare shows it at once'); q.running.end();
  }
  { // the data model
    const p = open(photos), was = p.doc.doc, id = w => p.doc.id(w), cards = more => [...p.root.querySelectorAll(`#layers > :last-child .card${more || ''}`)].map(e => e.dataset.type).join(), glow = () => [...p.root.querySelectorAll('.lit')].map(e => e.parentElement.dataset.type).join(); p.tick(10);
    p.root.querySelector('#data').click(); p.tick(30); ok(cards() === 'Photo,User,Session' && !p.picked.ids.length, 'the data model opens on the entities', cards());
    const e = new p.w.Event('pointerdown', { bubbles: true }), f = new p.w.Event('pointerup', { bubbles: true }); for (const x of [e, f]) { Object.assign(x, { pointerId: 1, clientX: 5, clientY: 5 }); p.root.querySelector('.card').dispatchEvent(x); }
    ok(p.picked.ids.join() === id('entity Photo as picture'), 'an entity that is picked there is selected by the ID of its line', p.picked);
    p.others('  id: id\n  owner: User\n', '  id: id\n  album: Album?\n  owner: User\n'); ok(glow() === 'Photo' && p.root.querySelector('#crumbs').textContent.includes('Data model'), 'a change by somebody else lights up its card', glow());
    p.others('message UploadPhoto', 'entity Album\n  of: Photo[]\nmessage UploadPhoto'); p.past = was; p.editable = false; p.show(); p.tick(30); ok(cards('.added') === 'Album' && p.root.querySelectorAll('.field.added').length === 1, 'and what a draft does to it shows there too', cards('.added'));
    p.running.end();
  }
  { // what is typed and what is compared stay apart
    const p = open('system S\nserver A\nserver B\n'); p.button('Text').click(); const was = p.doc.doc, both = new Document(type, 'system S\nserver Main\nserver A\nserver B\n').doc, compare = on => { p.past = on ? was : null; p.merged = on ? both : null; p.editable = !on; p.show(); };
    p.type('system S\nserver A\nserver Bee\n'); compare(true); ok(p.area.readOnly && p.area.value.includes('server Main') && !p.area.value.includes('Bee') && p.$('.text p').hidden, 'while they compare, the text is what came of it', p.area.value);
    await p.area.onblur(); ok(!p.sent.length, 'and nothing is sent');
    compare(false); ok(p.area.value === 'system S\nserver A\nserver Bee\n' && !p.area.readOnly, 'then what was typed is back', p.area.value); await p.area.onblur(); ok(p.doc.text === p.area.value && p.sent.length === 1, 'and is saved, to the draft');
    let go; p.held = new Promise(r => { go = r; }); p.type(p.area.value.replace('Bee', 'Bay')); const sending = p.area.onblur(); compare(true); const show = p.show; p.show = () => {}; go(); await sending; p.held = null; p.show = show; compare(false);
    ok(p.doc.text.includes('server Bay') && p.area.value === p.doc.text && p.$('.text p').hidden, 'also when they start to compare while it is on its way', [p.doc.text, p.area.value]); p.running.end();
  }
  { // a platform library, with its icons
    const p = open('system S\nuse AWS\nlambda Resize\nsqs Jobs\nflow F every 2s\n  Jobs -> Resize: M\nmessage M\n  id: id\n'); p.tick(3); ok(p.$('.wrong').hidden && p.parts().join() === 'Resize,Jobs' || p.parts().length === 2, 'parts of the platform libraries are drawn', p.$('.wrong').textContent);
    const head = type.viewer.script.slice(0, type.viewer.script.indexOf('const PLATFORMS')); ok(['AWS Architecture Icons', 'Google Cloud product icons', 'Phosphor Icons', 'Apache License', 'konpa', 'Paweł Kuna', 'CC0', 'BSD-3-Clause'].every(w => head.includes(w)), 'and the script starts with the terms of their icons');
  }
  console.log('all good'); process.exit(0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
