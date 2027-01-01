// The data model without a browser: what a field says, where the cards stand, and that no line runs through a card.
const { SV } = require('../src/core.js'), { documents } = require('../../examples/read.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const docs = new Map(documents.map(d => [d.name, { kind: d.kind, text: d.text }])), read = t => SV.parse(t, { docs });
const says = m => SV.relations(m).map(r => `${r.from}.${r.field} ${r.near || '-'} ${r.far} ${r.to}`);

{ // what a field says
  const m = read('system S\nentity A\n  b: B\n  maybe: B?\n  all: B[]\n  either: B | C\n  word: on | off\n  gone: Nothing\n  asked: Ask\nentity B\n  name: text\nentity C\nmessage Ask\n  a: A\n');
  ok(!m.errors.length && says(m).join() === 'A.b many one B,A.maybe many maybe B,A.all many many B,A.either many maybe B,A.either many maybe C', 'one, none or one, any number, and one of two. Words, unknown types and messages draw nothing', says(m));
  const both = says(read('system S\nentity Order\n  lines: Line[]\nentity Line\n  order: Order\nentity Task\n  parent: Task?\n'));
  ok(both.join() === 'Order.lines - many Line,Line.order - one Order,Task.parent many maybe Task', 'two that name each other each speak for the other\'s end only, and one may name itself', both);
}
{ // another document's types
  const m = read(docs.get('Card payment').text), s = SV.dataScene(m);
  ok(says(m).includes('Payment.amount many one Money') && s.cards.find(c => c.name === 'Money').type.origin === 'Finance' && SV.drawData(s).includes('from Finance'), 'entities of a library are in it, with where they come from', says(m));
}
{ // a comparison
  const was = 'system S\nentity A\n  b: B\n  n: int\nentity B\nentity Old\n  a: A\n', now = 'system S\nentity A\n  b: B?\n  n: int\n  c: C[]\nentity B\nentity C\n', m = SV.diff(was, now), s = SV.dataScene(m), d = SV.drawData(s);
  const state = SV.relations(m).map(r => `${r.from}.${r.field} ${r.far} ${r.status || 'stays'}`);
  ok(state.join() === 'A.b maybe added,A.c many added,A.b one removed,Old.a one removed', 'a changed field is a line gone and a new one', state);
  ok(/class="card added" data-type="C"/.test(d) && /class="card removed" data-type="Old"/.test(d) && (d.match(/class="field added/g) || []).length === 2 && (d.match(/class="field removed/g) || []).length === 1, 'cards and fields show what happened to them');
  ok(SV.dataScene(m, false).cards.map(c => c.name).join() === 'A,B,C', 'and what is gone can be left out');
}
{ // what isn't built yet
  const d = SV.drawData(SV.dataScene(read('system S\nentity A\n  b: B\n  n: int\n    planned: in May\n  c: B[]\n    planned\nentity B\nentity C\n  planned\n  a: A\n')));
  ok((d.match(/class="field planned"/g) || []).length === 1 && (d.match(/class="field ref planned"/g) || []).length === 1 && (d.match(/class="rel p\d planned"/g) || []).length === 2 && /class="card planned" data-type="C"/.test(d) && d.includes('<title>n: int. Not built yet: in May</title>'), 'a planned field is faint with its line, and a planned entity with all of them', d.match(/class="(field|rel|card)[^"]*"/g));
}
// Cards never overlap, lines start at their field and end at the other card, and run through no card on the way.
const sound = (name, m, quiet) => {
  const s = SV.dataScene(m), cards = s.cards, at = new Map(cards.map(c => [c.name, c])), fail = [], near = (a, b) => Math.abs(a - b) < .01;
  cards.forEach((a, i) => cards.slice(0, i).forEach(b => { if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) fail.push([a.name, 'on', b.name]); }));
  for (const l of s.lines) {
    const a = at.get(l.from), b = at.get(l.to), p = l.pts, e = p.at(-1), edge = (c, x) => near(x, c.x) || near(x, c.x + c.w);
    if (!edge(a, p[0][0]) || !near(p[0][1], a.y + a.head + l.row * 24 + 12)) fail.push([l.from, l.field, 'starts beside its field']);
    if (!edge(b, e[0]) || e[1] < b.y || e[1] > b.y + b.head) fail.push([l.from, l.field, 'ends beside', l.to]);
    for (let i = 1; i < p.length; i++) {
      const [x0, x1] = [p[i - 1][0], p[i][0]].sort((q, r) => q - r), [y0, y1] = [p[i - 1][1], p[i][1]].sort((q, r) => q - r); if (!near(x0, x1) && !near(y0, y1)) fail.push([l.from, l.field, 'slants']);
      for (const c of cards) if (x1 > c.x + .5 && x0 < c.x + c.w - .5 && y1 > c.y + .5 && y0 < c.y + c.h - .5) fail.push([l.from, l.field, 'through', c.name]);
    }
    for (const [x, y] of p) if (x < s.box[0] || y < s.box[1] || x > s.box[0] + s.box[2] || y > s.box[1] + s.box[3]) fail.push([l.from, l.field, 'outside the level']);
  }
  const d = SV.drawData(s); if (/NaN|undefined|Infinity/.test(d)) fail.push('a number is missing');
  if (fail.length || !quiet) ok(!fail.length, name, fail.slice(0, 5)); return d;
};
for (const d of documents) { const m = read(d.text); if (SV.entities(m).length) sound(`${d.id} is sound`, m); }
sound('no entities, no trouble', read('system S\nserver A\n'));
{ // made up, from a few to many, with every kind of field
  let seed = 7; const any = n => (seed = (seed * 48271) % 2147483647) % n;
  const field = (n, k) => `  f${k}: ${['text', `E${any(n)}`, `E${any(n)}?`, `E${any(n)}[]`, `E${any(n)} | E${any(n)}`][any(5)]}\n`;
  const make = (n, most) => 'system S\n' + Array.from({ length: n }, (_, i) => `entity E${i}\n` + Array.from({ length: any(most + 1) }, (_, k) => field(n, k)).join('')).join('');
  const all = Array.from({ length: 30 }, (_, i) => make(1 + i % 15, 2 + i % 9)); all.forEach((t, i) => sound(`made up, number ${i}:\n${t}`, read(t), true)); ok(true, 'thirty made up ones are sound');
  const big = read(make(60, 5)), t0 = Date.now(), once = sound('60 entities are sound', big), took = Date.now() - t0; ok(took < 3000, 'and quick enough to type beside', took);
  SV.dataScene(read(all[4])); ok(SV.drawData(SV.dataScene(big)) === once, 'the same text always gives the same picture');
}
ok(!/<script|<img/.test(SV.drawData(SV.dataScene(read('system S\nentity A\n  x: <script>alert(1)</script>\n  y: <img src=x> | b | c | d | e | f | g\n')))), 'what a text says is shown, never run');
console.log('all good');
