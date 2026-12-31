// Checks reading SVG files, carving them, and adding one on the page.
const SV = require('../../../tools/still.cjs').load(), { boot } = require('./walk.cjs');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x).slice(0, 600)); process.exit(1); } console.log('ok', s); };
let r = SV.readSvg('<svg viewBox="0 0 10 10"><style>.a{fill:#f00}</style><g transform="translate(5 0) scale(.5)"><rect class="a" width="10" height="10"/></g><circle cx="5" cy="5" r="2" fill="none" stroke="#00f" stroke-width="1"/></svg>');
ok(r.marks.length === 2 && r.marks[0].d === 'M50 0L100 0L100 50L50 50Z' && r.marks[0].fill === '#ff0000', 'transforms and style rules are applied', r);
ok(r.marks[1].line === '#0000ff' && r.marks[1].width === 10, 'strokes keep their width', r.marks[1]);
ok(SV.readSvg('<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 100-20z"/></svg>').marks[0].d.includes('C'), 'arcs become curves, packed flags too');
ok(SV.readSvg('hello').error && SV.readSvg('<svg></svg>').error, 'what is not an icon is refused');
r = SV.readSvg('<svg viewBox="0 0 10 10"><script>alert(1)</script><path onload="x()" d="M0 0H10V10Z"/><foreignObject><b>hi</b></foreignObject></svg>');
ok(r.marks.length === 1 && !/script|onload|hi/.test(JSON.stringify(r)), 'only shapes come through', r);
const p = boot(), { w, $, $$ } = p; w.tick(5); $$('#tabs button').find(b => b.textContent === 'New system').click(); w.tick(20);
const svg = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3 -5a9 9 0 0 0 6 -8a3 3 0 0 0 -3 -3a9 9 0 0 0 -8 6a6 6 0 0 0 -5 3"/></svg>';
const paste = new w.Event('paste', { bubbles: true, cancelable: true }); paste.clipboardData = { getData: () => svg }; $('#text').dispatchEvent(paste); w.tick(30);
ok(/\nshape pasted\n/.test($('#text').value) && /\nicon pastedicon\n/.test($('#text').value), 'a pasted SVG becomes an icon and a shape');
ok(/Added pasted/.test($('#says').textContent), 'and says how to use it', $('#says').textContent);
ok($$('#own figure').length === 2, 'both show under the text');
$('#text').value += '\npasted My part\n'; $('#text').dispatchEvent(new w.Event('input'));
setTimeout(() => { w.tick(30); ok($$('#layers [data-node]').some(e => e.dataset.node === 'My part' && e.querySelector('.cf')), 'the part stands in the model, carved'); ok(!p.errors.length, 'no errors', p.errors); process.exit(0); }, 500);
