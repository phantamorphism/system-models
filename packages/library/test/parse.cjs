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
{ // what leads nowhere
  const head = 'system A\nentity X\nmessage Y\n  x: X\n', body = 'server S\nqueue Jobs\nserver W\n  route POST /x\n  step Check\ntopic News\nserver R\n', said = t => api.parse(head + body + t).notices.map(n => `${n.msg} @${n.at}`).join('|');
  ok(said('flow Go every 2s\n  S -> Jobs: Y\nflow Other every 2s\n  S -> Jobs: X\n  Jobs -> R: X\n') === 'Nothing takes Y out of Jobs @Jobs', 'what nobody takes out of a queue is worth a look, also when something else is taken', said('flow Go every 2s\n  S -> Jobs: Y\n'));
  ok(said('flow Go every 2s\n  S -> News: Y\n  S -> Check: Y\n  S -> POST /x: X\n') === 'Nobody listens for Y at News @News|Y arrives at Check, and nothing happens with it there @Check|X arrives at POST /x, and nothing happens with it there @POST /x', 'so is what stops at a topic, a step or a route');
  ok(said('flow Go every 2s\n  S -> Jobs: Y\n  S -> Check: Y\n  Check <- R: X\n  S -> POST /x: X\nflow On when Jobs gets Y\n  Jobs -> W: Y\nflow In when POST /x gets X\n  POST /x -> R: X\n') === '' && said('link S -> Jobs: Y\nlink Jobs -> R: Y\n') === '' && said('flow Go every 2s\n  planned\n  S -> Jobs: Y\n') === '', 'and nothing that goes on, or isn\'t built yet');
  const fields = t => api.check('system A\n' + t).notices.map(n => n.message).join('|');
  ok(fields('entity Copy\n  from: Rawww[]\n  kind: Full | Part\n  at: Date?\n  id: ID\nentity Raw\n  copies: Copy[]\n') === 'Copy.from names Rawww, and no type here has that name', 'a field that names a type that isn\'t there', fields('entity Copy\n  from: Rawww[]\n'));
  const tables = 'entity Copy\n  item: Item\nentity Item\nentity Raw\ntable copies\ntable items\ntable raws\nlink copies -> items: Item\nlink copies -> raws: Raw\n'; ok(fields(tables) === 'A line goes from copies to raws, and Copy has no field that names a Raw' && fields(tables.replace('item: Item', 'item: Item\n  from: Raw?')) === '', 'and a line between tables that no field stands behind', fields(tables));
}
{ // a part that has moved has often changed too
  const was = 'system A\nentity X\ncontract C\n  put: X\nserver S\n  queue Jobs\n    state: what waits\n    keeps: 1 day\n    retries: 3\n    dead letters: Lost\n  queue Lost\nserver T\n  process P\n', now = was.replace(/  queue Jobs\n(    .*\n)*/, '') + '  step Jobs\n    is: C\n    repeat: safe\n', sub = (a, b) => api.compare(a, b).changes.filter(x => x.node === 'Jobs').map(x => x.sub).join('|');
  ok(sub(was, now) === "moved from S to T; no longer holds what waits; was a queue; now keeps C; same thing twice does no harm, which it didn't say before; no longer keeps 1 day; no longer tries again 3 times; no longer has dead letters go to Lost", 'a part that moved says what else became of it', sub(was, now));
  const only = was.replace(/  queue Jobs\n(    .*\n)*/, ''), lines = was.match(/  queue Jobs\n(    .*\n)*/)[0]; ok(sub(was, only + lines) === 'moved from S to T' && sub(was, was) === '', 'and nothing else when it only moved', sub(was, only + lines));
}
{ // a busy system loses nothing that its description doesn't lose
  const text = 'system A\nentity X\nserver S\nqueue Jobs\n  keeps: 1 year\nserver W\nserver V\nserver Slow\n  works: 1 at a time\nflow Go every 1s\n  S -> Jobs: X\nflow Long when Jobs gets X\n  Jobs -> W: X\n  W -> V: X\n  V -> W: X\nflow Queue every 0.5s\n  S -> Slow: X\n', sim = new SV.Sim(SV.parse(text)), ran = {}, start = sim.start.bind(sim); sim.start = (f, ...a) => { ran[f.name] = (ran[f.name] || 0) + 1; start(f, ...a); };
  for (let i = 0; i < 20 * 120; i++) sim.step(1 / 20); const left = sim.left();
  ok(sim.got.Jobs > 110 && ran.Long + (left.Jobs || 0) >= sim.got.Jobs - 2 && !(left.Jobs > 20), 'what comes while a flow is busy is taken on, several at once when it piles up', [sim.got, ran, left]);
  ok(left.Slow > 90 && sim.got.Slow + left.Slow > 210 && sim.queued('Slow').length === 8 && !Object.values(sim.tale).some(t => t.skipped || t.lost), 'and who works on one at a time has the rest in line, to the last', [sim.got, left, sim.tale]);
  for (let i = 0; i < 20 * 600; i++) sim.step(1 / 20); ok(sim.left().Slow > 490 && sim.tale.Slow.skipped > 50, 'what the drawing can\'t keep is told', [sim.left(), sim.tale]);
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
{ // flows and notes that read differently
  const was = 'system A\nentity X\nserver S\n  note: Takes it\nserver T\nserver U\nflow Go every 2s\n  S -> T: X\n  T -> U: X\n  T <- U: X\nflow On when T gets X\n  T ~> S: X\n', said = (now, from = was) => api.compare(from, now).changes.filter(c => c.flow || c.node).map(c => `${c.text}: ${c.sub}`).join('|');
  ok(said(was) === '' && said(was.replace('every 2s', 'every 9s').replace('  T -> U: X\n', '  T -> U: new X +ink\n')) === 'Go: starts every 9 s, before every 2 s; now T sends a new X to U, marked ink; no longer T sends X to U', 'What changed names a flow that starts in another way or has other steps', said(was.replace('every 2s', 'every 9s').replace('  T -> U: X\n', '  T -> U: new X +ink\n')));
  ok(said(was.replace('gets X', 'gets X, 1 in 3, after 4s')) === 'On: starts when T gets X, 1 in 3, after 4 s, before when T gets X' && said(was.replace('  T -> U: X\n  T <- U: X\n', '  T <- U: X\n  T -> U: X\n')) === 'Go: the same steps in another order' && said(was.replace('  T <- U: X\n', '')) === 'Go: no longer T reads X from U', 'down to their order');
  ok(said(was.replace('Takes it', 'Keeps it')) === 'S: its note now says: Keeps it' && said(was.replace('  note: Takes it\n', '')) === 'S: its note is gone' && said(was, was.replace('  note: Takes it\n', '')) === 'S: noted: Takes it', 'and a note that reads differently');
  ok(said(was.replaceAll('server T', 'server T\n  called: Till')) === 'Till: was called T', 'a part that is only called something else changes no flow', said(was.replaceAll('server T', 'server T\n  called: Till')));
}
{ // one system that carries out another
  const design = 'system Plan\nentity X\nentity Z\nexternal World\nserver In\n  process Door\n  queue Jobs\n    keeps: 1 day\n    retries: 3\n    dead letters: Lost\n  queue Lost\nserver Out\n  process Work\n    works: 2 at a time\n  process Tidy\n  process Later\nflow Go every 2s\n  World -> Door: X\n  Door -> Jobs: X\n  Jobs -> Work: X\n  Work -> Tidy: Z\n  Tidy -> World: Z\n';
  const text = 'system Real\nentity X\ndoes Plan\nexternal World\nserver One\n  process Door\n    does: Door\n  database Shelf\n    does: Jobs\n    keeps: 2 days\nserver Two\n  process Hand\n    does: Work, Tidy\n  process Later\n    planned\nflow Go every 2s\n  World -> Door: X\n  Door -> Shelf: X\n  Hand <- Shelf: X\n', m = api.parse(text, { documents: [design] }), p = n => { const x = m.design.parts.get(n); return [x.how, x.by.join('+'), x.lost.join('; '), x.other.join('; ')].join(' | '); };
  ok(!m.errors.length && m.design.name === 'Plan' && p('Jobs') === 'done | Shelf | tries again 3 times; what is given up on goes to Lost | keeps what nobody has taken for 1 day. Here it keeps what nobody has taken for 2 days', 'what a part of the design asked for is held against what does it', [m.errors, m.design && p('Jobs')]);
  ok(p('Work') === 'done | Hand | works on 2 at a time | ' && p('Tidy') === 'done | Hand | sends Z, to World | ', 'what passes between two parts that one does is not lost, and what should have gone out is', [p('Work'), p('Tidy')]);
  ok(p('Lost') === 'missing |  |  | ' && p('Later') === 'later | Later |  | ' && p('World') === 'outside | World |  | ' && p('In') === 'partly |  |  | ' && p('Out') === 'inside |  |  | ' && p('Door') === 'done | Door |  | ', 'some of it is missing, planned, or done by its parts', ['Lost', 'Later', 'World', 'In', 'Out', 'Door'].map(p));
  ok(SV.designList(m).map(x => x.name).join() === 'Door,Jobs,Lost,Work,Tidy,Later' && m.notices.map(n => n.msg.split(',')[0]).join('|') === 'Jobs|Nothing here does Lost|Work|Tidy' && !m.types.has('Z'), 'each part that counts is on the list, and the design\'s types stay its own', [SV.designList(m).map(x => x.name), m.notices]);
  const S = SV.designScene(m, 'Jobs'); ok([...S.items.keys()].join() === ' Jobs,Shelf' && S.roads.length === 1 && S.roads[0].lanes[0].kind === 'does', 'and is drawn beside what does it');
  const bad = (t, documents = [design]) => api.check(t, { documents }).problems.map(x => `${x.line}: ${x.message}`).join('|');
  ok(bad('system A\nserver S\n  does: Jobs\n') === '3: say at the top which design this carries out, such as "does Shop design"' && bad('system A\ndoes Plan\nserver S\n  does: Jobz\n') === '4: Plan has no part called Jobz' && bad('system A\ndoes Plan\n', []) === '2: no system called Plan' && /already/.test(bad('system A\ndoes Plan\ndoes Plan\n')), 'a design or a part that isn\'t there is a mistake', bad('system A\ndoes Plan\nserver S\n  does: Jobz\n'));
  ok(api.compare(text, text.replace('does: Work, Tidy', 'does: Work'), { documents: [design] }).changes.map(c => c.sub).join() === 'now does Work, before Work, Tidy' && api.parse('system A\nprocess H\n  interface Store\n    does: id -> X\n').nodes.get('Store').methods.length === 1, 'What changed says who does what now');
}
{ // words and comments, and what is read as a field
  const m = api.parse('system A\nabout Takes over from #7 # the old one\nentity P as page #1 of two\n  note: Note #1 of two\n  colour: text\nentity Note\nserver S\n  note: See #12 in #design, and then more # why\n  state: what waits #3, done # both\n  called: Desk #4\nserver T #second\n  is: Keeps #x\n  note: #5\ncontract Keeps\nflow G every 2s #c\n  called: Plan #6 first\n  planned: after #8\n  S -> T: P #d\nshape box2\n  box 9 9 9 #one\n  limit: 3 of #9\n');
  ok(!m.errors.length && m.about === 'Takes over from #7' && m.nodes.get('S').note === 'See #12 in #design, and then more' && m.nodes.get('S').state.join('|') === 'what waits #3|done' && m.nodes.get('S').label === 'Desk #4' && m.nodes.get('T').note === '#5' && m.nodes.get('T').is === 'Keeps' && m.flows[0].label === 'Plan #6 first' && m.flows[0].planned === 'after #8' && m.types.get('P').fields[0].type === 'Note' && m.shapes.get('box2').nature.limits[0] === '3 of #9', 'a number or a name after # stays in a line of words, and is a comment everywhere else', [m.errors, m.about, m.nodes.get('S'), m.flows[0], m.types.get('P')]);
  const said = t => { const c = api.check('system A\n' + t); return [...c.problems, ...c.notices].map(n => n.message).join('|'); };
  ok(said('entity P\n  planned: second version\n  note: What it is\n') === '"planned: second version" under P is read as a field called planned. Only parts and flows can be planned|"note: What it is" under P is read as a field called note.', 'a plan or a note under a type is pointed out', said('entity P\n  planned: second version\n  note: What it is\n'));
  ok(said('entity P\n  planned: later\n') !== '' && said('entity P\n  planned: time?\n  note: Note\nentity Q\n  note: short | long\n  planned: yes | no\n  title: map of text\nentity Note\n') === '', 'and a field that is one is not');
}
{ // a document that travels with another
  const lib = 'library Shared types   # for two systems\n\nentity Order as page   # the thing\n  id: id\nmessage Place\n  order: Order\n', rest = 'use Shared types\nserver S\nserver T\nflow Go every 2s\n  S -> T: Place\n', into = t => t.trimEnd().split('\n').map((l, i) => !l ? l : i ? '  ' + l : 'with ' + l).join('\n') + '\n';
  const alone = api.parse('system A\n' + rest, { documents: [lib] }), both = api.parse('system A\n' + into(lib) + rest), what = m => JSON.stringify([m.errors, m.notices, [...m.types.values()].map(t => ({ ...t, line: 0 })), m.links, [...m.deps]]);
  ok(what(alone) === what(both) && !both.errors.length && both.types.get('Order').origin === 'Shared types' && both.types.get('Order').line === 4 && !alone.carried.size, 'a library that travels with a document is used like one beside it', [what(alone), what(both)]);
  const msgs = (t, documents) => { const m = api.parse(t, { documents }); return [...m.errors.map(e => `${e.line}: ${e.msg}`), ...m.notices.map(n => n.msg)].join('|'); };
  ok(msgs('system A\n' + into(lib).replace('id: id', 'id id') + rest) === '5: a field looks like "name: Type"', 'a line in it that can\'t be read is pointed out where it stands', msgs('system A\n' + into(lib).replace('id: id', 'id id') + rest));
  ok(msgs('system A\n' + into(lib) + rest, [lib.replace(/#.*/g, '') + '\n']) === '' && msgs('system A\n' + into(lib) + rest, [lib + 'message More\n']) === "The copy of Shared types in here isn't the same as Shared types itself", 'a copy that fell behind is worth a look, where the other is at hand');
  ok(msgs('system A\n' + into(lib) + 'server S\n') === 'Shared types travels with this document, and nothing here uses it' && /twice/.test(msgs('system A\n' + into(lib) + into(lib) + rest)) && /this document itself/.test(msgs('library Shared types\n' + into(lib))), 'so is one that nothing uses, and two of one name or its own name are mistakes');
  const inner = 'system Kitchen\nuse Shared types\n# a note\noutside server Door\nserver Oven\nflow Bake every 3s\n  Door -> Oven: Place\n', host = 'system A\nuse Shared types\nserver S\nserver K\n  from: Kitchen\nflow Go every 2s\n  S -> K/Oven: Place\n', m = api.parse(host + into(inner) + into(lib));
  ok(!m.errors.length && m.nodes.has('K/Oven') && [...m.deps.keys()].sort().join() === 'Kitchen,Shared types', 'a system can travel too, stand in a part, and use the library beside it', m.errors);
  ok(!api.parse(host + into(inner + into(lib)).replace('use Shared types\nserver', 'server') + into(lib)).errors.length, 'and carry its own'); const d = api.compare(host + into(inner) + into(lib), host + into(inner.replace('server Oven', 'server Oven\n  state: bread')) + into(lib.replace('id: id', 'id: id\n  n: int'))).changes.map(c => `${c.s} ${c.text}: ${c.sub}`);
  ok(d.includes('changed Oven: now holds bread') && d.some(x => /^changed Order: \+ n: int, from Shared types/.test(x)) && d.includes('changed Kitchen: the copy in here reads differently'), 'What changed says what is different in the copy', d);
  ok(api.parse('system A\nwith Anna\nserver S\n  with system B\n').nodes.size === 3, 'the word means this at the left edge only, in front of "library" or "system"');
}
{ // what a type means
  const t = 'system A\nentity Photo as picture\n  about One picture, as it was uploaded: no copies\n  id: id\n  about: text\n', m = api.parse(t), p = m.types.get('Photo'), said = (a, b) => api.compare(a, b).changes.map(c => c.sub).join('|');
  ok(!m.errors.length && p.about === 'One picture, as it was uploaded: no copies' && p.fields.map(f => f.name).join() === 'id,about', 'a type can say what it means, and still have a field of that name', p);
  ok(said(t, t.replace('One picture', 'Any picture')) === 'now means: Any picture, as it was uploaded: no copies. Reaches 0 parts' && /^no longer says/.test(said(t, t.replace(/  about One.*\n/, ''))) && said(t, t) === '', 'and What changed says when that is another thing', said(t, t.replace('One picture', 'Any picture')));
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
