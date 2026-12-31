// Checks the built modules: each stands on its own with what it says it is built on, and carries the terms of what others made.
const fs = require('fs'), path = require('path');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : JSON.stringify(x, null, 1)); process.exit(1); } console.log('ok', s); };
const dist = f => path.join(__dirname, '../dist', f), { check } = require('../../library/dist/parse.js'), { documents } = require('../read.js'), all = require(dist('index.js')).documents;
ok(all.map(d => d.id).join() === documents.map(d => d.id).join() && all.every((d, i) => d.text === documents[i].text && (d.before ?? d.text) === documents[i].before), 'the modules say what the files say');
for (const d of all) {
  const m = require(dist(d.id + '.js')), said = ['text', 'before'].filter(k => m.default[k]).flatMap(k => check(m.default[k], { documents: m.documents.map(x => k === 'before' ? x.before ?? x.text : x.text) }).problems);
  if (said.length) ok(false, d.name + ' reads cleanly with what it brings', said);
}
ok(true, 'each reads cleanly with what it brings');
const read = f => fs.readFileSync(dist(f), 'utf8'), holds = { 'cloudflare-icons': ['BSD-3-Clause', 'Phosphor Icons'], 'aws-icons': ['AWS Architecture Icons'], 'gcloud-icons': ['Google Cloud product icons'], 'kubernetes-icons': ['Apache License', 'Phosphor Icons'], 'database-icons': ['konpa', 'Phosphor Icons', 'Paweł Kuna', 'CC0'], code: ['Apache License', 'Google'] };
for (const [id, words] of Object.entries(holds)) { const head = read(id + '.js').split('*/')[0]; ok(words.every(w => head.includes(w)), `${id} carries the terms of those who made it`, words.filter(w => !head.includes(w))); }
ok(all.every(d => holds[d.id] || !/^icon /m.test(d.text)), 'and no other document holds icons', all.filter(d => !holds[d.id] && /^icon /m.test(d.text)).map(d => d.id));
const page = fs.readFileSync(path.join(__dirname, '../../viewer/dist/index.html'), 'utf8');
ok(Object.values(holds).flat().every(w => page.includes(w)), 'the viewer, which holds them all, carries all of them');
ok(!/icons/.test(read('two-models.html').match(/^\/\/ packages\/examples.*$/gm).join()), 'the page with two models carries only the two');
console.log('all good');
