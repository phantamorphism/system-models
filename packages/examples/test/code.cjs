// Checks the level of code, and shapes that borrow what they do from another.
const SV = require('../../../tools/still.cjs').load();
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const book = side => new Map(SV.systems.map(d => [SV.docName(d[side]).name, { kind: SV.docName(d[side]).kind, text: d[side] }]));
const parse = t => SV.parse(t, { docs: book('text') }), errs = t => parse(t).errors.map(e => e.msg);
const one = (t, bit, what) => { const e = errs(t); ok(e.length === 1 && e[0].includes(bit), what, e); };
const T = 'system A\nentity Order\n  id: id\nentity Other\n  id: id\n';

const s = SV.systems.find(x => x.id === 'tickets'), was = SV.parse(s.before, { docs: book('before') }), m = parse(s.text);
ok(!was.errors.length && !m.errors.length, 'the example reads cleanly, before and after', [was.errors, m.errors]);
ok(!was.notices.length, 'nothing to remark on before', was.notices);
ok(m.notices.length === 3, 'the change brings three things worth a look', m.notices);
const d = SV.diff(s.before, s.text, book('before'), book('text'));
ok(d.fresh.length === 3 && !d.eased.length, 'and they show as new');
const back = SV.diff(s.text, s.before, book('text'), book('before'));
ok(back.eased.length === 3 && !back.fresh.length, 'and as settled the other way round');
ok(d.changes.some(c => c.tie && c.s === 'added' && c.text === 'refundBooking → AuroraStore'), 'a new dependency is a change');
ok(d.changes.some(c => c.node && /now asks for markRefunded/.test(c.sub)), 'so is a new method on an interface');
ok(m.nodes.get('Seat map').act === 'actor' && m.nodes.get('Ticket jobs').act === 'queue', 'a Durable Object acts as an actor, Queues as a queue');
const sim = new SV.Sim(m), hit = {}, land = sim.land.bind(sim); sim.land = (r, i, l, x) => { hit[l.to] = (hit[l.to] || 0) + 1; land(r, i, l, x); };
for (let i = 0; i < 90 * 30; i++) sim.step(1 / 30);
for (const n of ['placeBooking', 'Bookings writer', 'Bookings reader', 'Ticket jobs', 'sendTicket', 'My tickets', 'Seat map']) ok(hit[n] > 1, 'messages reach ' + n, hit);
const inn = SV.scene(m, { at: 'Sales API', flow: null }, false);
ok(inn.roads.some(r => r.lanes.some(l => l.kind === 'keeps')) && ![...inn.laneOf.keys()].some(l => l.type && SV.within(m, l)), 'inside, lines are dependencies and what crosses the edge');

one(T + 'function f', 'needs something to run in', 'code needs something to run in');
one(T + 'process P\n  module a\n    database D', 'code holds modules', 'a module cannot hold a database');
one(T + 'process P\n  function f\n    uses: g\nprocess Q\n  function g', 'runs somewhere else', 'no dependency across processes');
one(T + 'process P\n  function f\n    uses: Q\nprocess Q', 'joins code to code', 'no dependency on a process');
one(T + 'process P\n  function f\n    uses: g', 'no part called g', 'a missing part is named');
one(T + 'process P\n  module a\n    exposes: g\n    function f', 'exposes g', 'exposing what is not there');
one(T + 'process P\n  function f\n    takes: Order\nserver S\nflow F every 5s\n  S -> f: Other', "doesn't take Other", 'a type the function does not take');
one(T + 'process P\n  function f\n    takes: Nope', 'no type called Nope', 'a type that is not there');
one(T + 'process P\n  module a\n    function f\n  module b\n    function f\n  function g\n    uses: f', 'more than one f', 'two parts with one name need their module');
ok(parse(T + 'process P\n  module a\n    function f\n  module b\n    function f\n  function g\n    uses: b/f').ties[0].to === 'b/f', 'and the module in front settles it');
one(T + 'use Kubernetes\nserver S\n  sidecar Proxy', 'lives in a pod', 'a sidecar lives in a pod');
one(T + 'use Cell\ncellworker W\n  cellalarm A', 'lives in a cellobject', 'an alarm of Cell lives in an object');
one(T + 'use Cell\ncellwindow W\ncellobject O\nflow F every 5s\n  W -> O: Order', "can't reach O directly", 'and a window goes through a worker to reach one');
{ // what Cell hands on, and to whom
  const C = T + 'use Cell\ncellapp A\n  cellworker W\n  cellqueue Q\n  cellsharedtopic E\n  celljob J\n  cellschedule S\n  cellobject O\n  cellassets F\n  cellwindow V\ncellapp B\n  cellqueue R\n  cellworker X\n', f = s => C + 'flow F every 5s\n  ' + s;
  ok(!errs(f('S -> W: new Order\n  W -> E: Order by send\n  E -> Q: Order\n  E -> R: Order\n  Q -> W: Order\n  R -> X: Order\n  O -> J: Order by create\n  J -> Q: Order\n  V <- F: Order')).length, 'a topic goes to queues, also in another app, and a queue to its worker', errs(f('S -> W: new Order\n  W -> E: Order by send\n  E -> Q: Order\n  E -> R: Order\n  Q -> W: Order\n  R -> X: Order\n  O -> J: Order by create\n  J -> Q: Order\n  V <- F: Order')));
  for (const [s, no] of [['E -> W: Order', 'E'], ['J -> W: Order', 'J'], ['S -> O: Order', 'S'], ['Q -> O: Order', 'Q'], ['V -> Q: Order', 'V']]) one(f(s), no, `and not ${s}`);
  const m = parse(C), nat = n => m.nodes.get(n).nat; ok(nat('E').delivers === 'exactly once' && nat('E').keeps === '7 days' && m.nodes.get('E').is === 'CellTopic' && nat('Q').delivers === 'at least once' && nat('J').works === 1, 'a shared topic is a topic', [nat('E'), nat('Q'), nat('J')]);
}
one('system A\nshape odd\n  like: nonsense\nodd One', 'nothing called nonsense', 'like what?');
for (const side of ['text']) for (const L of SV.systems.filter(x => SV.docName(x.text).kind === 'library')) {
  const l = parse(L[side]); ok(!l.errors.length, L.name + ' reads cleanly', l.errors);
}
const names = {}; for (const L of SV.systems) for (const q of L.text.matchAll(/^shape (\w+)/gm)) (names[q[1]] ||= []).push(L.name);
ok(!Object.values(names).some(x => x.length > 1), 'no two libraries use one word', Object.entries(names).filter(x => x[1].length > 1));
const every = ['Cloudflare', 'AWS', 'Google Cloud', 'Kubernetes', 'Databases', 'Cell'];
ok(!errs('system All\nuse ' + every.join(', ') + '\nserver S').length, 'all the libraries work together');
console.log('all good');
