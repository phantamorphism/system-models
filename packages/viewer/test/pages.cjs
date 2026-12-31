// Moves between documents in the page itself: open a library, change it, see it in its users, make and remove one.
const { boot } = require('./walk.cjs');
const p = boot(), { w, $, $$ } = p;
const ok = (c, s) => {
  if (!c) { console.log('FAIL', s, p.errors, $('#says').textContent, $('#panel').textContent.slice(0, 400)); process.exit(1); }
  console.log('ok', s);
};
const tab = name => { $$('#tabs button').find(b => b.textContent === name).click(); w.tick(40); };
const open = name => { $$('#panel [data-open]').find(b => b.dataset.open === name).click(); w.tick(40); };
const type = t => {
  $('#text').value = t;
  $('#text').dispatchEvent(new w.Event('input'));
  return new Promise(r => setTimeout(() => { w.tick(60); r(); }, 420));
};
(async () => {
  tab('Card payment');
  ok($('#changes').hidden, 'no changes to begin with');
  ok($('#panel').textContent.includes('Built on'), 'the panel says what it is built on');
  open('Finance');
  ok($('#panel').textContent.includes('Used by') && $$('#panel [data-open]').length === 2, 'the library names its two users');
  ok($$('#layers [data-node]').some(e => e.dataset.node === 'Shapes/bank') && $$('#layers [data-node]').some(e => e.dataset.node === 'Types/Money'), 'its shapes and types are on show');
  p.tap($$('#layers [data-node]').find(e => e.dataset.node === 'Types/Money'));
  w.tick(5);
  ok($('#panel').textContent.includes('currency: text'), 'a type on show opens its shape');
  await type($('#text').value.replace('  currency: text', '  currency: text\n  rounding: text'));
  tab('Card payment');
  ok(!$('#changes').hidden && $('#base').hidden, 'the user of the library has something changed, but nothing of its own to accept');
  $('#changes').click();
  w.tick(40);
  ok($('#panel').textContent.includes('rounding') && $('#panel').textContent.includes('Where it comes from'), 'the change shows, with where it comes from');
  $('#changes').click();
  w.tick(20);
  const inside = $$('#layers [data-node]').find(e => e.dataset.node === 'Payment provider/Core');
  ok(inside, 'the provider is a slab with its own parts');
  p.tap(inside);
  w.tick(40);
  ok($$('#crumbs button').map(b => b.textContent).join('/') === 'Card payment/Payment provider/Core', 'stepping inside crosses into the other document');
  ok(!$('#stage').textContent.includes('Payment provider/'), 'no long names on the drawing');
  const n = $$('#tabs button').length;
  $('#fresh').click();
  w.tick(40);
  ok($$('#tabs button').length === n + 1 && !$('#gone').hidden, 'a new document');
  await type('library Shared\nshape gate\n  box 40 10 40\n');
  ok($$('#tabs button').some(b => b.textContent === 'Shared' && b.title === 'library'), 'renamed and turned into a library as you type');
  $('#gone').click();
  ok($$('#tabs button').length === n + 1, 'asks before removing');
  $('#gone').click();
  w.tick(20);
  ok($$('#tabs button').length === n, 'and then removes it');
  ok(!p.errors.length, 'no errors');
  process.exit(0);
})();
