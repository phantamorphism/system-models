// Following the lines from a part: what it reaches, what reaches it, and how far away each of them is.
const { SV } = require('../src/core.js'), { shelf } = require('../../examples/read.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const read = t => { const m = SV.parse(t, { docs: shelf() }); ok(!m.errors.length, 'the text reads cleanly', m.errors); return m; };
const got = (m, n, way) => [...SV.reach(m, n, way).at].map(([k, v]) => `${k} ${v}`).sort().join(', ');
const m = read(`system Shop
entity Order
browser Shopper
server Back
  process Api
  process Worker
  queue Jobs
database Orders
database Reports
server Lonely
flow Buy every 3s
  Shopper -> Api: Order
  Api -> Jobs: Order
flow Work when Jobs gets Order
  Jobs -> Worker: Order
  Worker -> Orders: Order
flow Look every 9s
  Api <- Orders: Order
  Api -> Shopper: Order
flow Report every 9s
  Worker <- Reports: Order
`);
ok(got(m, 'Worker', 'from') === 'Api 2, Jobs 3, Orders 1, Shopper 3', 'it goes on across flows, and what is read counts from where it is kept', got(m, 'Worker', 'from'));
ok(got(m, 'Worker', 'to') === 'Api 2, Jobs 1, Orders 3, Reports 1, Shopper 3', 'and back the same way', got(m, 'Worker', 'to'));
ok(got(m, 'Back', 'from') === 'Orders 1, Shopper 1' && got(m, 'Back', 'to') === 'Orders 1, Reports 1, Shopper 1', 'from something with parts in it, it starts at all of them', [got(m, 'Back', 'from'), got(m, 'Back', 'to')]);
ok(!SV.reach(m, 'Lonely', 'from').at.size && !SV.reach(m, 'Reports', 'to').at.size, 'where no line leads on, there is nothing');
{ const r = SV.reach(m, 'Worker', 'from'); ok(r.far === 3 && [...r.at.keys()].every(n => r.by.has(n)) && r.by.get('Api').from === 'Orders' && r.by.get('Api').line.kind === 'read' && r.lines.size === 6, 'each knows the line that led there, and a circle ends', [r.far, [...r.lines].map(l => l.key)]); }
const all = [...m.nodes.keys()].filter(n => !m.nodes.get(n).children.length); ok(all.every(a => all.every(b => SV.reach(m, a, 'from').at.has(b) === SV.reach(m, b, 'to').at.has(a))), 'if one reaches the other, the other is reached by it');
const c = read(`system Code
process Host
  module a
    function one
      uses: Port
  module b
    interface Port
      go: text
    class Real
      is: Port
    function other
  module c
    function last
      uses: one
`);
ok(got(c, 'Real', 'from') === 'Port 1, last 3, one 2' && got(c, 'last', 'to') === 'Port 2, Real 3, one 1' && !SV.reach(c, 'other', 'from').at.size, 'in code it is what a change gets to: who uses it, and who uses those', [got(c, 'Real', 'from'), got(c, 'last', 'to')]);
const d = SV.diff(`system S\nentity A\nserver X\nserver Y\nserver Z\nflow F every 1s\n  X -> Y: A\n  Y -> Z: A\n`, `system S\nentity A\nserver X\nserver Y\nserver Z\nflow F every 1s\n  X -> Y: A\n`, null, null); ok(got(d, 'X', 'from') === 'Y 1', 'while comparing, what is gone leads nowhere', got(d, 'X', 'from'));
console.log('all good');
