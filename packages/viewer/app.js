// The viewer as a page: which document is open, the editor, and what is kept in this browser. The library draws the rest.
import { mount, nameOf, picture, pictures, defs, readSvg, iconText, isTaken } from 'system-models';
import { documents } from 'system-models-examples';

const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'system-models-1';
let saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} };
saved.sys = saved.sys || {};
$('defs').innerHTML = defs;

// Documents: the examples, plus any made here. Names on their first lines are how they refer to each other.
saved.own = saved.own || [];
const docs = () => [...documents.map(s => ({ before: s.text, ...s, ...saved.sys[s.id] })), ...saved.own.map(o => ({ id: o, form: 'block', mine: true, text: '', before: '', ...saved.sys[o] }))];
const find = name => docs().find(d => nameOf(d.text).name === name);

let sys, text, before, view, listed = '';
const model = () => view.model;
const read = more => { view.update({ text, before, documents: docs(), ...more }); view.fit(); };
function open(id) {
  sys = docs().find(s => s.id === id) || docs()[0]; $('gone').textContent = 'Remove document'; saved.cur = sys.id; save();
  text = sys.text; before = sys.before; $('text').value = text;
  if (view) read({ comparing: false, step: view.state.step === 0 ? 0 : null, place: {} }); // another document has other steps, and today is in all of them
  else {
    view = mount($('view'), { text, before, documents: docs(), panel: $('details'), controls: false, keys: false, scroll: 'drawing', theme: theme(), onOpen: other });
    view.update({ onChange: chrome }); chrome();
  }
  tabs();
}
function other(name) { // from the panel. If you were looking at changes, you still are, where there are any
  const d = find(name), was = view.state.comparing; if (!d) return;
  open(d.id); if (was && !$('changes').hidden) $('changes').click();
}
// The page can be told its theme from outside, on its first element.
const theme = () => document.documentElement.dataset.theme || 'auto';
new MutationObserver(() => view.update({ theme: theme() })).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

function chrome() {
  const s = view.state, m = model(), e = s.problems, own_ = before !== text;
  $('changes').hidden = !s.differs; $('changes').setAttribute('aria-pressed', s.comparing); $('base').hidden = !own_; $('gone').hidden = !sys.mine;
  const steps = s.steps.map((t, i) => `<option value="${i}">${esc(i && i <= m.steps.length ? `${i}. ${t}` : t)}</option>`).join(''); if (steps !== listed) { listed = steps; $('step').innerHTML = `<option value="">The whole plan</option>${steps}`; }
  $('step').hidden = !s.steps.length || s.data && ![...m.types.values()].some(t => t.planned || t.fields.some(f => f.planned)); $('step').value = s.step ?? ''; $('rest').hidden = !s.rest || s.data; $('rest').setAttribute('aria-pressed', s.hideRest);
  $('built').hidden = !s.planned || !!s.steps.length || s.data; $('built').setAttribute('aria-pressed', s.onlyBuilt); $('reset').hidden = !!sys.mine || !saved.sys[sys.id]; $('play').textContent = s.playing ? 'Pause' : 'Play'; $('play').hidden = s.data;
  $('describe').textContent = e.length ? `Describe, ${e.length} to fix` : 'Describe'; $('says').innerHTML = e.length ? e.slice(0, 6).map(x => `<div><b>Line ${x.line}:</b> ${esc(x.message)}</div>`).join('') : `${m.kind === 'library' ? m.shapes.size + ' shapes, ' + (m.looks.size + m.icons.size) + ' icons' : m.nodes.size + ' things, ' + m.links.length + ' links'}, ${m.types.size} types. Edits stay in this browser.`;
  const own = pictures(m); $('own').hidden = !own.length; $('own').innerHTML = own.map(o => `<figure>${o.svg}<figcaption>${esc(o.name)}</figcaption></figure>`).join('');
}
function tabs() {
  const all = docs().map(d => ({ ...d, ...nameOf(d.text) })), form = d => d.kind === 'library' ? 'files' : d.form;
  const card = s => `<button class="ui-item" data-sys="${s.id}" title="${s.kind}" aria-current="${s.id === sys.id}">${picture(form(s))}<span class="ui-item-text">${esc(s.name)}</span></button>`;
  $('tabs').innerHTML = ['system', 'library'].map(k => `<h3 class="ui-label">${k === 'system' ? 'Systems' : 'Libraries'}</h3><div>${all.filter(d => d.kind === k).map(card).join('')}</div>`).join('');
  const now = all.find(d => d.id === sys.id); $('now').innerHTML = card(now).replace(/^<button[^>]*>|<\/button>$/g, '');
}
const menu = on => { $('tabs').hidden = !on; $('now').setAttribute('aria-expanded', on); };

