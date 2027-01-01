// Where the code of a part is: what can be written, what it leads to, and how it shows.
const { SV } = require('../src/core.js'), { JSDOM } = require(process.env.JSDOM || 'jsdom'), { mount } = require('../dist/system-models.js');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const text = `system Shop
entity Order
  file: text
contract Files
  file: id
worker Sales API
  file: https://github.com/acme/shop/blob/main/
  process Orders
    note: Takes them in
    file: src/orders/
    step Place order
      file: src/orders/place order#2.ts
    step Cancel order
      file: src/orders/cancel.ts:12     # where it starts
  module code
    interface Store
      file: src/store.ts:3
      save: Order
      file: id -> Order
    class Disk
      is: Store
      file: Dockerfile
database Archive
  is: Files
    file: missing, not asked for yet
  file: db/schema.sql:7
server Elsewhere
  file: https://example.com/a?b=1&c=2#L9
server Nowhere
flow Buy every 3s
  Place order -> Archive: Order
`;
const lines = text.replace('place order#2.ts', 'place order.ts'), m = SV.parse(lines, {}), at = n => SV.placeOf(m, n);
ok(!m.errors.length, 'the text reads cleanly', m.errors);
ok(at('Cancel order').file === 'src/orders/cancel.ts' && at('Cancel order').line === 12 && at('Cancel order').url === 'https://github.com/acme/shop/blob/main/src/orders/cancel.ts#L12', 'a path goes on from the address around it, to its line', at('Cancel order'));
ok(at('Place order').url.endsWith('/main/src/orders/place%20order.ts') && at('Place order').line === null && at('Orders').url.endsWith('/main/src/orders/'), 'a space in it is no trouble, and a folder is a place too', at('Place order'));
ok(at('Archive').url === null && at('Archive').file === 'db/schema.sql' && at('Archive').line === 7 && at('Nowhere') === null, 'without an address around it there is only the path');
ok(at('Elsewhere').url === 'https://example.com/a?b=1&c=2#L9' && at('Elsewhere').line === 9, 'an address of its own stays as it is', at('Elsewhere'));
ok(m.types.get('Order').fields[0].name === 'file' && m.contracts.get('Files').rules[0].name === 'file' && m.nodes.get('Archive').promise.get('file').how === 'missing', 'a field, a line of a contract and a promise called "file" stay what they were');
ok(m.nodes.get('Store').methods.map(q => q.name).join() === 'save,file' && at('Store').line === 3 && at('Disk').file === 'Dockerfile', 'and so does what an interface asks for');
const wrong = v => SV.parse(`system S\nserver A\n  file: ${v}\n`, {}).errors.length;
for (const v of ['/etc/passwd', '../secrets.txt', 'src/../../x.ts', 'javascript:alert(1)', 'file:///etc/passwd', 'https://me:pw@example.com/x', 'https://a b', 'the booking one', 'C:\\x.ts', 'text / number']) ok(wrong(v) === 1, `"${v}" is no place, and it says so`);
for (const v of ['booking.ts', 'src/[id]/page.tsx', 'app/(shop)/$id.ts:4:2', 'über/x.ts', '.github/workflows/test.yml', 'http://localhost:8080/x']) ok(!wrong(v), `"${v}" is one`);
ok(SV.search(m, 'cancel.ts').map(x => x.label + ', ' + x.why).join() === 'Cancel order, in src/orders/cancel.ts:12', 'Find knows it by its file', SV.search(m, 'cancel.ts'));
const told = (a, b) => SV.diff(a, b).changes.map(c => c.sub).join(' | ');
ok(told(lines, lines.replace('cancel.ts:12', 'cancel.ts:80')) === '', 'a line that moved is no change');
ok(told(lines, lines.replace('/blob/main/', '/blob/v2/')) === '' && told(lines, lines.replace('acme/shop/blob', 'acme/store/blob')) !== '', 'nor is another version of the same code, and another project is');
const gone = SV.diff(lines, lines.replace('    step Cancel order\n      file: src/orders/cancel.ts:12     # where it starts\n', '')); ok(gone.nodes.get('Cancel order').status === 'removed' && SV.placeOf(gone, 'Cancel order').url === null, 'what is gone is not looked for in the code of today');
ok(/its code is in src\/stop\.ts:1 now, before in src\/orders\/cancel\.ts:12/.test(told(lines, lines.replace('src/orders/cancel.ts:12', 'src/stop.ts:1'))), 'another file is', told(lines, lines.replace('src/orders/cancel.ts:12', 'src/stop.ts:1')));
ok(/no longer says where its code is/.test(told(lines, lines.replace('  file: db/schema.sql:7\n', ''))), 'and so is none');

{ // in the page
  const { window: w } = new JSDOM('<!DOCTYPE html><body><div id="a"></div></body>', { url: 'https://example.test/' }); let q = [];
  w.requestAnimationFrame = f => q.push(f); w.cancelAnimationFrame = () => {}; w.matchMedia = () => ({ matches: false }); w.ResizeObserver = class { observe() {} disconnect() {} }; w.Element.prototype.setPointerCapture = () => {};
  const copied = []; Object.defineProperty(w.navigator, 'clipboard', { configurable: true, value: { writeText: async t => { copied.push(t); } } });
  const v = mount(w.document.querySelector('#a'), { text: lines }), r = w.document.querySelector('.system-model').shadowRoot, $ = s => r.querySelector(s), go = node => v.update({ place: { node } }), heads = () => [...r.querySelectorAll('#panel h3')].map(h => h.textContent);
  (async () => {
    go('Cancel order'); const a = $('#panel .file a');
    ok(a && a.textContent === 'src/orders/cancel.ts:12' && a.href.endsWith('/cancel.ts#L12') && a.target === '_blank' && /noopener/.test(a.rel), 'the panel leads to the code, in another tab', $('#panel').innerHTML);
    $('#panel [data-copy]').click(); await 0; await 0; ok(copied.join() === a.href && $('#panel [data-copy]').textContent === 'Copied', 'and copies where it is', copied);
    go('Archive'); ok(!$('#panel .file a') && $('#panel .file b').textContent === 'db/schema.sql:7', 'without an address it only says it');
    $('#panel [data-copy]').click(); ok(copied.at(-1) === 'db/schema.sql:7', 'and can be copied too');
    go('Orders'); ok(heads().includes('Files in it') && [...r.querySelectorAll('#panel [data-show] small')].some(x => x.textContent === 'Cancel order'), 'what has parts in it lists their files', heads());
    go('code'); ok([...r.querySelectorAll('#panel [data-show]')].filter(x => x.querySelector('b').textContent === 'Dockerfile').length === 1, 'each file once');
    go('Orders');
    r.querySelector('#panel [data-show="Cancel order"]').click(); ok(v.state.node === 'Cancel order', 'and each leads to its part');
    go('Nowhere'); ok(!heads().some(h => /code|Files/.test(h)), 'where nothing is said, there is no heading');
    const asked = []; v.update({ onFile: x => asked.push(x) }); go('Cancel order'); ok(!$('#panel .file a'), 'a host that opens files itself gets a button'); $('#panel [data-file]').click();
    ok(JSON.stringify(asked) === JSON.stringify([{ part: 'Cancel order', file: 'src/orders/cancel.ts', line: 12, url: 'https://github.com/acme/shop/blob/main/src/orders/cancel.ts#L12' }]), 'and is told which', asked);
    v.destroy(); console.log('all good');
  })();
}
