// Mounts models in a simulated page: alone, two at once, with the panel elsewhere, changed from outside, and taken away again.
const { JSDOM } = require(process.env.JSDOM || 'jsdom'), { mount } = require('../dist/system-models.js'), { documents } = require('../../examples/read.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const text = id => documents.find(d => d.id === id).text, was = id => documents.find(d => d.id === id).before;

// A page that counts what is asked of it, so that a clean-up can be checked.
const world = () => {
  const { window: w } = new JSDOM('<!DOCTYPE html><style>button{display:none}</style><body><p>Before</p><div id="a"></div><div id="b"></div><div id="c"></div></body>', { url: 'https://example.test/' });
  let q = new Map(), n = 0, now = 0; const seen = { observers: 0, listeners: [] };
  w.requestAnimationFrame = f => (q.set(++n, f), n); w.cancelAnimationFrame = i => q.delete(i);
  w.tick = (k = 1) => { while (k--) { now += 33; const a = q; q = new Map(); a.forEach(f => f(now)); } };
  w.matchMedia = () => ({ matches: false });
  w.ResizeObserver = class { observe() { seen.observers++; } disconnect() { seen.observers--; } };
  for (const [name, on] of [['window', w], ['document', w.document], ['html', w.document.documentElement], ['body', w.document.body]]) { const add = on.addEventListener.bind(on); on.addEventListener = (t, ...x) => { seen.listeners.push(name + ' ' + t); add(t, ...x); }; }
  w.Element.prototype.setPointerCapture = () => {};
  return { w, seen, frames: () => q.size, $: s => w.document.querySelector(s), inside: (el, i = 0) => el.querySelectorAll('.system-model')[i].shadowRoot };
};
const tap = (w, el) => { for (const t of ['pointerdown', 'pointerup']) { const e = new w.Event(t, { bubbles: true }); Object.assign(e, { pointerId: 1, clientX: 5, clientY: 5 }); el.dispatchEvent(e); } };
const key = (w, el, k) => { const e = new w.KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }); el.dispatchEvent(e); return e; };
const parts = r => [...r.querySelectorAll('#layers [data-node]')].map(e => e.dataset.node), find = (r, name) => [...r.querySelectorAll('#layers [data-node]')].find(e => e.dataset.node === name);
const crumbs = r => [...r.querySelectorAll('#crumbs button')].map(b => b.textContent).join('/');

