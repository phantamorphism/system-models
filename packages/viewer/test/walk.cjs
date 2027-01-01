// Opens the page in a simulated document and presses everything: every system, level, flow, type and change.
const fs = require('fs'), path = require('path'), { JSDOM } = require(process.env.JSDOM || 'jsdom');
const file = path.join(__dirname, '../dist/index.html');
exports.boot = store => {
  const html = fs.readFileSync(file, 'utf8').replace(/<link[^>]*>/g, '');
  const errors = [];
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.test/', beforeParse(w) {
    let q = [], now = 0;
    w.matchMedia = () => ({ matches: false });
    w.requestAnimationFrame = f => q.push(f);
    w.tick = (n = 1, ms = 33) => { while (n--) { now += ms; const a = q; q = []; a.forEach(f => f(now)); } };
    w.ResizeObserver = class { observe() {} };
    if (store) w.localStorage.setItem('system-models-1', store);
    const size = v => ({ get() { return this.id === 'stage' ? v : 0; } });
    Object.defineProperty(w.Element.prototype, 'clientWidth', size(1100));
    Object.defineProperty(w.Element.prototype, 'clientHeight', size(700));
    w.Element.prototype.setPointerCapture = () => {};
    w.addEventListener('error', e => errors.push(e.message + ' ' + String(e.error && e.error.stack).split('\n').slice(1, 3).join(' ')));
  } });
  // The drawing and its panel are in shadow roots, so look there too.
  const w = dom.window, roots = () => [w.document, ...[...w.document.querySelectorAll('.system-model')].map(h => h.shadowRoot)];
  const $$ = s => roots().flatMap(r => [...r.querySelectorAll(s)]), $ = s => $$(s)[0] || null;
  const tap = el => { for (const t of ['pointerdown', 'pointerup']) { const e = new w.Event(t, { bubbles: true }); Object.assign(e, { pointerId: 1, clientX: 5, clientY: 5 }); el.dispatchEvent(e); } };
  const esc = () => w.document.body.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return { w, $, $$, tap, esc, errors };
};
if (require.main === module) {
  const { w, $, $$, tap, esc, errors } = exports.boot();
  let n = 0;
  const check = s => { n++; w.tick(22); if (errors.length) { console.log('ERROR at', s, errors); process.exit(1); } };
  const by = (sel, key, v) => $$(sel).find(b => b.dataset[key] === v);
  const home = () => { $$('#crumbs button')[0].click(); esc(); check('home'); };
  check('start');
  for (const id of $$('#tabs button').map(b => b.dataset.sys)) {
    by('#tabs button', 'sys', id).click(); check(id);
    if ($('#says').textContent.includes('Line')) console.log(id, $('#says').textContent);
    for (const diff of $('#changes').hidden ? [0] : [0, 1]) {
      if (diff) {
        $('#changes').click(); check(id + ' changes');
        const k = $$('[data-change]').length;
        for (let i = 0; i < k; i++) { $$('[data-change]')[i].click(); check('change ' + i); $('#changes').click(); $('#changes').click(); w.tick(2); }
        console.log(id, k, 'changes');
      }
      if (!diff) { // the first and the last that the panel names, by what they are called
        const box = $('#find input'), names = $$('#panel [data-enter] b, #panel [data-flow] b').map(b => b.textContent);
        for (const name of [names[0], names.at(-1)].filter(Boolean)) {
          $('#look').click(); box.value = name; box.dispatchEvent(new w.Event('input', { bubbles: true }));
          const hit = $('#find .hit'); if (!hit || hit.querySelector('b').textContent !== name) { console.log('not found in', id, name); process.exit(1); }
          hit.click(); check('find ' + name); home();
        }
        for (const b of $$('#panel [data-follow]')) { b.click(); check('follow'); } esc(); esc(); home();
        if (!$('#lines').hidden) { $('#lines').click(); for (const k of $$('#choice input').map(x => x.value)) { const x = $$('#choice input').find(y => y.value === k); x.checked = false; x.dispatchEvent(new w.Event('change', { bubbles: true })); check('without ' + k); } $('#choice [data-all]').click(); $('#lines').click(); check('all lines'); }
      }
      const seen = new Set();
      const dive = () => { for (const name of $$('#panel [data-enter]').map(b => b.dataset.enter)) { if (seen.has(name)) continue; seen.add(name); by('#panel [data-enter]', 'enter', name).click(); check('enter ' + name); dive(); $$('#crumbs button').slice(-2)[0].click(); check('leave ' + name); } };
      if (!$('header #step').hidden) for (const o of [...$('header #step').options].map(o => o.value).reverse()) { // the steps of its plan
        $('header #step').value = o; $('header #step').dispatchEvent(new w.Event('change')); check(id + ' step ' + o);
        if (o && !$('#rest').hidden) { const all = $$('#layers [data-node]').length; $('#rest').click(); check('hide the rest'); if ($$('#layers [data-node]').length >= all) { console.log('nothing was left out at', id, o); process.exit(1); } $('#rest').click(); check('show it again'); }
      }
      if (!$('#data').hidden) {
        $('#data').click(); check(id + ' data model'); const all = $$('.card').map(e => e.dataset.type); if (!all.length) { console.log('no cards in', id); process.exit(1); }
        for (const t of all) { tap($$('.card').find(e => e.dataset.type === t)); check('entity ' + t); } home();
      }
      if (!diff) dive();
      home();
      for (const name of $$('#layers [data-node]').map(e => e.dataset.node)) { const el = by('#layers [data-node]', 'node', name); if (el) { tap(el); check('tap ' + name); home(); } }
      for (const t of $$('#panel [data-type]').map(b => b.dataset.type)) { by('#panel [data-type]', 'type', t).click(); check('type ' + t); const l = $$('#panel [data-link]')[0]; if (l) l.click(); check('link of ' + t); esc(); home(); }
      for (const f of $$('#panel [data-flow]').map(b => b.dataset.flow)) { by('#panel [data-flow]', 'flow', f).click(); w.tick(200); check('flow ' + f); { const on = $('#panel [data-walk]'); if (on) { on.click(); check('walk ' + f); for (let i = 0; i < 20 && !$('#walk [data-walk=on]').disabled; i++) { $('#walk [data-walk=on]').click(); check('step ' + i); } $('#walk [data-walk=stop]').click(); } } home(); }
    }
  }
  console.log(n, 'steps, no errors');
}
