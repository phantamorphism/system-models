// Reads and checks with the built files and nothing of a browser: as an import, and in an empty world like a worker's.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const dist = f => path.join(__dirname, '../dist', f), { documents } = require('../../examples/read.js'), { SV } = require('../src/core.js');
const api = require('../dist/parse.js');
const bare = documents.map(d => ({ text: d.text, before: d.before })), shelf = side => new Map(documents.map(d => [d.name, { kind: d.kind, text: d[side] }]));

const all = documents.map(d => [d.name, api.check(d.text, { documents: bare })]);
ok(all.every(([, c]) => !c.problems.length), 'every document reads cleanly with the others handed over', all.filter(([, c]) => c.problems.length));
ok(api.check(documents.find(d => d.id === 'chat').text).problems.some(p => /no library called Cloudflare/.test(p.message)), 'a library that was not handed over is named');
const c = api.check('system A\nserver S\nserver S\nflow F every 2s\n  S -> T: X\n');
ok(c.name === 'A' && c.kind === 'system' && c.problems[0].line === 3 && c.problems.length === 2, 'problems come with their lines', c);
ok(JSON.stringify(JSON.parse(JSON.stringify(c))) === JSON.stringify(c), 'what check returns is plain data');
const seen = m => JSON.stringify([[...m.nodes.keys()], m.links.map(l => l.key), m.changes]);
for (const d of documents.filter(d => d.changed)) ok(seen(api.compare(d.before, d.text, { documents: bare })) === seen(SV.diff(d.before, d.text, shelf('before'), shelf('text'))), `${d.name}: the change is worked out`);
{ // a part that has moved has often changed too
  const was = 'system A\nentity X\ncontract C\n  put: X\nserver S\n  queue Jobs\n    state: what waits\n    keeps: 1 day\n    retries: 3\n    dead letters: Lost\n  queue Lost\nserver T\n  process P\n', now = was.replace(/  queue Jobs\n(    .*\n)*/, '') + '  step Jobs\n    is: C\n    repeat: safe\n', sub = (a, b) => api.compare(a, b).changes.filter(x => x.node === 'Jobs').map(x => x.sub).join('|');
  ok(sub(was, now) === "moved from S to T; no longer holds what waits; was a queue; now keeps C; same thing twice does no harm, which it didn't say before; no longer keeps 1 day; no longer tries again 3 times; no longer has dead letters go to Lost", 'a part that moved says what else became of it', sub(was, now));
  const only = was.replace(/  queue Jobs\n(    .*\n)*/, ''), lines = was.match(/  queue Jobs\n(    .*\n)*/)[0]; ok(sub(was, only + lines) === 'moved from S to T' && sub(was, was) === '', 'and nothing else when it only moved', sub(was, only + lines));
}
{ // what isn't built yet
  const text = 'system A\nentity X\nserver S\n  process In\n  queue Jobs\n    dead letters: Lost\n  queue Lost\nserver T\n  planned: second version\n  process P\n  process Q\nserver U\n  process R\n    planned\n\nflow Go every 2s\n  In -> Jobs: X\n  Jobs -> P: X\n  Jobs -> R: X\nflow More when Jobs gets X\n  planned\n  Jobs -> Lost: X\n', m = api.parse(text), line = (a, b) => m.links.find(l => l.from === a && l.to === b);
  ok(!m.errors.length && m.nodes.get('T').planned === 'second version' && m.nodes.get('R').planned === true && m.flows[1].planned === true, 'a part and a flow can be planned, with words or without', m.errors);
  ok(SV.planned(m, 'P') === 'T' && !SV.planned(m, 'In') && SV.plannedLine(m, line('Jobs', 'P')) && !SV.plannedLine(m, line('In', 'Jobs')) && !SV.plannedLine(m, { ...line('In', 'Jobs'), flows: ['Go', 'More'] }) && SV.plannedLine(m, { ...line('In', 'Jobs'), flows: ['More'] }), 'so is what is inside it, and every line that needs it');
  const got = built => { const sim = new SV.Sim(SV.parse(text), { built }); for (let i = 0; i < 900; i++) sim.step(1 / 30); return ['Jobs', 'P', 'R', 'Lost'].filter(n => sim.got[n]).join(); };
  ok(got(false) === 'Jobs,P,R,Lost' && got(true) === 'Jobs', 'acted out, all of it runs, or only what is built', [got(false), got(true)]);
  const said = (a, b) => api.compare(a, b).changes.map(x => `${x.text}: ${x.sub}`).join('|'), next = text.replace('  planned: second version\n', '').replace('\n  planned\n  Jobs', '\n  Jobs');
  ok(said(text, next) === 'T: built now, and was only planned|More: built now, and was only planned' && said(next, text) === 'T: not built any more, only planned: second version|More: not built any more, only planned' && said(text, text + 'server V\n  planned\n') === 'V: new server, not built yet', 'What changed says what has been built', [said(text, next), said(next, text)]);
  ok(said(text, text.replace('second version', 'March')) === 'T: planned for March, before second version', 'and when a plan moved');
  const i = api.parse('system A\nprocess H\n  interface Store\n    planned: id -> X\n    planned\n').nodes.get('Store'); ok(i.methods.length === 1 && i.methods[0].name === 'planned' && i.planned === true, 'an interface can still have a method of that name');
  const host = 'system B\nserver Z\n  from: A\n', inner = api.parse(host, { documents: [text] }); ok(inner.nodes.get('Z/T').planned && inner.flows.some(f => f.planned), 'it stays planned where the system stands in another');
}
ok(api.nameOf('library Things # mine\n').name === 'Things' && api.isTaken('server') && api.isTaken('flow') && !api.isTaken('gateway'), 'names and words');
ok(api.parse('').name === 'Untitled' && !api.parse('').errors.length, 'an empty text is an empty system');

// Half a text is what an editor sends all day. It must never throw.
let s = 7, n = 0; const any = k => (s = s * 1103515245 + 12345 & 0x7fffffff) % k;
for (const d of documents.filter(d => d.kind === 'system')) for (let i = 0; i < 6; i++) { const q = d.text.split('\n'); for (let j = any(4); j >= 0; j--) q.splice(any(q.length), 1); api.compare(d.text, q.join('\n'), { documents: bare }); api.check(d.text.slice(0, any(d.text.length)), { documents: bare }); n += 2; }
ok(n > 150, `${n} broken texts, none of them throws`);

// No window, no document, no console, no timers: only what the language itself has.
const run = (file, code) => { const w = vm.createContext({}); vm.runInContext(fs.readFileSync(dist(file), 'utf8').replace(/^export \{.*$/m, ''), w, file); return [vm.runInContext(code, w), Object.keys(w)]; };
const text = JSON.stringify('system A\nserver S\nx y z:');
ok(run('parse.js', `JSON.stringify(check(${text}))`)[0].includes('"name":"A"'), 'the parser runs in an empty world');
const [out, left] = run('system-models.global.js', `JSON.stringify([SystemModels.check(${text}).name, typeof SystemModels.mount])`);
ok(out === '["A","function"]' && left.join() === 'SystemModels', 'so does the whole library, and it leaves one name behind', [out, left]);
ok(!/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|indexedDB)\b|https?:\/\/(?!www\.w3\.org)/.test(fs.readFileSync(dist('system-models.js'), 'utf8')), 'it asks the network and the browser\'s storage for nothing');
console.log('all good');