{ // one
  const p = world(), { w, $ } = p, empty = w.document.documentElement.outerHTML, keys = Object.keys(w).join(), said = { problems: [], changes: [] };
  const m = mount($('#a'), { text: text('new'), onProblems: x => said.problems.push(x), onChange: x => said.changes.push(x) }), r = p.inside($('#a'));
  w.tick(30);
  ok(parts(r).includes('Note keeper') && r.querySelector('#panel h1').textContent === 'New system', 'a model and its panel are drawn');
  ok(said.problems.length === 1 && !said.problems[0].length && said.changes.length === 1, 'it says once that all is well');
  ok(r.querySelectorAll('.token').length > 0, 'messages move');
  ok(!p.seen.listeners.length && Object.keys(w).join() === keys && !w.localStorage.length, 'nothing is hung on the page, its window or its storage', p.seen.listeners);
  tap(w, find(r, 'Note keeper'));
  ok(m.state.node === 'Note keeper' && said.changes.at(-1).node === 'Note keeper' && r.querySelector('#panel h2').textContent === 'Note keeper', 'picking a part shows it and tells the host');
  const heads = () => [...r.querySelectorAll('#panel h3')].map(h => h.textContent).join();
  m.update({ text: 'system Mine\nserver One\n' }); ok(heads() === '', 'the panel has no heading with nothing under it', heads());
  m.update({ text: 'system Mine\nentity Word\nserver One\n  process Two\nserver Three\nflow Say every 4s\n  Two -> Three: Word\n' }); ok(heads() === 'Follow a flow,What moves through it,Step inside', 'and each of them where there is something', heads());
  m.update({ text: 'system Mine\nserver One\n  process Two\nserver Three\nWhat?\n' }); w.tick(5);
  ok(parts(r).join() === 'Two,Three' || parts(r).includes('Two') && parts(r).includes('Three'), 'a new text is drawn', parts(r));
  ok(m.state.problems.length === 1 && said.problems.at(-1)[0].line === 5 && m.state.node === null, 'and what is wrong with it is told');
  m.update({ place: { at: 'One' } }); w.tick(30);
  ok(crumbs(r) === 'Mine/One' && m.state.at === 'One', 'the host can lead the reader somewhere');
  m.update({ text: 'system Mine\nserver One\n  process Two\n  process Four\n' });
  ok(m.state.at === 'One' && parts(r).includes('Four'), 'a change in the text leaves the reader where they were');
  m.update({ place: {} }); w.tick(3); m.update({ text: 'system Mine\nserver One\n  process Two\n  process Four\n    note: x\n' });
  ok(r.querySelector('#layers').children.length === 1, 'a text that arrives halfway a move leaves nothing of the old level behind'); m.update({ place: { at: 'One' } }); w.tick(30);
  const seen = () => { w.tick(2); return r.querySelector('#layers').lastElementChild.getAttribute('transform'); };
  r.querySelector('#in').click(); const zoomed = seen(); m.update({ theme: 'light' }); m.update({ text: 'system Mine\nserver One\n  process Two\n  process Four\n    note: more\n' });
  ok(seen() === zoomed, 'with the zoom they chose, whatever theme or text arrives'); m.fit(); ok(seen() !== zoomed, 'until something fits it again');
  m.update({ text: 'system Mine\nserver Other\n' });
  ok(m.state.at === null && crumbs(r) === 'Mine', 'unless that place is gone');
  const host = $('#a .system-model'); m.update({ theme: 'dark' }); ok(host.dataset.theme === 'dark', 'a theme'); m.update({ theme: 'auto' }); ok(!('theme' in host.dataset), 'and back to the reader\'s own');
  ok(p.frames() === 1 && p.seen.observers === 1, 'one clock and one observer run');
  m.destroy(); m.destroy(); m.update({ text: 'system Late' }); w.tick(3);
  ok(p.frames() === 0 && p.seen.observers === 0 && w.document.documentElement.outerHTML === empty, 'after clean-up nothing runs and the page is as it was');
  const again = mount($('#a'), { text: text('new') }); w.tick(2); ok(parts(p.inside($('#a'))).length > 1, 'the same element can be used again'); again.destroy();
}
{ // Palette's styles stay in there
  const p = world(), { w, $ } = p, m = mount($('#a'), { text: text('new') }), r = p.inside($('#a')), css = [...r.querySelectorAll('style')].map(x => x.textContent).join('');
  ok(/:host \{[^}]*--ui-page:/.test(css) && !/:root[^{]*\{[^}]*--ui-/.test(css) && !w.customElements.get('ui-icon') && ![...w.document.querySelectorAll('body style, head style')].some(x => /--ui-/.test(x.textContent)), 'its look comes along in the shadow root, and nothing of it reaches the page');
  ok(r.querySelector('#play').classList.contains('ui-button') && r.querySelector('#panel').classList.contains('ui') && r.querySelector('#panel .row').classList.contains('ui-item'), 'and its buttons and rows are Palette\'s'); m.destroy();
  const over = h => { w.getComputedStyle = () => ({ paddingBottom: h }); const q = mount($('#b'), { text: text('new') }), s = p.inside($('#b')); for (const [k, v] of [['clientWidth', 900], ['clientHeight', 600]]) Object.defineProperty(s.querySelector('#stage'), k, { value: v }); q.fit(); w.tick(2); const y = +s.querySelector('#layers').lastElementChild.getAttribute('transform').match(/translate\(\S+ (\S+)\)/)[1]; q.destroy(); return y; };
  ok(over('88px') < over('0px'), 'the drawing makes room for what a host lays over its lower end');
}
{ // what isn't built yet
  const p = world(), { w, $ } = p, t = 'system Mine\nentity X\nserver One\nserver Two\n  planned: in spring\nserver Three\n  planned\n  process Four\nflow Go every 1s\n  One -> Two: X\nflow Later every 9s\n  planned\n  One -> Four: X\n', m = mount($('#a'), { text: t }), r = p.inside($('#a')), faint = s => [...r.querySelectorAll(`#layers ${s}.planned`)], button = r.querySelector('#built'); w.tick(60);
  ok(faint('.item').map(e => e.dataset.node).sort().join() === 'Four,Two' && faint('.slab')[0].dataset.slab === 'Three' && new Set(faint('.lane').map(e => e.dataset.lane)).size === 2 && !r.querySelector('#key [data-k="planned"]').hidden, 'what is planned is drawn faintly, with what is inside it and the lines to it');
  ok(!button.hidden && m.state.planned && !m.state.onlyBuilt && r.querySelectorAll('.token').length, 'and is acted out'); button.click(); w.tick(60);
  ok(m.state.onlyBuilt && button.getAttribute('aria-pressed') === 'true' && !r.querySelectorAll('.token').length && parts(r).includes('Two'), 'until somebody asks for only what is built: then it is still there, and nothing moves to it');
  tap(w, find(r, 'Two')); ok(/Not built yet: in spring\./.test(r.querySelector('#panel').textContent), 'its panel says when'); tap(w, find(r, 'Four')); ok(/Not built yet, like Three around it\./.test(r.querySelector('#panel').textContent), 'and why');
  m.update({ onlyBuilt: false, text: t.replace(/  planned.*\n/g, '') }); w.tick(60); ok(button.hidden && !m.state.planned && !faint('.item').length && r.querySelector('#key [data-k="planned"]').hidden && r.querySelectorAll('.token').length, 'once all is built there is nothing to ask');
  m.update({ text: 'system Mine\nentity X\n  a: Y\n  b: Y[]\n    planned: in May\nentity Y\n  planned soon\n', place: { data: true } }); w.tick(5); const said = () => r.querySelector('#panel').textContent; ok(/a: Y, b: any number of Y \(not built yet\)/.test(said()) && /Not built yet\. Named by X/.test(said()) && button.hidden, 'the panel says so of a field and a type', said());
  m.update({ place: { data: true, type: 'X' } }); const of = said(); m.update({ place: { data: true, type: 'Y' } }); ok(/b: Y\[\] not built yet: in May/.test(of) && /Not built yet: soon\./.test(said()), 'and when', [of, said()]);
  m.update({ text: 'system Mine\nsteps: First, Second\nentity X\n  a: Y\n    planned: First\nentity Y\n', place: { data: true } }); w.tick(3); const faint_ = () => r.querySelectorAll('#layers .field.planned').length; ok(!r.querySelector('#step').hidden && faint_() === 1, 'the steps can be chosen beside the data model too'); m.update({ step: 'First' }); w.tick(3); ok(m.state.data && !faint_() && m.state.step === 1, 'and it follows them'); m.update({ step: null });
  m.update({ text: 'system Mine\nentity X\nserver An agent\n  queue Inbox\n  process Loop\nserver Builder\n  like: An agent\nserver S\nflow Go every 2s\n  S -> Builder: X\n', place: { node: 'Builder' } }); w.tick(5);
  ok(/Works likeAn agentWhat comes in and goes out takes the way through it: Inbox, Loop/.test(said()) && !r.querySelector('#key [data-k="like"]').hidden, 'what a part works like is a step away', said()); r.querySelector('#panel [data-enter="An agent"]').click(); w.tick(40); ok(m.state.at === 'An agent' && /What works like itBuilder/.test(said()), 'and the other way round', said());
  m.update({ place: { flow: 'Go' } }); const flow = said(); m.update({ place: { type: 'X' } }); ok(/The way through An agent/.test(flow) && /sent in Go, the way through An agent/.test(said()), 'a flow and a type say that it goes the way through the other', [flow, said()]);
  m.update({ text: 'system Mine\nentity X\ncontract Host\n  run: X\n  sleep: X\nserver Big\n  is: Host\nserver Small\n  is: Host\n    sleep: missing\n    run: in part, one by one\n', place: { node: 'Small' } }); w.tick(5); const ops = [...r.querySelectorAll('#panel .ops li')].map(x => `${x.className.trim()}=${x.querySelector('.how')?.textContent}`).join(); m.update({ place: { node: 'Big' } });
  ok(ops === 'part=in part: one by one,missing=missing' && /Could be swapped for Small, which has no sleep\./.test(said()), 'the panel says what a part lacks of its contract, and what it could be swapped for', [ops, said()]); m.destroy();
}
{ // a plan in steps
  const p = world(), { w, $ } = p, t = 'system Mine\nsteps: First, Second\nentity X\nserver One\nserver Old\n  until: Second\nserver Box\n  planned: First\n  process New\nserver Last\n  planned: Second\nflow Go every 1s\n  One -> Old: X\n  One -> New: X\n  One -> Last: X\n', m = mount($('#a'), { text: t }), r = p.inside($('#a')), q = s => r.querySelector(s), $$ = s => [...r.querySelectorAll(s)], with_ = c => $$(`#layers .item.${c}`).map(e => e.dataset.node).join(), pick = v => { q('#step').value = v; q('#step').dispatchEvent(new w.Event('change')); w.tick(3); }; w.tick(3);
  ok(m.state.steps.join() === 'Today,First,Second' && m.state.step === null && !q('#step').hidden && q('#built').hidden && q('#rest').hidden && $$('#step option').map(o => o.textContent).join() === 'The whole plan,Today,1. First,2. Second' && with_('planned') === 'New,Last' && !with_('past'), 'a list of the steps stands in for the button, and at first all of the plan is drawn', [m.state, with_('planned')]);
  pick('0'); ok(m.state.step === 0 && m.state.onlyBuilt && with_('planned') === 'New,Last' && !q('#rest').hidden, 'today');
  pick('1'); ok(m.state.step === 1 && !m.state.onlyBuilt && with_('planned') === 'Last' && !with_('past'), 'after the first step'); pick('2'); ok(!with_('planned') && with_('past') === 'Old' && !q('#key [data-k="past"]').hidden && q('#key [data-k="planned"]').hidden && !$$('.token').some(e => !e), 'after the second, with an outline of what is gone', with_('past'));
  w.tick(40); const ends = $$('.lane:not(.gone)').length; ok(ends && $$('.lane.gone').length, 'the line to it is drawn as gone');
  q('#rest').click(); w.tick(3); ok(m.state.hideRest && !parts(r).includes('Old') && parts(r).includes('New') && parts(r).includes('Last') && !$$('.lane.gone').length && q('#rest').getAttribute('aria-pressed') === 'true', 'the rest can be left out', parts(r));
  m.update({ step: 'today' }); w.tick(3); ok(parts(r).join() === 'One,Old' || parts(r).sort().join() === 'Old,One', 'at every step', parts(r)); m.update({ place: { at: 'Box' } }); w.tick(30); ok(m.state.at === 'Box' && with_('planned').includes('New'), 'whoever asks for what isn\'t there still gets to see it', parts(r)); m.update({ place: {} }); w.tick(30);
  const rows = () => $$('#panel [data-point]'); ok(rows().map(x => x.textContent).join('|') === 'TodayAs it is now|1. FirstNew: Box|2. SecondNew: Last. Gone: Old' && rows()[0].getAttribute('aria-current') === 'true', 'the panel says what each step does', rows().map(x => x.textContent)); rows()[2].click(); w.tick(3); ok(m.state.step === 2 && q('#step').value === '2', 'and leads to it'); rows()[2].click(); w.tick(3); ok(m.state.step === null && q('#rest').hidden && parts(r).length === 4, 'and back to the whole');
  m.update({ step: 2 }); m.update({ text: t.replace('First, Second', 'Zero, First, Second') }); w.tick(3); ok(m.state.step === 3 && !parts(r).includes('Old'), 'a step put in before it leaves the reader at theirs'); { const u = mount($('#c'), { text: t + 'server Some\n  planned\n', step: 'later' }); u.update({ text: t.replace('First, Second', 'First, Second, Third') + 'server Some\n  planned\n' }); ok(u.state.step === 4 && u.state.steps.at(-1) === 'Later', 'and later stays later'); u.destroy(); } tap(w, find(r, 'Last')); ok(/Not built yet: Second\./.test(q('#panel').textContent), 'a part says when it comes'); m.update({ hideRest: false }); tap(w, find(r, 'Old')); ok(/Goes away: Second\./.test(q('#panel').textContent), 'and when it goes');
  m.update({ text: t.replace(/^steps.*\n/m, '').replace(/  (until|planned).*\n/g, '') }); w.tick(3); ok(q('#step').hidden && q('#rest').hidden && q('#built').hidden && m.state.step === null && !m.state.steps.length, 'without a plan there is nothing to choose'); m.destroy();
  const s = mount($('#b'), { text: t, before: t.replace('steps: First, Second', 'steps: First'), step: 'First', hideRest: true }), R = p.inside($('#b')); w.tick(3); ok(s.state.step === 1 && !parts(R).includes('Last'), 'a host can start there'); R.querySelector('#changes').click(); w.tick(3); ok([...R.querySelectorAll('#panel .row')].some(x => x.tagName === 'DIV' && x.textContent === 'StepsFirst, Second. before: First'), 'and What changed tells of other steps'); s.destroy();
}
{ // groups of types
  const p = world(), { w, $ } = p, t = 'system Mine\ngroups:\n  First: A, Ask\n  Second: B\nentity A\n  b: B\nentity B\nentity C\n  a: A\nmessage Ask\n  a: A\nserver One\n', m = mount($('#a'), { text: t }), r = p.inside($('#a')), heads = () => [...r.querySelectorAll('#panel h4')].map(x => x.textContent).join(), chips = () => [...r.querySelectorAll('#panel .types')].map(x => x.textContent).join(); w.tick(3);
  ok(heads() === 'First,Second,Other types' && chips() === 'AAsk,B,C', 'the panel lists the types in their groups', [heads(), chips()]);
  r.querySelector('#data').click(); w.tick(30); const boxes = [...r.querySelectorAll('.frame')].map(g => { const b = g.querySelector('rect'); return { name: g.querySelector('text').textContent, x: +b.getAttribute('x'), y: +b.getAttribute('y'), w: +b.getAttribute('width'), h: +b.getAttribute('height') }; }), cards = [...r.querySelectorAll('.card')].map(c => { const [, x, y] = c.getAttribute('transform').match(/translate\((\S+) (\S+)\)/), s = c.querySelector('.sheet'); return { name: c.dataset.type, x: +x, y: +y, w: +s.getAttribute('width'), h: +s.getAttribute('height') }; }), home = c => boxes.filter(b => c.x > b.x && c.y > b.y && c.x + c.w < b.x + b.w && c.y + c.h < b.y + b.h).map(b => b.name).join();
  ok(cards.map(c => `${c.name}:${home(c)}`).sort().join() === 'A:First,B:Second,C:Other entities' && heads() === 'First,Second,Other entities' && r.querySelectorAll('#layers .rel').length === 2, 'and each has a frame of its own in the data model, with its cards in it', [boxes, cards]);
  ok(!boxes.some((a, i) => boxes.some((b, j) => i < j && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)), 'no two of them overlap'); tap(w, [...r.querySelectorAll('.card')].find(c => c.dataset.type === 'A')); ok(/In the group First\./.test(r.querySelector('#panel').textContent), 'a type says which one it is in');
  m.update({ text: t.replace(/^groups:\n.*\n.*\n/m, '') }); w.tick(3); ok(!r.querySelector('.frame') && !heads(), 'without groups it is drawn as ever'); m.destroy();
}
{ // lighting up
  const p = world(), { w, $ } = p, later = []; w.setTimeout = f => later.push(f); w.clearTimeout = () => {};
  const m = mount($('#a'), { text: 'system Mine\nserver One\n  process Two\n    actor Deep\nserver Three\n' }), r = p.inside($('#a')), lit = () => [...r.querySelectorAll('.lit')].map(e => e.parentElement.dataset.node).join(); w.tick(3);
  m.light(['Three', 'Nobody'], '#c05'); ok(lit() === 'Three' && find(r, 'Three').style.getPropertyValue('--lit') === '#c05', 'a part lights up by its name, in the colour asked for, and a name that isn\'t there does nothing', lit());
  m.light(['Deep']); ok(lit() === 'Two', 'one that is out of sight lights up what holds it, and the last ones go dark', lit());
  m.light(['One']); ok(!lit() && r.querySelector('[data-lit]').dataset.slab === 'One', 'a part that stands open lights up its floor');
  later.at(-1)(); ok(!lit() && !r.querySelector('[data-lit]'), 'after a moment it is over'); m.destroy(); m.light(['One']);
}
{ // a host that compares by itself
  const p = world(), { w, $ } = p, m = mount($('#a'), { text: 'system Mine\nserver One\n', before: 'system Mine\nserver Two\n', controls: 'play' }), r = p.inside($('#a')); w.tick(2);
  ok(!r.querySelector('#changes') && r.querySelector('#play'), 'a host with a button of its own leaves out What changed and keeps Pause');
  m.update({ comparing: true }); ok(m.state.comparing && parts(r).includes('Two'), 'and compares by itself'); r.querySelector('#play').click(); ok(!m.state.playing, 'while Pause works'); m.destroy();
}
{ // two at once
  const p = world(), { w, $ } = p, a = mount($('#a'), { text: text('new') }), b = mount($('#b'), { text: text('greenhouse'), theme: 'dark', panel: false }), A = p.inside($('#a')), B = p.inside($('#b'));
  w.tick(20); const before = B.querySelector('#crumbs').innerHTML;
  tap(w, find(A, 'Note keeper')); w.tick(3);
  ok(a.state.node === 'Note keeper' && b.state.node === null && B.querySelector('#crumbs').innerHTML === before, 'picking in one leaves the other alone');
  key(w, A.querySelector('#stage'), ' ');
  ok(!a.state.playing && b.state.playing, 'space pauses only the one that has the focus');
  ok(key(w, A.querySelector('#stage'), 'Escape').defaultPrevented && a.state.node === null, 'and Escape steps back in it');
  ok(!key(w, A.querySelector('#stage'), 'Escape').defaultPrevented, 'at the top, Escape is the page\'s again');
  key(w, w.document.body, ' '); ok(!key(w, w.document.body, 'Escape').defaultPrevented && b.state.playing && !a.state.playing, 'keys pressed elsewhere reach neither');
  ok(!w.document.querySelector('[id]:not(#a):not(#b):not(#c)') && !B.querySelector('#panel'), 'their ids stay inside them, and one has no panel');
  a.destroy(); w.tick(10); ok(p.frames() === 1 && B.querySelectorAll('.token').length > 0 && b.state.playing, 'when one goes, the other runs on'); b.destroy(); ok(p.frames() === 0, 'until it goes too');
}
{ // before and after, other documents, the panel somewhere else
  const p = world(), { w, $ } = p, asked = [], m = mount($('#a'), { text: text('chat'), before: was('chat'), documents, panel: $('#b'), onOpen: n => asked.push(n) }), r = p.inside($('#a')), side = p.inside($('#b'));
  w.tick(5);
  ok(!m.state.problems.length && m.state.differs && !r.querySelector('#panel') && side.querySelector('#panel h1').textContent === 'Live chat', 'the panel stands where the host wants it');
  ok(side.querySelector('#gb') && r.querySelector('#gb'), 'and has the colours it draws with');
  r.querySelector('#changes').click(); w.tick(3);
  ok(m.state.comparing && side.querySelector('#panel h2').textContent === 'What changed' && side.querySelector('.mk.added') && r.querySelector('.removed'), 'the reader can see what changed');
  m.update({ comparing: false }); w.tick(2); ok(!m.state.comparing && !r.querySelector('.removed'), 'and the host can turn it off');
  [...side.querySelectorAll('[data-open]')].find(b => b.dataset.open === 'Cloudflare').click(); ok(asked.join() === 'Cloudflare', 'asking for another document is up to the host');
  m.update({ before: null }); ok(!m.state.differs && r.querySelector('#changes').hidden, 'without a before there is nothing to compare');
  m.update({ documents: [] }); ok(m.state.problems.some(x => /no library called/.test(x.message)), 'without its library it says so');
  m.destroy(); ok(!$('#a').childNodes.length && !$('#b').childNodes.length, 'both places are cleared');
  const quiet = mount($('#a'), { text: text('chat'), documents, place: { flow: 'Send a message' } }); w.tick(1); ok(!p.inside($('#a')).querySelector('[data-open]'), 'nobody listening, so nothing offers to open'); quiet.destroy();
}
{ // a document that travels with another
  const p = world(), { w, $ } = p, t = 'system A\nwith library Shared\n  entity Order\n  message Place\n    order: Order\nuse Shared\nserver S\nserver T\nflow Go every 2s\n  S -> T: Place\n', m = mount($('#a'), { text: t, before: t.replace('  entity Order\n', '  entity Order\n    id: id\n'), documents: ['library Shared\nentity Order\n'], onOpen() {} }), r = p.inside($('#a')); w.tick(3);
  const rows = () => [...r.querySelectorAll('#panel .row')].map(x => `${x.tagName} ${x.textContent}`); ok(rows().includes("DIV The copy of Shared in here isn't the same as Shared itself") && rows().includes('DIV Shareda library that travels with this one'), 'the panel names a document that travels here, and offers no way to open it', rows());
  r.querySelector('#changes').click(); w.tick(2); ok(rows().includes('DIV Sharedthe copy in here reads differently') && rows().some(x => /^BUTTON Order/.test(x)), 'and says when the copy has changed', rows()); m.destroy();
}
{ // the data model
  const p = world(), { w, $ } = p, T = 'system Mine\nentity A\n  b: B\n  n: int\nentity B\n  c: C?\nentity C\nserver One\n  process Two\n  process Three\nflow F every 2s\n  Two -> Three: A\n', m = mount($('#a'), { text: T, before: T.replace('  n: int\n', '') }), r = p.inside($('#a')); w.tick(3);
  const cards = () => [...r.querySelectorAll('#layers .card')].map(e => e.dataset.type), card = n => [...r.querySelectorAll('.card')].find(e => e.dataset.type === n), on = s => [...r.querySelectorAll(s + '.on')].length, button = r.querySelector('#data');
  m.update({ place: { at: 'One' } }); w.tick(30); button.click(); w.tick(30);
  ok(m.state.data && cards().join() === 'A,B,C' && !parts(r).length && r.querySelectorAll('#layers .rel').length === 2 && crumbs(r) === 'Mine/Data model' && button.getAttribute('aria-pressed') === 'true', 'a button opens the data model', [cards(), crumbs(r)]);
  const key_ = [...r.querySelectorAll('#key [data-k]')].filter(x => !x.hidden).map(x => x.dataset.k).join(), said = [...r.querySelectorAll('#panel .row small')].map(x => x.textContent);
  ok(r.querySelector('#play').hidden && key_ === 'one,maybe,many' && said[0] === 'b: B' && said[1] === 'c: C or none. Named by A', 'nothing moves in it, and the key and the panel say what the lines mean', [key_, said]);
  tap(w, card('A')); ok(m.state.type === 'A' && m.state.data && r.querySelector('#panel h2').textContent === 'A' && on('.rel') === 1 && on('.card') === 2, 'picking an entity shows it, with what it names');
  m.update({ text: T + '# more\n' }); w.tick(3); ok(m.state.data && m.state.type === 'A' && on('.card') === 2, 'a change in the text leaves the reader there');
  m.light(['C', 'Two'], '#c05'); ok([...r.querySelectorAll('.lit')].map(e => e.parentElement.dataset.type).join() === 'C', 'an entity lights up in it, a part doesn\'t');
  r.querySelector('#changes').click(); w.tick(3); ok(m.state.data && m.state.comparing && r.querySelectorAll('.field.added').length === 1, 'What changed stays in it'); r.querySelector('#changes').click(); w.tick(3);
  key(w, r.querySelector('#stage'), 'Escape'); key(w, r.querySelector('#stage'), 'Escape'); w.tick(30); ok(!m.state.data && !r.querySelector('.card') && parts(r).length, 'Escape leads out of it again', m.state);
  m.update({ place: { at: 'One' } }); w.tick(30); button.click(); w.tick(30); button.click(); w.tick(30); ok(!m.state.data && m.state.at === 'One' && parts(r).includes('Two'), 'and the button to where the reader was');
  m.update({ place: { data: true, type: 'B' } }); w.tick(30); ok(m.state.data && m.state.type === 'B' && m.state.at === null, 'the host can lead there'); r.querySelector('#crumbs button').click(); w.tick(30); ok(!m.state.data && m.state.at === null, 'and the name of the system leads to the top');
  m.update({ place: { data: true } }); m.update({ text: 'system Mine\nserver One\n' }); ok(!m.state.data && button.hidden, 'without entities there is none');
  m.update({ text: 'system Mine\nentity A\n  n: int\n' }); ok(m.state.data && cards().join() === 'A', 'a system that is only its entities so far opens on them'); m.destroy();
}
{ // a design, and what does it
  const p = world(), { w, $ } = p, m = mount($('#a'), { text: text('lockers-on-cell'), documents }), r = p.inside($('#a')), h = () => [...r.querySelectorAll('#panel h3')].map(x => x.textContent), row = s => [...r.querySelectorAll('#panel .row')].find(x => x.textContent.startsWith(s)); w.tick(3);
  ok(h().includes('How it does Parcel lockers') && /by Letter queue. 1 thing lost/.test(row('Letters to send').textContent) && /nothing here does it/.test(row('Undelivered').textContent) && !h().includes('Worth a look'), 'the panel lists the parts of the design, with what does them', r.querySelector('#panel').textContent);
  row('Letters to send').click(); w.tick(30); ok(m.state.does === 'Letters to send' && parts(r).join() === ' Letters to send,Letter queue' && ['What it asked for', 'What does it here', 'What was lost', 'What is different'].every(x => h().includes(x)) && crumbs(r) === 'Parcel lockers on Cell/Letters to send, in Parcel lockers' && !r.querySelector('#key [data-k="does"]').hidden, 'one of them has a view of its own', [parts(r), h(), crumbs(r)]);
  tap(w, find(r, ' Letters to send')); ok(m.state.does === 'Letters to send', 'its own part leads nowhere'); tap(w, find(r, 'Letter queue')); w.tick(30); ok(!m.state.does && m.state.at === 'Locker app' && m.state.node === 'Letter queue' && h().includes('Does, in Parcel lockers'), 'and what does it leads to where it stands', m.state);
  row('Letters to send').click(); w.tick(30); key(w, r.querySelector('#stage'), 'Escape'); w.tick(30); ok(!m.state.does && !m.state.at, 'Escape leads back');
  m.update({ place: { does: 'Undelivered' } }); w.tick(30); ok(m.state.does === 'Undelivered' && parts(r).length === 1 && /Nothing yet/.test(r.querySelector('#panel').textContent), 'the host can lead there too'); m.update({ text: text('new') }); ok(!m.state.does, 'until there is no such part'); m.destroy();
}
{ // finding something, and moving by keyboard
  const p = world(), { w, $ } = p, T = 'system Mine\nentity A\n  n: int\nentity Loose\nserver One\n  process Two\n    state: open doors\n    actor Deep\n  process Three\nserver Four\nflow Go every 2s\n  Deep -> Three: A\nflow Far every 2s\n  Three -> Four: A\n', m = mount($('#a'), { text: T }), r = p.inside($('#a')), box = r.querySelector('#find'), input = box.querySelector('input'), stage = r.querySelector('#stage'); w.tick(3);
  const open = () => box.hasAttribute('open'), rows = () => [...box.querySelectorAll('.hit b')].map(x => x.textContent), type = t => { input.value = t; input.dispatchEvent(new w.Event('input', { bubbles: true })); }, on = () => box.querySelector('[aria-selected=true] b')?.textContent;
  ok(!open() && key(w, stage, '/').defaultPrevented && open() && r.activeElement === input && !rows().length, 'a stroke opens a box to type in');
  type('t'); ok(rows().join() === 'Two,Three' && on() === 'Two' && input.getAttribute('aria-activedescendant') === 'hit0', 'what fits is listed as one types', rows());
  ok(!key(w, input, ' ').defaultPrevented && m.state.playing, 'a space in it is a space'); key(w, input, 'ArrowDown'); key(w, input, 'ArrowDown'); ok(on() === 'Three', 'the arrows choose'); key(w, input, 'ArrowUp'); ok(on() === 'Two', 'both ways');
  type('deep'); key(w, input, 'Enter'); w.tick(30); ok(!open() && m.state.at === 'Two' && m.state.node === 'Deep' && parts(r).includes('Deep') && r.activeElement === stage, 'Enter goes to the level where it stands, with the keys back in the drawing', m.state);
  r.querySelector('#look').click(); ok(open() && rows().join() === 'Deep', 'the button does it too, and the last ones are there to go back to', rows()); key(w, input, 'Escape'); ok(!open() && m.state.node === 'Deep', 'Escape only closes it');
  key(w, stage, 'k'); ok(!open(), 'a letter is not enough'); { const e = new w.KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true, composed: true, cancelable: true }); stage.dispatchEvent(e); ok(open() && e.defaultPrevented, 'with Control or Command it is'); }
  type('far'); box.querySelector('.hit').click(); w.tick(30); ok(m.state.flow === 'Far' && !open(), 'a flow is opened'); m.find(); type('open doors'); ok(/holds open doors/.test(box.querySelector('.hit').textContent), 'it says what else fits');
  { const e = new w.KeyboardEvent('keydown', { key: 'Enter', metaKey: true, bubbles: true, cancelable: true }); input.dispatchEvent(e); } w.tick(30); ok(m.state.at === 'Two' && m.state.node === null, 'with Command, Enter steps inside it', m.state);
  m.find(); type('a'); const a = rows().indexOf('A'); for (let i = 0; i < a; i++) key(w, input, 'ArrowDown'); key(w, input, 'Enter'); w.tick(30); ok(m.state.type === 'A' && r.querySelector('#layers .lane.on, #layers .item.on'), 'a type lights up where it travels', m.state);
  m.find(); type('loose'); key(w, input, 'Enter'); ok(m.state.type === 'Loose', 'or is only shown, if it travels nowhere'); m.find(); type('zzz'); ok(!rows().length && /Nothing here has zzz/.test(box.textContent), 'nothing is said to be nothing'); key(w, input, 'Enter'); ok(open(), 'and leads nowhere'); tap(w, stage); ok(!open(), 'a press on the drawing closes it');
  m.find(); type('<b>x</b>'); ok(!box.querySelector('p b'), 'what is typed is never run'); m.find(); key(w, input, 'Escape');
  m.update({ place: {} }); w.tick(30); const seen = new Set(); for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowDown']) { ok(key(w, stage, k).defaultPrevented && m.state.node, `${k} picks a part`); seen.add(m.state.node); } ok(seen.size > 1, 'the arrows go from part to part', [...seen]);
  m.update({ place: { node: 'Two' } }); key(w, stage, 'Enter'); w.tick(30); ok(m.state.at === 'Two' && m.state.node === null, 'Enter steps inside'); ok(key(w, stage, 'Backspace').defaultPrevented && m.state.at === 'One' && m.state.node === 'Two', 'Backspace comes out again, to where it was', m.state); w.tick(30);
  key(w, stage, 'Backspace'); w.tick(30); ok(m.state.at === null && !key(w, stage, 'Backspace').defaultPrevented, 'until there is nothing around it');
  const at = () => { w.tick(2); return r.querySelector('#layers').lastElementChild.getAttribute('transform'); }, was = at(); key(w, stage, '+'); ok(at() !== was, 'plus zooms'); key(w, stage, 'f'); ok(at() === was, 'and f fits it again');
  const before = m.state.node; key(w, r.querySelector('#panel'), 'ArrowDown'); key(w, r.querySelector('#play'), 'ArrowDown'); key(w, r.querySelector('#play'), ' '); ok(m.state.node === before && m.state.playing, 'in the panel and on a button, keys keep their own meaning');
  m.update({ place: { data: true } }); w.tick(30); key(w, stage, 'ArrowRight'); ok(m.state.type === 'A' || m.state.type === 'Loose', 'in the data model they go from card to card', m.state); m.destroy();
  const q = mount($('#b'), { text: T, keys: false }), R = p.inside($('#b')); ok(!key(w, R.querySelector('#stage'), '/').defaultPrevented && !R.querySelector('#find').hasAttribute('open'), 'a host can do without the keys'); ok(q.press(new w.KeyboardEvent('keydown', { key: '/' })) && R.querySelector('#find').hasAttribute('open') && !q.press(new w.KeyboardEvent('keydown', { key: 'x' })), 'and hand over its own'); q.destroy(); ok(!q.press(new w.KeyboardEvent('keydown', { key: '/' })), 'until it is gone');
}
{ // following the lines
  const p = world(), { w, $ } = p, T = 'system Mine\nentity A\nmessage Ask\n  a: A\nserver One\n  process Two\n    actor Deep\n    actor Idle\n  process Three\nserver Four\n  process Five\nserver Six\nflow Go every 2s\n  Deep -> Three: Ask\n  Three -> Five: A\nflow Far every 2s\n  Six -> Deep: A\n', m = mount($('#a'), { text: T }), r = p.inside($('#a')), stage = r.querySelector('#stage'); w.tick(3);
  const row = s => [...r.querySelectorAll('#panel .row')].find(x => x.textContent.startsWith(s)), lit = () => [...r.querySelectorAll('#layers .item.on')].map(e => e.dataset.node).sort().join(), h = () => r.querySelector('#panel h2')?.textContent || '';
  m.update({ place: { node: 'Deep' } }); w.tick(30); ok(/2 parts, up to 2 steps away/.test(row('What it reaches').textContent) && /1 part, all one step away/.test(row('What reaches it').textContent), 'a part says how far its lines lead', r.querySelector('#panel').textContent);
  row('What it reaches').click(); w.tick(30); ok(m.state.from === 'Deep' && m.state.node === null && h() === 'What Deep reaches' && row('Three').textContent === 'ThreeAsk from Deep. In One' && row('Five').textContent === 'FiveA from Three. In Four', 'the panel lists them, nearest first, with how one gets there', [m.state, r.querySelector('#panel').textContent]);
  ok(lit() === 'Deep,Three', 'on this level they are lit', lit()); m.update({ place: { at: 'One', from: 'Deep' } }); key(w, stage, 'Backspace'); w.tick(30); key(w, stage, 'Backspace'); w.tick(30);
  ok(m.state.at === null && m.state.from === 'Deep' && /Five/.test(lit()) && !/Six/.test(lit()) && /What Deep reaches/.test(crumbs(r) + r.querySelector('#crumbs').textContent), 'and on the ones around it too', [lit(), m.state]);
  key(w, stage, 'Escape'); key(w, stage, 'Escape'); ok(m.state.from === null && !r.querySelector('#layers .on') && !/reaches/.test(r.querySelector('#crumbs').textContent), 'Escape ends it', m.state);
  m.update({ place: { to: 'Five' } }); ok(m.state.to === 'Five' && h() === 'What reaches Five' && ['Three', 'Deep', 'Six'].every(row) && !row('Idle') && row('Deep').textContent.startsWith('DeepAsk to Three'), 'the other way it is what leads there', r.querySelector('#panel').textContent);
  row('Six').click(); w.tick(30); ok(m.state.node === 'Six' && m.state.to === 'Five', 'one of them can be looked at'); key(w, stage, 'Escape'); ok(m.state.to === 'Five' && h() === 'What reaches Five', 'and Escape leads back to the rest');
  m.update({ text: T.replace('  Six -> Deep: A\n', '  Six -> Five: A\n') }); ok(row('Six') && /A to Five/.test(row('Six').textContent), 'it follows a change in the text'); m.update({ text: T.replace('  process Five\n', '').replace('  Three -> Five: A\n', '') }); ok(m.state.to === null, 'until its part is gone'); m.update({ text: T, place: {} }); w.tick(3);
  m.update({ place: { from: 'Six' } }); [...r.querySelectorAll('[data-stop]')][0].click(); ok(m.state.from === null, 'there is a button for that too'); m.update({ place: { from: 'Six' } }); m.update({ place: { flow: 'Go' } }); ok(m.state.from === null && m.state.flow === 'Go', 'and a flow is something else'); m.update({ place: {} }); w.tick(30);
  tap(w, r.querySelector('#layers .lane')); ok(m.state.node === null && m.state.type === null && / and /.test(h()) && r.querySelectorAll('#panel [data-link]').length && r.querySelector('#layers .lane.on'), 'a line shows all that runs along it', r.querySelector('#panel').textContent); key(w, stage, 'Escape'); ok(!/ and /.test(h()) && !r.querySelector('#layers .on'), 'until Escape');
  const right = el => { const e = new w.Event('contextmenu', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; }; ok(right(find(r, 'Two')) && m.state.node === 'Two' && m.state.at === null, 'a right click picks what a click would open'); ok(right([...r.querySelectorAll('[data-slab]')].find(e => e.dataset.slab === 'One')) && m.state.node === 'One' && r.querySelector('.slab.picked') && lit() === 'Five,Six,Three,Two' , 'also a whole floor, with the lines of all that stands on it', [m.state, lit()]); ok(!right(stage), 'and elsewhere it is the browser\'s');
  const name = [...r.querySelectorAll('#panel .port [data-show]')].find(b => b.textContent === 'Six'); name.click(); ok(m.state.node === 'Six', 'the names beside a message lead to who it is', m.state); m.destroy();
}
{ // kinds of lines that are put away
  const p = world(), { w, $ } = p, T = 'system Mine\nentity A\nserver One\nserver Two\nserver Three\nflow Go every 1s\n  One -> Two: A\n  Two <- Three: A\n', m = mount($('#a'), { text: T }), r = p.inside($('#a')), button = r.querySelector('#lines'), choice = r.querySelector('#choice'), lanes = () => [...new Set([...r.querySelectorAll('#layers .lane:not(.hid)')].map(e => e.getAttribute('class').split(' ')[1]))].sort().join(), box = v => choice.querySelector(`[value="${v}"]`), set = (v, on) => { box(v).checked = on; box(v).dispatchEvent(new w.Event('change', { bubbles: true })); }; w.tick(60);
  ok(!button.hidden && choice.hidden && lanes() === 'message,read', 'a button for the lines, and all of them drawn'); button.click(); ok(!choice.hidden && [...choice.querySelectorAll('label')].map(x => x.textContent).join() === 'Sends1,Reads1', 'it lists the kinds there are, with how many', choice.textContent);
  const at = () => find(r, 'Three').getAttribute('transform'), was = at(); set('read', false); w.tick(3); ok(lanes() === 'message' && at() === was && m.state.hide.join() === 'read' && button.textContent === 'Lines, 1 hidden' && !box('read').checked && r.querySelectorAll('#layers .road.hid').length === 1, 'one of them goes, and the parts stay', [lanes(), m.state.hide, button.textContent]);
  w.tick(90); ok(![...r.querySelectorAll('.chip')].some(c => c.dataset.r === r.querySelector('.road.hid').dataset.road) && r.querySelectorAll('.token').length, 'with its words and with what moves along it'); tap(w, find(r, 'Three')); ok(!/What it reaches/.test(r.querySelector('#panel').textContent), 'and it isn\'t followed');
  m.update({ text: T + 'server Four\n' }); ok(lanes() === 'message' && m.state.hide.length === 1, 'a new text keeps it so'); choice.hidden = false; r.querySelector('[data-all]').click(); ok(lanes() === 'message,read' && !m.state.hide.length && button.textContent === 'Lines', 'all come back at once');
  m.update({ hide: ['message', 'nonsense'] }); ok(lanes() === 'read' && m.state.hide.join() === 'message', 'the host can do it too'); tap(w, r.querySelector('#stage')); ok(choice.hidden, 'a press on the drawing closes the list'); m.update({ hide: [], text: T.replace('  Two <- Three: A\n', '') }); ok(button.hidden, 'with one kind there is nothing to choose'); m.destroy();
  const q = mount($('#b'), { text: T, hide: ['read'] }); w.tick(2); ok(q.state.hide.join() === 'read' && p.inside($('#b')).querySelector('.lane.hid'), 'or from the start'); q.destroy();
}
{ // through a flow, one step at a time
  const p = world(), { w, $ } = p, T = 'system Mine\nentity A\nmessage Ask\n  a: A\ncontract Desk\n  ask: Ask -> A\nserver One\nserver Two\n  is: Desk\n  note: Looks first\nqueue Jobs\ndatabase Three\nflow Go every 1s\n  One -> Two: Ask by ask\n  Two <- Three: A\n  Two -> Jobs: A\n  Jobs -> Three: A\nflow Later when Jobs gets A\n  Jobs -> One: A\n', m = mount($('#a'), { text: T, place: { flow: 'Go' } }), r = p.inside($('#a')), stage = r.querySelector('#stage'), panel = () => r.querySelector('#panel').textContent, bar = r.querySelector('#walk'), lit = () => [...r.querySelectorAll('#layers .item.on')].map(e => e.dataset.node).sort().join(), press_ = s => r.querySelector(s).click(); w.tick(40);
  ok(bar.hidden && /Walk through it, 4 steps/.test(panel()) && /That sets off.*Later/.test(panel()), 'a flow says how many steps it has and what it sets off', panel()); press_('#panel [data-walk="0"].go'); w.tick(3);
  ok(m.state.line === 1 && lit() === 'One,Two' && /1 of 4\. One → Two/.test(panel()) && /Sends Ask by ask: Ask -> A/.test(panel()) && /Two: Looks first/.test(panel()) && bar.textContent.includes('1 of 4') && !/That sets off/.test(panel()), 'the first one, by itself and in words', [m.state.line, lit(), panel()]);
  const tokens = () => [...r.querySelectorAll('.token')]; ok(tokens().length === 1 && tokens()[0].dataset.type === 'Ask' && !tokens()[0].style.opacity.startsWith('.'), 'only what it sends is on its way', tokens().length); let gone_ = 0, seen = 0; for (let i = 0; i < 160; i++) { w.tick(1); if (tokens().length) seen++; else gone_++; } ok(seen > 60 && gone_ > 20 && m.state.line === 1, 'again and again', [seen, gone_]);
  ok(key(w, stage, 'ArrowRight').defaultPrevented && m.state.line === 2 && lit() === 'Three,Two' && /Two reads Three/.test(panel()), 'an arrow goes on'); press_('#walk [data-walk=on]'); ok(m.state.line === 3 && /That sets off.*Later/.test(panel()), 'so does the button, and it says what this one sets off', panel()); key(w, stage, 'ArrowRight'); key(w, stage, 'ArrowRight'); ok(m.state.line === 4 && r.querySelector('#walk [data-walk=on]').disabled, 'up to the last'); key(w, stage, 'ArrowLeft'); ok(m.state.line === 3, 'and back');
  m.update({ playing: false }); w.tick(3); const x = tokens()[0].getAttribute('transform'); w.tick(30); ok(tokens().length === 1 && tokens()[0].getAttribute('transform') === x, 'paused, it stands halfway'); m.update({ playing: true });
  tap(w, find(r, 'Jobs')); ok(m.state.node === 'Jobs' && m.state.line === 3, 'a part can be looked at meanwhile'); key(w, stage, 'Escape'); ok(m.state.node === null && m.state.line === 3, 'and Escape leads back to the step');
  m.update({ text: T + 'server Four\n' }); ok(m.state.line === 3, 'a change in the text leaves the reader there'); m.update({ text: T.replace('  Two -> Jobs: A\n  Jobs -> Three: A\n', '') }); ok(m.state.line === null && m.state.flow === 'Go', 'unless there is no such step'); m.update({ text: T, place: { flow: 'Go', line: 2 } }); w.tick(3); ok(m.state.line === 2, 'the host can lead there');
  key(w, stage, 'Escape'); ok(m.state.line === null && m.state.flow === 'Go' && bar.hidden, 'Escape ends it'); w.tick(60); ok(tokens().length > 0, 'and all runs again'); m.destroy();
}
{ // the edges
  const p = world(), { w, $ } = p; let said = ''; try { mount(null, { text: '' }); } catch (e) { said = e.message; } ok(/needs an element/.test(said), 'no element, a plain message');
  const m = mount($('#a'), { text: '' }), r = p.inside($('#a')); w.tick(3); ok(crumbs(r) === 'Untitled', 'an empty text draws an empty ground');
  m.update({ text: 'system <img src=x onerror=alert(1)>\nabout <b>bold</b>\nserver <script>x</script>\n' }); w.tick(3);
  ok(!r.querySelector('img,script,b.x') && !r.querySelector('#panel p b') && crumbs(r).startsWith('<img'), 'what a text says is shown, never run'); m.destroy();
  const wheel = (el, more) => { const e = new w.Event('wheel', { bubbles: true, cancelable: true }); Object.assign(e, { deltaX: 0, deltaY: 60, clientX: 9, clientY: 9, ...more }); el.dispatchEvent(e); return e.defaultPrevented; };
  const shares = mount($('#a'), { text: text('new') }), keeps = mount($('#b'), { text: text('new'), scroll: 'drawing' }), S = p.inside($('#a')).querySelector('#stage');
  ok(!wheel(S) && wheel(S, { ctrlKey: true }) && wheel(p.inside($('#b')).querySelector('#stage')), 'the wheel scrolls the page, unless the drawing was given it'); S.focus(); ok(wheel(S), 'or the reader is in it'); shares.destroy(); keeps.destroy();
}
console.log('all good');
process.exit(0);
