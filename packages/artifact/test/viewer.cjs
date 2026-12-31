// The script for the browser in a simulated page, with a stand-in for what artifacts gives it there.
const { JSDOM } = require(process.env.JSDOM || 'jsdom'), { kit, Document } = require('./kit.cjs'), { typeWith } = require('../dist/core.js'), { documents } = require('../../examples/read.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const type = typeWith(kit), photos = documents.find(d => d.id === 'photos').text, wait = ms => new Promise(r => setTimeout(r, ms));

/** A document on show. `refuse` makes the server say no, `hold` keeps its answers back. */
function open(text, more = {}) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="viewer"></div></body>', { runScripts: 'outside-only', pretendToBeVisual: false }), w = dom.window, doc = new Document(type, text), errors = [];
  let q = new Map(), n = 0, clock = 0; w.requestAnimationFrame = f => (q.set(++n, f), n); w.cancelAnimationFrame = i => q.delete(i); w.ResizeObserver = class { observe() {} disconnect() {} }; w.matchMedia = () => ({ matches: false }); w.Element.prototype.setPointerCapture = () => {}; w.structuredClone = v => w.JSON.parse(JSON.stringify(v));
  const page = { w, doc, errors, picked: null, sent: [], editable: true, theme: 'light', ...more, tick(k = 1) { while (k--) { clock += 33; const a = q; q = new Map(); a.forEach(f => f(clock)); } }, frames: () => q.size };
  const now = (changed = null) => w.JSON.parse(JSON.stringify({ data: type.viewer.data(doc.doc), editable: page.editable, theme: page.theme, user: 'Mia', changed }));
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
  { // a platform library, with its icons
    const p = open('system S\nuse AWS\nlambda Resize\nsqs Jobs\nflow F every 2s\n  Jobs -> Resize: M\nmessage M\n  id: id\n'); p.tick(3); ok(p.$('.wrong').hidden && p.parts().join() === 'Resize,Jobs' || p.parts().length === 2, 'parts of the platform libraries are drawn', p.$('.wrong').textContent);
    const head = type.viewer.script.slice(0, type.viewer.script.indexOf('const PLATFORMS')); ok(['AWS Architecture Icons', 'Google Cloud product icons', 'Phosphor Icons', 'Apache License', 'konpa', 'Paweł Kuna', 'CC0', 'BSD-3-Clause'].every(w => head.includes(w)), 'and the script starts with the terms of their icons');
  }
  console.log('all good'); process.exit(0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
