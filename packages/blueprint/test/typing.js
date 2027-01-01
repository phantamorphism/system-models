// Text, to type and paste in: what becomes of two people's words, what is said of those that a graph doesn't keep, and the
// editor itself in a simulated page, over the pack as the server runs it. Without Blueprint.
import { JSDOM } from 'jsdom';
import { documents } from '../../examples/read.js';
import { systemModels } from '../dist/core.js';
import { fromText, toText } from '../src/graph.js';
import { STALE, lost, merge, told } from '../src/typing.js';

const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const all = documents.map(d => d.text), stored = text => { const r = fromText(text, { documents: all }); return toText({ ...r.graph, uses: r.uses, kinds: r.kinds }).text; };

{ // two people, one text
  const t = (...l) => l.join('\n') + '\n', base = t('a', 'b', 'c', 'd', 'e');
  ok(merge(base, t('a', 'B', 'c', 'd', 'e'), t('a', 'b', 'c', 'D', 'D2', 'e')) === t('a', 'B', 'c', 'D', 'D2', 'e'), 'what two people changed in different lines comes together');
  ok(merge(base, t('a', 'B', 'c', 'd', 'e'), t('a', 'X', 'c', 'd', 'e')) === null && merge(base, t('a', 'B', 'c', 'd', 'e'), t('a', 'X', 'c', 'D', 'e'), true) === t('a', 'B', 'c', 'D', 'e'), 'the same line is for them to decide, and then only that line');
  ok(merge(t('server A', 'server B'), t('server A', '# mine', 'server B'), t('server A', '  note: theirs', 'server B')) === t('server A', '  note: theirs', '# mine', 'server B'), 'what belongs to the line above stays with it');
  let seed = 7; const any = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, change = (lines, k) => { const out = [...lines]; for (let i = 0; i < k; i++) { const at = any(out.length + 1); if (any(3)) out.splice(at, 0, `new ${any(1000)}`); else out.splice(at, 1 + any(3)); } return out; };
  for (let i = 0; i < 4000; i++) {
    const o = Array.from({ length: 1 + any(12) }, () => `l${any(6)}`), a = change(o, any(4)), b = change(o, any(4)), T = l => l.join('\n'); // lines that occur more than once, too
    if (merge(T(o), T(a), T(o)) !== T(a) || merge(T(o), T(o), T(b)) !== T(b) || merge(T(o), T(a), T(a)) !== T(a)) ok(false, 'with one side alone, that side comes out', [o, a, b, merge(T(o), T(a), T(o)), merge(T(o), T(o), T(b)), merge(T(o), T(a), T(a))]);
    const top = ['x', 'y', 'z'], m = merge(T([...o, ...top, ...o]), T([...a, ...top, ...o]), T([...o, ...top, ...b])); if (m !== null && m !== T([...a, ...top, ...b]) && ![...a, ...b].some(l => top.includes(l)) && new Set(o).size === o.length) ok(false, 'two halves, each changed by somebody else', [o, a, b, m]);
    const won = merge(T(o), T(a), T(b), true); if (won === null || a.some(l => l.startsWith('new') && !won.split('\n').includes(l))) ok(false, 'whoever wins keeps every line of their own', [o, a, b, won]);
  }
  ok(true, 'and 4,000 random ones lose nothing');
}
{ // what isn't kept
  const text = '# At the top\nsystem S\n\nserver B # fast\n  note: Waits for #12\ndatabase  D\nentity X\n  id: id\n\nflow F every 3s\n  B -> D: X\n', says = told(lost(text, stored(text)));
  ok(says === '2 comments are left out (lines 1, 4) and the lines stand in another order', 'comments and another order are told, and a note that only looks like one isn\'t', [says, stored(text)]);
  const few = 'system S\n\nserver A\n  state: one\n  state: two\n\nflow F every 2s\n'; ok(told(lost(few, stored(few))) === 'lines 4, 7 are not kept or stand in other words', 'and so is a line that says nothing yet, or something twice', [told(lost(few, stored(few))), stored(few)]);
  for (const d of documents.filter(d => d.kind === 'system')) { const s = stored(d.text); if (stored(s) !== s || told(lost(s, s))) ok(false, `${d.name}: what is stored comes back the same`); const l = lost(d.text, s), n = d.text.split('\n').filter(x => x.trim()).length; if (l.comments.length + l.otherwise.length > n / 2) ok(false, `${d.name}: most of it is kept as it was`, l); }
  ok(true, 'what is stored comes back the same, for every example');
}

