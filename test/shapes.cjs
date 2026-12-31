// Types a new shape and icon into the page's editor and checks that the model picks them up.
const { boot } = require('./walk.cjs');
const p = boot(), { w, $, $$ } = p;
const ok = (c, s) => {
  if (!c) { console.log('FAIL', s, p.errors, $('#says').textContent); process.exit(1); }
  console.log('ok', s);
};
const type = t => {
  $('#text').value = t;
  $('#text').dispatchEvent(new w.Event('input'));
  return new Promise(r => setTimeout(() => { w.tick(60); r(); }, 420));
};
const NEW = ['shape gateway', '  box 70 30 6', '  cylinder 10 40', '', 'look star', '  path M19 1L25 27L3 10H35L13 27Z', '', 'entity Note as star'].join('\n');
(async () => {
  $$('#tabs button').find(b => b.dataset.sys === 'new').click();
  w.tick(20);
  const base = $('#text').value;
  ok($('#own').hidden, 'no own shapes to begin with');
  await type(base.replace('entity Note as page', NEW).replace('server Server', 'gateway Front gate\n\nserver Server')
    .replace('Editor -> Note keeper', 'Editor -> Front gate: SaveNote\n  Front gate -> Note keeper'));
  ok(!$('#says').textContent.includes('Line'), 'reads without complaint');
  ok($$('#own figure').length === 2, 'both shown under the text');
  const gate = $$('#layers [data-node]').find(e => e.dataset.node === 'Front gate');
  ok(gate && gate.innerHTML.includes('scale('), 'the new shape stands in the model');
  p.tap(gate);
  w.tick(5);
  ok($('#panel').textContent.includes('A gateway.'), 'the panel names it');
  await type(base.replace('server Server', 'shape gateway\n  bx 1 2\n\nserver Server'));
  ok($('#says').textContent.includes('build "bx"'), 'a mistake is explained');
  ok(!p.errors.length, 'no errors');
  const q = boot(JSON.stringify({ cur: 'finance', sys: {} }));
  q.w.tick(40);
  ok(q.$$('#own figure').length === 3 && !q.errors.length, 'the Finance library shows its own three');
  process.exit(0);
})();
