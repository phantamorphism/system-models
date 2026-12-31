// Checks how documents refer to each other: libraries, systems inside systems, circles, clashes and changes.
const SV = require('../../../tools/still.cjs').load();
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const book = (over = {}, side = 'text') => {
  const all = new Map(SV.systems.map(d => [SV.docName(d[side]).name, { kind: SV.docName(d[side]).kind, text: d[side] }]));
  for (const [k, t] of Object.entries(over)) all.set(k, { kind: SV.docName(t).kind, text: t });
  return all;
};
const text = id => SV.systems.find(s => s.id === id).text;
const run = (m, secs) => { const sim = new SV.Sim(m), hit = {}; const land = sim.land.bind(sim); sim.land = (r, i, l, x) => { hit[l.to + '|' + l.type] = (hit[l.to + '|' + l.type] || 0) + 1; land(r, i, l, x); }; for (let i = 0; i < secs * 30; i++) sim.step(1 / 30); return hit; };

for (const s of SV.systems) { const m = SV.parse(s.text, { docs: book() }); ok(!m.errors.length, `${s.name} reads cleanly`, m.errors); }
const pay = SV.parse(text('payments'), { docs: book() });
ok(pay.deps.get('Finance') === 'library' && pay.deps.get('Provider platform') === 'system', 'card payment knows what it is built on');
ok(pay.nodes.has('Payment provider/Risk model') && SV.label(pay, 'Payment provider/Risk model') === 'Risk model', 'the provider stands inside');
ok(![...pay.nodes.keys()].some(n => /Any (shop|bank)/.test(n)), 'its stand-ins fell away');
const hits = run(pay, 90);
for (const k of ['Payment provider/Payment record|Charge', 'Payment provider/Payment record|RiskScore', 'Payment provider/payments|Payment', "Shopper's bank|Authorise", 'Payment provider/Payment record|PaymentSettled', 'Packing service|OrderPaid', 'Payment provider/cards|Card']) ok(hits[k] > 1, `messages cross the edge: ${k}`, hits);
const prov = SV.parse(text('provider'), { docs: book() });
for (const t of ['Payment', 'Card', 'Money']) ok(prov.types.get(t).hue === pay.types.get(t).hue, `${t} has one colour in both systems`);
ok(new Set([...pay.types.values()].filter(t => t.sort === 'entity').map(t => t.hue)).size === 6, 'no two entities share a colour');

const errs = (t, over) => SV.parse(t, { docs: book(over) }).errors.map(e => e.msg);
const has = (list, s) => list.some(m => m.includes(s));
let e = errs('system A\nserver S\n  from: B', { B: 'system B\nserver T\n  from: A', A: 'system A\nserver S\n  from: B' });
ok(e.length === 1 && has(e, 'B has a line to fix'), 'a circle stops', e);
e = errs('system B2\nserver T\n  from: B2'); ok(has(e, 'round in a circle'), 'a system cannot stand in itself', e);
e = errs('system A\nuse Nothing'); ok(has(e, 'no library called Nothing'), 'a missing library is named', e);
e = errs('system A\nuse Greenhouse'); ok(has(e, 'is a system'), 'a system cannot be used as a library', e);
e = errs('system A\nserver S\n  from: Finance'); ok(has(e, 'is a library'), 'a library cannot stand in a part', e);
e = errs('system A\nuse Finance\nentity Money\n  x: int'); ok(e.length === 1 && has(e, 'Money already comes from Finance'), 'a local copy of an imported type is caught', e);
e = errs('system A\nuse Finance, Other', { Other: 'library Other\nentity Money\n  pence: int' }); ok(has(e, 'Money comes from both Finance and Other'), 'two libraries that disagree are caught', e);
e = errs('library L\nserver S'); ok(e.length === 1 && has(e, 'not parts'), 'a library holds no parts', e);
e = errs(text('payments').replace('Order keeper -> Payment provider: Charge', 'Order keeper -> Payment provider: OrderPaid')); ok(has(e, "Provider platform doesn't say that Provider API takes OrderPaid"), 'a message the other system does not take is caught', e);
e = errs(text('payments'), { 'Provider platform': text('provider').replace('Any shop -> Provider API: Charge', 'Any shop -> Provider API: Authorise') }); ok(has(e, 'takes Charge'), 'a system that stops taking a message breaks its users visibly', e);

const lib2 = text('finance').replace('  currency: text', '  currency: text\n  rounding: text').replace('roof 66 54 20', 'roof 66 54 30').replace('takes: Card, Charge', 'takes: Card, Charge, Refund') + '\nmessage Refund\n  payment: Payment\n';
const d = SV.diff(text('payments'), text('payments'), book(), book({ Finance: lib2 }));
const said = d.changes.map(c => c.text + ': ' + c.sub);
ok(has(said, 'Money: + rounding: text, from Finance'), "a library's change shows in a system that uses it", said);
ok(has(said, 'bank: the shape is drawn differently') && has(said, 'Chargeable: now has takes') && has(said, 'Refund: new message, from Finance'), 'shapes, contracts and new types too', said);
const p2 = text('provider').replace('    model Risk model\n', '    model Risk model\n    process Rules engine\n');
const d2 = SV.diff(text('payments'), text('payments'), book(), book({ 'Provider platform': p2 }));
ok(d2.changes.length === 1 && d2.changes[0].text === 'Rules engine', "a change inside another system shows in the one it stands in", d2.changes);
console.log('all good');