// ---- The editor ----
const { packs: [pack], views: [script] } = systemModels({}, (_, o) => o), wait = ms => new Promise(r => setTimeout(r, ms)), OWN = 'vocab.own.json';
function open(text, more = {}) {
  const dom = new JSDOM('<!DOCTYPE html><body><div id="at"></div></body>', { runScripts: 'outside-only' }), w = dom.window, views = {}, base = Object.assign({}, ...pack.layers.map(l => l.kinds));
  const made = (graph, kinds) => ({ graph, vocab: { kinds: { ...base, ...kinds }, origin: { kinds: { ...Object.fromEntries(Object.keys(base).map(k => [k, 'a library'])), ...Object.fromEntries(Object.keys(kinds).map(k => [k, OWN])) } } } });
  const describe = (was, given) => { const r = pack.commands.describe.run(was, given); return made(JSON.parse(JSON.stringify(r.graph)), r.kinds); };
  w.blueprint = { view: v => { views[v.id] = v; }, look() {} }; w.eval(script);
  const p = { w, sent: [], editable: true, theme: 'light', here: describe(made({ project: { name: 'x' }, nodes: [], edges: [], flows: [] }, {}), { text }), before: null, ...more };
  const now = () => ({ ...w.JSON.parse(JSON.stringify({ ...p.here, before: p.before, editable: p.editable, theme: p.theme })), issues: [], walks: [], place: {}, changed: null });
  p.show = () => p.it?.update(now());
  p.others = (old, next) => { const is = p.stored(); if (!is.includes(old)) throw new Error(`${old} isn't in\n${is}`); p.here = describe(p.here, { text: is.replace(old, next), was: undefined }); if (!p.slow) p.show(); };
  p.stored = () => pack.queries.text.run(p.here);
  p.api = { moved() {}, open() {}, async run(command, input) { p.sent.push(input); await p.held; if (p.refuse) return { ok: false, text: p.refuse }; try { p.here = describe(p.here, input); } catch (e) { return { ok: false, text: e.message }; } if (!p.late) p.show(); return { ok: true, text: '' }; } };
  p.mount = () => { w.document.querySelector('#at').replaceChildren(); p.it = views.text.mount(w.document.querySelector('#at'), now(), p.api); }; p.leave = () => { p.it.end(); p.it = null; };
  p.mount(); p.area = w.document.querySelector('textarea'); p.type = v => { p.area.value = v; p.area.oninput(); }; p.pause = async () => { p.area.onblur(); await wait(5); };
  p.says = () => { const s = w.document.querySelector('.says'); return s.hidden ? '' : s.querySelector('span').textContent; }; p.press = async name => { const b = [...w.document.querySelectorAll('.says button')].find(b => b.textContent === name && !b.hidden); if (!b) ok(false, `there is a button ${name}`, p.says()); b.click(); await wait(5); };
  return p;
}
const S = 'system S\n\nentity X\n\nserver A\nserver B\ndatabase D\n\nflow F every 3s\n  A -> D: X\n';
{
  const p = open(S); ok(p.area.value === S && !p.area.readOnly && !p.says() && p.stored() === S, 'the system stands there as text, to type in');
  const ids = () => p.here.graph.nodes.map(n => n.id).join(), had = ids(); p.type(S.replace('server B\n', 'server B\n  note: Spare\n')); await p.pause(); ok(/note: Spare/.test(p.stored()) && p.sent.length === 1 && ids() === had && !p.says(), 'what is typed becomes the graph, and the parts stay who they are', p.says());
  await p.pause(); ok(p.sent.length === 1, 'and is sent once');
  const big = documents.find(d => d.id === 'photos').text; p.type(big); await p.pause(); ok(p.stored() === stored(big) && p.here.graph.project.name === 'Photo sharing' && p.area.value === big, 'a whole document can be pasted in the place of another, and stays in the field as it was');
  ok(/^Saved as a graph, and there 2 comments are left out \(lines \d+, \d+\)/.test(p.says()) || /comments? (is|are) left out/.test(p.says()), 'and what a graph doesn\'t keep is said', p.says());
  const mine = p.area.value; p.leave(); p.mount(); ok(p.area.value === mine && /left out/.test(p.says()), 'it is still there after a look at another view'); await p.press('Show it as it is stored'); ok(p.area.value === p.stored() && !p.says() && p.sent.length === 2, 'until they want to see what is stored');
}
{
  const p = open(S); p.type(S + 'What?\n'); await p.pause(); ok(!p.sent.length && /^Not saved yet\. Line 11: can't read "What\?"$/.test(p.says()) && p.area.value.endsWith('What?\n'), 'a line that can\'t be read is pointed out as it is in System models, and nothing is lost or sent', p.says());
  await p.press('Show it'); ok(p.area.value.slice(p.area.selectionStart, p.area.selectionEnd) === 'What?', 'a press leads to it'); p.leave(); p.mount(); ok(/Line 11/.test(p.says()) && p.area.value.endsWith('What?\n'), 'and it waits while they look at the drawing');
  p.others('server B\n', 'server B\n  note: Theirs\n'); ok(/note: Theirs/.test(p.area.value) && p.area.value.endsWith('What?\n') && /Line 12/.test(p.says()), 'what somebody else changes goes in around it', p.area.value);
  p.type(p.area.value.replace('What?\n', '')); await p.pause(); ok(p.area.value === p.stored() && !p.says(), 'until it can be read');
  for (const [t, why] of [['', /line that names it/], ['library L\nentity X\n', /this is a library/]]) { p.type(t); await p.pause(); ok(p.sent.length === 0 && why.test(p.says()), `${t ? 'a library' : 'an empty field'} changes nothing`, p.says()); }
}
{
  const p = open(S), C = S.replace('server A\n', '# The first\nserver A\n'); p.type(C); await p.pause(); ok(!p.sent.length && /a comment is left out \(line 5\)/.test(p.says()) && p.area.value === C, 'a comment alone changes nothing, and is said not to be kept', p.says());
  p.others('server B\n', 'server Bee\n'); ok(p.area.value === C.replace('server B\n', 'server Bee\n') && /left out/.test(p.says()), 'a change by somebody else leaves it in the field', p.area.value);
  p.type(p.area.value.replace('server Bee\n', 'server Mine\n')); p.others('server Bee\n', 'server Theirs\n'); ok(/same lines/.test(p.says()) && /server Mine/.test(p.area.value), 'the same line changed by both is asked about', p.says()); await p.pause(); ok(!p.sent.length && /server Theirs/.test(p.stored()), 'and nobody is written over');
  await p.press('Keep mine'); ok(/server Mine/.test(p.stored()) && /# The first/.test(p.area.value), 'mine, when they say so', p.stored());
  p.type(p.area.value.replace('server Mine\n', 'server M\n')); p.others('server Mine\n', 'server T\n'); await p.press('Drop mine'); ok(p.area.value === p.stored() && /server T/.test(p.stored()), 'or theirs');
}
{ // at the same moment
  const p = open(S); p.slow = true; p.others('server B\n', 'server Bee\n'); p.type(S.replace('server A\n', 'server A\n  note: Mine\n')); await p.pause(); ok(!/Mine/.test(p.stored()) && /server Bee/.test(p.stored()) && p.sent.length === 1 && /note: Mine/.test(p.area.value), 'what was written from an older text writes over nothing'); p.slow = false; p.show(); await wait(5);
  ok(/note: Mine/.test(p.stored()) && /server Bee/.test(p.stored()) && p.area.value === p.stored() && !p.says(), 'and goes in once the newer one is there', [p.stored(), p.says()]);
  let go; p.held = new Promise(r => { go = r; }); p.type(p.area.value.replace('server Bee\n', 'server Bea\n')); p.area.onblur(); p.type(p.area.value.replace('Mine', 'Mine too')); p.others('database D\n', 'database D\n  copies: 2\n'); go(); p.held = null; await wait(10); await p.pause(); await wait(5);
  ok(['server Bea', 'note: Mine too', 'copies: 2'].every(x => p.stored().includes(x)) && p.area.value === p.stored() && !p.says(), 'also while one is on its way and they go on typing', [p.stored(), p.area.value, p.says()]);
  p.late = true; p.type(p.area.value.replace('Mine too', 'Mine')); await p.pause(); ok(/note: Mine\n/.test(p.area.value) && !p.says(), 'an answer that comes before the change'); p.late = false; p.show(); ok(p.area.value === p.stored(), 'leaves nothing behind');
  p.refuse = 'too many changes at once'; p.type(p.area.value.replace('server Bea', 'server Bo')); await p.pause(); ok(/Not saved: too many/.test(p.says()) && /server Bo/.test(p.area.value), 'a refusal keeps the words and says why'); p.refuse = null; await p.pause(); ok(/server Bo/.test(p.stored()) && !p.says(), 'and the next try sends them', p.says());
}
{ // taking away
  const text = S.replace('entity X\n', 'entity X\n  about One thing\n'), p = open(text); p.type(S); await p.pause(); ok(p.stored() === S, 'a line that says what a type means can be taken out', p.stored());
  const q = open('system S\n\ncontract C\n  Get: X\n\nentity X\n\nserver A\n'); q.here.graph.nodes.find(n => n.id === 'contract.C').summary = 'Hidden'; q.show(); q.type(q.area.value + '  note: Here\n'); await q.pause(); ok(q.here.graph.nodes.find(n => n.id === 'contract.C').summary === 'Hidden' && /note: Here/.test(q.stored()), 'and what the text can\'t show stays', q.here.graph.nodes);
}
{ // comparing, and only reading
  const p = open(S); p.type(S + 'What?\n'); await p.pause(); p.before = JSON.parse(JSON.stringify(p.here)); p.editable = false; p.show(); ok(p.area.readOnly && p.area.value === S && !p.says(), 'while versions are compared it shows what came of it'); p.before = null; p.editable = true; p.show(); ok(p.area.value.endsWith('What?\n') && /Line 11/.test(p.says()), 'and then what was typed is back');
  p.editable = false; p.show(); ok(p.area.readOnly && p.says(), 'whoever may only look can\'t type'); const q = open(S, { editable: false }); ok(q.area.readOnly && q.area.value === S && !q.says(), 'and reads it');
}
ok(pack.commands.describe.inView && /a comment is left out \(line 2\)/.test(pack.commands.describe.run({ graph: { nodes: [], edges: [] }, vocab: { kinds: {}, origin: { kinds: {} } } }, { text: 'system S\n# why\nserver A\n' }).remarks[0]) && STALE, 'an agent hears of comments that are left out too');
process.exit(0);