// ---- input ----
document.addEventListener('pointerdown', e => { if (!e.target.closest('#tabs,#now')) menu(false); }, true);
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'now') return menu($('tabs').hidden);
  if (b.dataset.sys) { menu(false); open(b.dataset.sys); }
});
$('play').onclick = () => view.update({ playing: !view.state.playing });
$('built').onclick = () => view.update({ onlyBuilt: !view.state.onlyBuilt });
$('step').onchange = () => view.update({ step: $('step').value === '' ? null : +$('step').value });
$('rest').onclick = () => view.update({ hideRest: !view.state.hideRest });
$('changes').onclick = () => view.update({ comparing: !view.state.comparing, place: { data: view.state.data } });
$('describe').onclick = $('shut').onclick = () => { const h = $('edit').hidden = !$('edit').hidden; $('describe').setAttribute('aria-pressed', !h); view.fit(); };
$('copy').onclick = () => navigator.clipboard.writeText(text).then(() => { $('says').textContent = 'Copied.'; }, () => { $('text').select(); $('says').textContent = 'Selected. Press copy on your keyboard.'; });
$('base').onclick = () => { before = text; store(); read({ comparing: false }); };
$('reset').onclick = () => { delete saved.sys[sys.id]; save(); open(sys.id); };
$('fresh').onclick = () => {
  let n = 1; while (saved.own.includes('own-' + n)) n++; let name = 'Untitled ' + n; while (find(name)) name += ' again';
  const t = `system ${name}\nabout Write "library" in place of "system" to make a library.\n\nserver Server\n  process Process\n`;
  saved.own.push('own-' + n); saved.sys['own-' + n] = { text: t, before: t }; save(); open('own-' + n);
};
$('gone').onclick = () => { // asks once more before it goes
  if ($('gone').textContent !== 'Press again to remove') { $('gone').textContent = 'Press again to remove'; return; }
  saved.own = saved.own.filter(o => o !== sys.id); delete saved.sys[sys.id]; save(); open(docs()[0].id);
};
// Anyone's own icon: an SVG file, dropped, chosen or pasted, becomes an icon and a shape in this document.
function addIcons(files) { // [{ name, text }]
  const said = []; let t = $('text').value.replace(/\s*$/, '\n');
  for (const { name, text: svg } of files) {
    const r = readSvg(svg); if (r.error) { said.push(`${name}: ${r.error}.`); continue; }
    const w = name.toLowerCase().replace(/\.svg$/, '').replace(/[^a-z0-9]+/g, '').replace(/^\d+/, '').slice(0, 24) || 'mine'; let k = w, n = 2;
    const taken = x => model().shapes.has(x) || model().icons.has(x + 'icon') || isTaken(x) || t.includes(`\nshape ${x}\n`); while (taken(k)) k = w + n++;
    t += `\n${iconText(k + 'icon', r.marks)}\nshape ${k}\n  about: drawn from ${name.replace(/[#\n]/g, ' ')}\n  cylinder 30 8\n  icon ${k}icon 66 14\n`;
    said.push(`Added ${k}. ${model().kind === 'library' ? 'Any system that uses this library can write' : 'Write'} "${k} My part" to use it.${r.lost ? ' Some of the file couldn\'t be read.' : ''}`);
  }
  if ($('edit').hidden) $('describe').click();
  if (t.trim() !== $('text').value.trim()) { $('text').value = text = t; store(); read(); tabs(); $('text').scrollTop = $('text').scrollHeight; }
  $('says').textContent = said.join(' ');
}
const readAll = list => Promise.all([...list].filter(f => /svg/i.test(f.type + f.name)).slice(0, 20).map(f => f.text().then(t => ({ name: f.name, text: t })))).then(a => { if (a.length) addIcons(a); else { if ($('edit').hidden) $('describe').click(); $('says').textContent = 'That wasn\'t an SVG file.'; } });
$('addicon').onclick = () => $('svgs').click();
$('svgs').onchange = e => { readAll(e.target.files); e.target.value = ''; };
$('text').addEventListener('paste', e => { const t = e.clipboardData && e.clipboardData.getData('text/plain'); if (t && /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?<svg[\s>]/i.test(t)) { e.preventDefault(); addIcons([{ name: 'pasted.svg', text: t }]); } });
const carries = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
document.addEventListener('dragover', e => { if (carries(e)) { e.preventDefault(); $('dropped').hidden = false; } });
document.addEventListener('dragleave', e => { if (!e.relatedTarget) $('dropped').hidden = true; });
document.addEventListener('drop', e => { $('dropped').hidden = true; if (carries(e)) { e.preventDefault(); readAll(e.dataTransfer.files); } });
const store = () => { saved.sys[sys.id] = { text, before }; save(); };
let wait; $('text').oninput = () => { clearTimeout(wait); wait = setTimeout(() => { text = $('text').value; store(); read(); tabs(); }, 350); };
$('text').onkeydown = e => { if (e.key === 'Escape') $('describe').focus(); e.stopPropagation(); };
document.addEventListener('keydown', e => { // the target may be inside the drawing, which only its path shows
  const on = e.composedPath()[0], within = s => on.closest && on.closest(s); if (within('textarea')) return;
  if (e.key === 'Escape') { if (!$('tabs').hidden) menu(false); else view.up(); }
  if (e.key === ' ' && !within('button,select')) { e.preventDefault(); $('play').click(); }
});

open(saved.cur);
