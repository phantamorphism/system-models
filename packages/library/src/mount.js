// The live view: one description, drawn in one element. Which level, what is picked, and the clock that moves everything.
// Everything it keeps is in here, so any number can stand on one page. It writes only inside the element it is given.
import { SV } from './core.js';
import { shelf } from './documents.js';
import palette from '@phantamorphism/palette/palette.css';
import drawing from './drawing.css';
import frame_ from './view.css';

const esc = SV.esc, NS = 'http://www.w3.org/2000/svg';
// Palette's tokens stand on :root, which is the page's. In here they stand on the host, so neither page nor model changes the other's.
const STYLE = `<style>:host{all:initial}\n${palette.replaceAll(':root', ':host')}\n${drawing}${frame_}</style>`;
const line = (k, w, more = '', c = 'var(--h0)') => `<path d="M${k === 'read' ? 2 : 0} 5H34" stroke="${c}" stroke-width="${w}"${more}/>`;
const KEY = [['message', line('message', 2.5), 'sends'], ['stream', line('stream', 6), 'streams'], ['read', line('read', 4, ' stroke-linecap="round" stroke-dasharray=".1 7"'), 'reads'], ['uses', line('uses', 2.5, '', 'var(--ink)'), 'depends on'], ['keeps', line('keeps', 2.5, ' stroke-dasharray="6 5"', 'var(--ink)'), 'keeps an interface'], ['like', line('like', 2.5, ' stroke-dasharray="12 4 1.5 4"', 'var(--ink)'), 'works like'], ['does', line('does', 3.4, ' stroke-linecap="round" stroke-dasharray=".1 7"', 'var(--ink)'), 'is done by'], ['planned', line('planned', 6, ' stroke-opacity=".3"', 'var(--ink)'), 'not built yet'], ['past', line('past', 2.5, ' stroke-opacity=".6" stroke-dasharray="2 8" stroke-linecap="round"', 'var(--ink)'), 'gone by then'], ...[['one', 'one'], ['maybe', 'none or one'], ['many', 'any number']].map(([k, t]) => [k, `<g class="rel p-1" transform="translate(0 5)"><path d="M0 0H32"/><path d="M33-8V8"/><g transform="translate(33 0)">${SV.dataMark(k, -1)}</g></g>`, t])];
const VIEW = tools => `<div id="view"${tools ? ' class="tools"' : ''}>
  <svg id="stage" role="application" aria-label="The system, drawn"></svg>
  <nav id="crumbs" aria-label="Where you are"></nav>${tools ? `
  <div id="tools" class="float">${tools === 'play' ? '' : '<button class="ui-button ui-plain" id="changes" aria-pressed="false">What changed</button>'}<button class="ui-button ui-plain" id="built" aria-pressed="false" title="Acts out only what is built, and leaves out what is planned" hidden>Only what is built</button><select class="ui-input" id="step" aria-label="How far the plan has come" title="Shows the system as it is after each step of the plan" hidden></select><button class="ui-button ui-plain" id="rest" aria-pressed="false" title="Leaves out of the drawing what isn't there at this point" hidden>Hide the rest</button><button class="ui-button ui-plain" id="play">Pause</button></div>` : ''}
  <div id="key">${KEY.map(([k, s, t]) => `<span data-k="${k}"><svg viewBox="0 0 34 10">${s}</svg>${t}</span>`).join('')}</div>
  <div id="zoom"><div class="float"><button class="ui-button ui-plain" id="look" aria-haspopup="dialog" aria-expanded="false" title="Find a part, a type or a flow. Or press /">Find</button><button class="ui-button ui-plain" id="lines" aria-expanded="false" aria-controls="choice" title="Choose which lines are drawn" hidden>Lines</button><button class="ui-button ui-plain" id="data" aria-pressed="false">Data model</button></div><div class="float"><button class="ui-button ui-plain ui-only" id="out" aria-label="Zoom out">−</button><button class="ui-button ui-plain" id="fit">Fit</button><button class="ui-button ui-plain ui-only" id="in" aria-label="Zoom in">+</button></div></div>
  <div id="walk" class="float" role="group" aria-label="Step by step" hidden><button class="ui-button ui-plain ui-only" data-walk="back" aria-label="The step before" title="The step before. Or press ←">←</button><span aria-live="polite"></span><button class="ui-button ui-plain ui-only" data-walk="on" aria-label="The next step" title="The next step. Or press →">→</button><button class="ui-button ui-plain ui-only" data-walk="stop" aria-label="Stop stepping" title="Stop stepping">×</button></div>
  <div id="choice" role="group" aria-label="Which lines are drawn" hidden></div>
  <dialog id="find" class="ui-dialog ui-find" aria-label="Find in this system"><label><input type="search" role="combobox" aria-label="What to find" aria-expanded="true" aria-controls="hits" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="A part, a type, a flow, or a word about it"></label><div id="hits" role="listbox" aria-label="What was found"></div></dialog>
  <div id="say" aria-live="polite"></div>
</div>`;
const PANEL = '<aside id="panel" class="ui" aria-label="Details"></aside>';

export function mount(element, options = {}) {
const doc = element && element.ownerDocument, win = doc && doc.defaultView; if (!win) throw new TypeError('mount needs an element of a page to draw in');
const given = { text: '', before: null, documents: [], theme: 'auto', panel: true, controls: true, keys: true, scroll: 'page', onChange: null, onProblems: null, onOpen: null, onFile: null };
for (const k of Object.keys(given)) if (options[k] !== undefined) given[k] = options[k];

// Shadow roots, so that this page's styles and ids and the host's never meet. The panel gets its own when it stands somewhere else.
const hosts = [], root = (into, html, side) => { const h = doc.createElement('div'); h.className = 'system-model'; if (side) h.dataset.side = ''; into.append(h); hosts.push(h); const r = h.attachShadow({ mode: 'open' }); r.innerHTML = STYLE + html; return r; };
const apart = given.panel && given.panel !== true;
const main = root(element, `<div id="root"><div id="body"${given.panel === true ? ' class="both"' : ''}>${VIEW(given.controls)}${given.panel === true ? PANEL : ''}</div></div>`);
const side = apart ? root(given.panel, `<svg id="defs" aria-hidden="true">${SV.DEFS}</svg>${PANEL}`, true) : null, roots = side ? [main, side] : [main];
const $ = id => main.getElementById(id) || side && side.getElementById(id);
const still = !!win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches;
const dress = () => hosts.forEach(h => { if (given.theme === 'light' || given.theme === 'dark') h.dataset.theme = given.theme; else delete h.dataset.theme; });

// What the description refers to, as it is now and as it was. It is always on its own shelf, as it reads here.
const before = () => given.before === null ? given.text : given.before;
const book = which => shelf(given.documents, which, which === 'before' ? before() : given.text);
const drifted = name => (book('before').get(name) || {}).text !== (book('text').get(name) || {}).text;
const differs = () => before() !== given.text || [...plain.deps.keys()].some(drifted);
const L = n => SV.label(model, n);

let model, plain, sim, scene, layer, labels, gone = false;
let view = { at: null, flow: null, data: false, does: null, line: null }, left = {}, pick = {}, trail = null, hidden = new Set(options.hide || []), compare = !!options.comparing, wanted = options.step ?? (options.onlyBuilt ? 0 : null), step = null, rest = !!options.hideRest, playing = options.playing === undefined ? !still : !!options.playing;
let cam = { x: 0, y: 0, k: 1 }, moved = false, fitK = 1, dirty = true, move = null, els = new Map(), tokens = new Map(), fx = [], words = [], heldKey = {};
const stage = $('stage');
stage.innerHTML = SV.DEFS + '<g id="layers"></g><g id="labels" class="labels"></g>';
const layers = stage.querySelector('#layers'); labels = stage.querySelector('#labels');
const node = n => model.nodes.get(n), type = t => model.types.get(t), hue = t => `var(${type(t).hue < 0 ? '--mute' : '--h' + type(t).hue})`;

const spotOf = () => [view.at, view.flow, view.data, view.does].join('|'), asked = p => !!p && !!model.design && model.design.parts.has(p);
function rebuild(stay) { // a reader who stays, and has moved the drawing themselves, keeps their view of it
  const held = stay && moved && { ...cam }, where = spotOf();
  plain = SV.parse(given.text, { docs: book('text') }); model = compare ? SV.diff(before(), given.text, book('before'), book('text')) : plain;
  step = SV.point(plain, wanted); if (step > 0) wanted = plain.steps[step - 1] ?? 'later'; // kept by its name, so that a step put in before it doesn't move the reader
  if (view.at && !node(view.at)?.children.length || view.data && !SV.entities(plain).length) view = { at: null, flow: null, data: false };
  if (!model.roots.length && SV.entities(model).length) view = { at: null, flow: null, data: true }; // all there is to see so far
  if (view.flow && !model.flows.some(f => f.name === view.flow)) view.flow = null;
  if (!view.flow || view.line >= flowOf().steps.length) view.line = null;
  if (view.does && !asked(view.does)) view.does = null;
  if (pick.node && !node(pick.node) || pick.type && !type(pick.type) || pick.line && !pick.line.every(node)) pick = {};
  trail = trail && node(trail.name) ? SV.reach(model, trail.name, trail.way, hidden) : null;
  sim = new SV.Sim(model, { step }); for (let i = 0; i < 240; i++) sim.step(1 / 30); sim.hits.length = 0;
  draw(); if (held && where === spotOf()) { cam = held; moved = true; }
  chrome(); if (given.onProblems) given.onProblems(problems());
}
// What is drawn: all of it, or only what is there at this point. Somebody who asks for what isn't there still gets to see it.
const shown = () => { const m = rest ? SV.asOf(model, step) : model; return view.flow ? m.flows.some(f => f.name === view.flow) ? m : model : !view.at || m.nodes.get(view.at)?.children.length ? m : model; };
function draw(go) {
  const old = layer, oldCam = { ...cam };
  scene = view.data ? SV.dataScene(model, compare, step) : view.does ? SV.designScene(model, view.does) : SV.scene(shown(), view, compare, step); if (compare && !view.does) SV.countChanges(scene);
  layer = doc.createElementNS(NS, 'g'); layers.append(layer);
  layer.innerHTML = view.data ? SV.drawData(scene) : `<g>${SV.drawGround(scene)}</g><g>${[...scene.items.values()].sort((a, b) => a.d - b.d).map(i => SV.drawItem(scene, i, heldBy(i))).join('')}</g>`;
  els = new Map([...layer.lastChild.children].filter(e => e.dataset.node).map(e => [e.dataset.node, e])); tokens = new Map(); fx = []; words = []; heldKey = {};
  scene.order = [...scene.items.values()].sort((a, b) => a.d - b.d);
  fit(); sift(); focus(); dirty = true;
  if (old) {
    if (still || !go || !go.dir) settle();
    else { [...layers.children].forEach(l => l !== old && l !== layer && l.remove()); move = { t: 0, old, from: oldCam, to: { ...cam }, dir: go.dir, at: go.at || [stage.clientWidth / 2, stage.clientHeight / 2] }; }
  }
}
const heldBy = i => i.node.act === 'queue' ? SV.heldCubes(sim.held(i.name)) : i.node.nat && i.node.nat.works ? SV.inLine(sim.queued(i.name)) : '';
function fit() {
  const W = stage.clientWidth || 900, H = stage.clientHeight || 600, b = scene.box, top = 46, foot = (view.data ? 66 : 0) + (parseFloat(win.getComputedStyle($('view')).paddingBottom) || 0); // the cards are full of words, so they stay clear of the buttons
  fitK = Math.min((W - 24) / b[2], (H - top - foot - 16) / b[3], 1.25); const k = Math.max(fitK, W < 600 ? .56 : .4);
  cam = { k, x: W / 2 - (b[0] + b[2] / 2) * k, y: top + (H - top - foot) / 2 - (b[1] + b[3] / 2) * k }; moved = false;
  if (view.data) { if (b[2] * k > W) cam.x = -b[0] * k; if (b[3] * k > H - top - foot) cam.y = top - b[1] * k; } // what doesn't fit is read from its first card
  dirty = true;
}
const settle = () => { move = null; [...layers.children].forEach(l => l !== layer && l.remove()); layer.removeAttribute('opacity'); }; // stops a move between levels where it was going
// Moving between levels. dir 1 goes in, -1 comes out.
function go(next, dir, at, keepPick) { view = { at: null, flow: null, data: false, does: null, line: null, ...next }; if (!keepPick) pick = {}; if (view.flow || view.data || view.does) trail = null; draw({ dir, at }); chrome(); }
const slab = name => view.data ? null : scene.slabs.find(s => s.name === name && name !== view.at);
const spot = name => { const i = scene.items.get(name), r = scene.slabs.find(s => s.name === name); const p = i ? SV.P(i.cx, i.cy, i.z + 30) : r ? SV.P(r.x + r.w / 2, r.y + r.h / 2, r.z) : null; return p && [p[0] * cam.k + cam.x, p[1] * cam.k + cam.y]; };
const enter = name => go({ at: name }, 1, spot(name));
const up = () => { if (pick.node || pick.type || pick.line) { pick = {}; focus(); chrome(); } else if (trail) stop(); else if (view.line !== null) walk(null); else if (view.data) leave(); else if (view.flow || view.does) go({}, -1); else if (view.at) go({ at: node(view.at).parent }, -1); else return false; return true; };
const leave = () => go(left.at && node(left.at)?.children.length ? { at: left.at } : left.flow && model.flows.some(f => f.name === left.flow) ? { flow: left.flow } : {}, -1); // back to where they came from
const data = () => { if (view.data) leave(); else { left = view; go({ data: true }, 1); } };
// Kinds of lines that the reader has put away. Where the parts stand doesn't change.
const SORTS = ['message', 'stream', 'read', 'uses', 'keeps'], kindsHere = () => SORTS.map(k => [k, [...model.links, ...model.ties].filter(l => l.kind === k && l.status !== 'removed').length]).filter(([, n]) => n);
function sift() {
  if (view.data) return; scene.roads.forEach(r => r.lanes.forEach(l => { l.hid = hidden.has(l.kind); }));
  layer.querySelectorAll('[data-lane]').forEach(x => { const [r, i] = x.dataset.lane.split('.'); x.classList.toggle('hid', scene.roads[r].lanes[i].hid); }); layer.querySelectorAll('[data-road]').forEach(x => x.classList.toggle('hid', scene.roads[x.dataset.road].lanes.every(l => l.hid))); dirty = true;
}
function hide(kinds) { hidden = new Set([...kinds].filter(k => SORTS.includes(k))); if (trail) trail = SV.reach(model, trail.name, trail.way, hidden); sift(); focus(); chrome(); }
function offer() { // the lines there are in this system, each to be put away and taken out again
  const all = kindsHere(), off = all.filter(([k]) => hidden.has(k)).length, b = $('lines'); b.hidden = view.data || all.length < 2 && !off; if (b.hidden) $('choice').hidden = true;
  b.textContent = off ? `Lines, ${off} hidden` : 'Lines'; b.setAttribute('aria-pressed', !!off); b.setAttribute('aria-expanded', !$('choice').hidden);
  const held = main.activeElement && main.activeElement.closest('#choice') && main.activeElement.value;
  $('choice').innerHTML = all.map(([k, n]) => { const [, sample, words] = KEY.find(q => q[0] === k); return `<label class="ui-check"><input type="checkbox" value="${k}"${hidden.has(k) ? '' : ' checked'}><svg viewBox="0 0 34 10" aria-hidden="true">${sample}</svg><span>${cap(words)}</span><small>${n}</small></label>`; }).join('') + (off ? '<button class="ui-button ui-plain" data-all>Show all</button>' : '');
  if (held) $('choice').querySelector(`[value="${held}"]`)?.focus(); main.querySelectorAll('#key [data-k]').forEach(x => x.classList.toggle('off', hidden.has(x.dataset.k)));
}
// Following the lines from a part, over all levels: `way` is 'from' for what it reaches and 'to' for what reaches it. It lasts until somebody ends it.
function follow(name, way) { trail = SV.reach(model, name, way, hidden); pick = {}; if (view.flow || view.data || view.does || !reached().size) go({ at: node(name).parent }, -1); focus(); chrome(); }
// Through a flow one step at a time. `view.line` is the step that is shown, and it runs again and again until the reader goes on.
const flowOf = () => model.flows.find(f => f.name === view.flow), live_ = s => s.links.filter(l => l.status !== 'removed' && scene.laneOf.has(l));
let beat = 0;
function walk(i) { const f = flowOf(); if (!f || !f.steps.length) return; view.line = i === null ? null : Math.max(0, Math.min(f.steps.length - 1, i)); beat = 0; pick = {}; focus(); chrome(); if (view.line !== null) { const l = live_(f.steps[view.line])[0]; if (l) { bring(l.from); bring(l.to); } } }
const LOOP = 2.3, FLY = 1.5; // seconds: one round, and how much of it something is on its way
const walking = () => { const s = flowOf().steps[view.line], u = playing ? beat % LOOP / FLY : .5; return u > 1 ? [] : live_(s).map((link, i) => ({ uid: `walk ${view.line} ${i}`, link, flow: view.flow, step: view.line, type: s.type, id: 1, marks: s.marks, t0: sim.t - u, dur: 1 })); };
const stop = () => { trail = null; focus(); chrome(); };
/** What is lit here: the parts on this level that are on the way, or that hold something that is. */
const reached = () => new Set([...scene.items.keys()].filter(n => node(n) && SV.leaves(model, n).some(x => trail.at.has(x))));
function show(name) { // the level where this thing can be seen
  const n = node(name), was = SV.up(model, view.at || '').length, p = n.parent;
  if (!scene.items.has(name) && !(view.at === p && slab(name)) || view.does || view.flow && !model.flows.find(f => f.name === view.flow).steps.some(s => s.links.some(l => l.from === name || l.to === name))) go({ at: p }, SV.up(model, p || '').length >= was ? 1 : -1, null);
  pick = { node: name }; focus(); chrome();
}
function showLink(l) {
  if (SV.within(model, l) && l.flows && l.flows.length && l.status !== 'removed') { go({ flow: l.flows[0] }, 1, null, true); focus(); chrome(); return; }
  const a = SV.up(model, l.from), b = SV.up(model, l.to), both = a.find(x => b.includes(x)) || null;
  if (view.at !== both || view.flow || view.data || view.does) go({ at: both }, 1, null, true); focus(); chrome();
}
function focus() {
  if (view.data) { // the card that is picked, with its lines and whatever they lead to. What isn't an entity has no card
    const t = pick.type && scene.cards.some(c => c.name === pick.type) ? pick.type : null, near = new Set([t]);
    layer.querySelectorAll('[data-rel]').forEach(x => { const l = scene.lines[x.dataset.rel], hit = l.from === t || l.to === t; if (hit) near.add(l.from).add(l.to); x.classList.toggle('on', hit); });
    layer.querySelectorAll('.card').forEach(x => { x.classList.toggle('on', near.has(x.dataset.type)); x.classList.toggle('picked', x.dataset.type === t); });
    layer.classList.toggle('focus', !!t); scene.lit = null; labels.classList.remove('focus'); return;
  }
  const lit = new Set(), nodes = new Set(); let on = false;
  const e = pick.type && type(pick.type).entity;
  if (pick.line) { // one connection, whatever runs along it
    const r = scene.roads.find(r => pick.line.includes(r.a) && pick.line.includes(r.b)); if (r) { on = true; lit.add('r' + r.id); r.lanes.forEach((_, i) => lit.add(r.id + '.' + i)); nodes.add(r.a).add(r.b); }
  } else if (view.line !== null && !pick.node && !pick.type) {
    const s = flowOf().steps[view.line], now = new Set(s.links); on = true;
    scene.roads.forEach(r => r.lanes.forEach((l, i) => { if (l.links.some(x => now.has(x))) { lit.add(r.id + '.' + i).add('r' + r.id); nodes.add(r.a).add(r.b); } }));
  } else if (trail && !pick.node && !pick.type && !view.flow && !view.data && !view.does) {
    for (const n of reached()) nodes.add(n); on = nodes.size > 0; if (scene.items.has(trail.name)) nodes.add(trail.name);
    for (const n of scene.items.keys()) if (node(n) && SV.up(model, n).includes(trail.name)) nodes.add(n);
    scene.roads.forEach(r => r.lanes.forEach((l, i) => { if (l.links.some(x => trail.lines.has(x))) { on = true; lit.add(r.id + '.' + i).add('r' + r.id); nodes.add(r.a).add(r.b); } }));
  }
  if (pick.type || pick.node) {
    on = true; if (pick.node) nodes.add(pick.node);
    if (pick.node && slab(pick.node)) for (const n of scene.items.keys()) if (node(n) && n !== pick.node && SV.up(model, n).includes(pick.node)) nodes.add(n); // it stands open here, so what is picked is all that stands on it
    const mine = new Set(nodes);
    scene.roads.forEach(r => r.lanes.forEach((l, i) => {
      const hit = pick.type ? l.types.some(t => t === pick.type || e && type(pick.type).sort === 'entity' && type(t).entity === e) : mine.has(r.a) || mine.has(r.b);
      if (hit) { lit.add(r.id + '.' + i); lit.add('r' + r.id); nodes.add(r.a); nodes.add(r.b); }
    }));
    if (pick.type && !lit.size) on = false;
  }
  layer.classList.toggle('focus', on); labels.classList.toggle('focus', on); scene.lit = { on, lit, nodes };
  layer.querySelectorAll('[data-lane]').forEach(x => x.classList.toggle('on', lit.has(x.dataset.lane)));
  layer.querySelectorAll('[data-road]').forEach(x => x.classList.toggle('on', lit.has('r' + x.dataset.road)));
  els.forEach((x, n) => { x.classList.toggle('on', nodes.has(n)); x.classList.toggle('picked', n === (pick.node || !pick.type && !pick.line && trail && trail.name)); }); layer.querySelectorAll('[data-slab]').forEach(x => x.classList.toggle('picked', x.dataset.slab === pick.node && view.at !== pick.node)); dirty = true;
}

// ---- finding, and moving by keyboard ----
const KEEPS = 6; let hits = [], on = 0, recent = [];
const same = (a, b) => a.sort === b.sort && a.name === b.name;
/** Where the reader is, kept once they have been there for a moment. */
const visited = () => { const [sort, name] = pick.node ? ['part', pick.node] : pick.type ? ['type', pick.type] : view.flow ? ['flow', view.flow] : view.at ? ['part', view.at] : []; if (name) recent = [{ sort, name }, ...recent.filter(x => !same(x, { sort, name }))].slice(0, KEEPS + 1); };
const there = x => x.sort === 'part' ? !!node(x.name) : x.sort === 'type' ? !!type(x.name) : model.flows.some(f => f.name === x.name);
const hitRow = (x, i) => {
  const n = x.sort === 'part' && node(x.name), f = x.sort === 'flow' && model.flows.find(q => q.name === x.name), up = n ? SV.up(model, x.name).slice(1).map(L) : [];
  const what = n ? phrase(n.kind) + (up.length ? `, in ${up.join(', in ')}` : '') : f ? `a flow, ${when(f)}` : `${a(type(x.name).sort)}${type(x.name).fields.length ? ` with ${type(x.name).fields.map(q => q.name).join(', ')}` : ''}`;
  return `<div class="ui-item hit" role="option" id="hit${i}" data-hit="${i}" aria-selected="${i === on}">${n ? icon(n) : f ? '<svg viewBox="0 0 34 34" aria-hidden="true"><path class="way" d="M5 17H27M20 10L27 17L20 24"/></svg>' : `<svg viewBox="-30 -44 60 48" aria-hidden="true">${SV.glyph(model, x.name, 1)}</svg>`}<div><b>${esc(n ? L(x.name) : f ? f.label || f.name : x.name)}</b><small>${esc(what)}</small>${x.why ? `<small>${esc(x.why)}</small>` : ''}</div></div>`;
};
function hunt() { // what was typed, or where the reader was last
  const asked = $('find').querySelector('input').value.trim(), all = asked ? SV.search(model, asked) : recent.filter(there).slice(0, KEEPS), most = 30;
  hits = all.slice(0, most); on = 0;
  $('hits').innerHTML = (!asked && hits.length ? '<h3 class="ui-label">Where you were</h3>' : '') + hits.map(hitRow).join('') + (all.length > most ? `<p>And ${all.length - most} more. Another word narrows it down.</p>` : asked && !all.length ? `<p>Nothing here has ${esc(asked)} in its name, its note, its state or its fields.</p>` : ''); mark();
}
const mark = () => { $('hits').querySelectorAll('[data-hit]').forEach(x => x.setAttribute('aria-selected', +x.dataset.hit === on)); const now = $('hits').querySelector(`[data-hit="${on}"]`), box = $('find').querySelector('input'); if (now) { box.setAttribute('aria-activedescendant', now.id); if (now.scrollIntoView) now.scrollIntoView({ block: 'nearest' }); } else box.removeAttribute('aria-activedescendant'); };
const found = () => $('find').hasAttribute('open');
const shut = back => { if (!found()) return; $('find').removeAttribute('open'); $('look').setAttribute('aria-expanded', false); if (back) (stage.tabIndex >= 0 ? stage : $('look')).focus({ preventScroll: true }); };
const look = () => { const box = $('find').querySelector('input'); $('find').setAttribute('open', ''); $('look').setAttribute('aria-expanded', true); box.value = ''; hunt(); box.focus({ preventScroll: true }); };
function visit(x, inside) { // goes to what was found
  if (x.sort === 'flow') return go({ flow: x.name }, 1);
  if (x.sort === 'part') { const n = node(x.name); if (rest && SV.away(model, x.name, step)) update({ hideRest: false }); if (inside && n.children.length) return go({ at: x.name }, 1); show(x.name); return bring(x.name); }
  pick = { type: x.name }; const own = model.links.filter(l => l.status !== 'removed' && (l.type === x.name || type(l.type).entity === x.name)), seen = view.data ? scene.cards.some(c => c.name === x.name) : scene.roads.some(r => r.lanes.some(l => l.links.some(q => own.includes(q))));
  if (!seen && own.length) showLink(own[0]); else { focus(); chrome(); }
}
const choose = (i, inside) => { const x = hits[i]; if (!x || !there(x)) return; shut(true); visit(x, inside); };
function bring(name) { // a reader who has zoomed in may have to be moved along
  const p = spot(name), W = stage.clientWidth, H = stage.clientHeight; if (!p || !W || p[0] > 60 && p[0] < W - 60 && p[1] > 70 && p[1] < H - 70) return;
  cam.x += W / 2 - p[0]; cam.y += H / 2 - p[1]; dirty = moved = true;
}
const WAY = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
function walkTo(k) { // the nearest one that way, as it stands on the screen
  const all = view.data ? scene.cards.map(c => [c.name, c.x + c.w / 2, c.y + c.h / 2]) : [...scene.items.values()].filter(i => node(i.name)).map(i => [i.name, ...SV.P(i.cx, i.cy, i.z)]), now = view.data ? pick.type : pick.node, floor = now && !view.data && slab(now), me = all.find(p => p[0] === now) || floor && [now, ...SV.P(floor.x + floor.w / 2, floor.y + floor.h / 2, floor.z)], [dx, dy] = WAY[k];
  const far = p => { const x = p[1] - me[1], y = p[2] - me[2], ahead = x * dx + y * dy, aside = Math.abs(x * dy) + Math.abs(y * dx); return ahead > 4 && aside < ahead * 2.5 ? ahead + aside * 2 : Infinity; };
  const to = me ? all.filter(p => p !== me && far(p) < Infinity).sort((p, q) => far(p) - far(q))[0] : all.sort((p, q) => p[1] + p[2] - q[1] - q[2])[0]; if (!to) return;
  pick = view.data ? { type: to[0] } : { node: to[0] }; focus(); chrome(); if (!view.data) bring(to[0]);
  $('say').textContent = view.data ? to[0] : `${L(to[0])}, ${phrase(node(to[0]).kind)}${node(to[0]).children.length ? '. Enter steps inside' : ''}`;
}
const out = () => { const was = view.at; if (view.data) leave(); else if (view.flow || view.does) go({}, -1); else if (was) { go({ at: node(was).parent }, -1); if (!trail && (scene.items.has(was) || slab(was))) { pick = { node: was }; focus(); chrome(); } } else return false; return true; };
/** A key that was pressed while the reader is in here. Says whether it did something. */
function press(e) {
  const k = e.key, mod = e.metaKey || e.ctrlKey, at = (e.composedPath && e.composedPath()[0]) || e.target, within = s => !!(at && at.closest && at.closest(s));
  if (within('input,textarea')) return false;
  if (mod ? k.toLowerCase() === 'k' && !e.altKey && !e.shiftKey : k === '/') { look(); return true; }
  if (mod || e.altKey) return false;
  if (k === 'Escape') return up();
  if (within('button,select,a')) return false;
  if (k === ' ') { playNow(); return true; }
  if (within('aside')) return false; // there the arrows scroll
  if (view.line !== null && (k === 'ArrowLeft' || k === 'ArrowRight')) { walk(view.line + (k === 'ArrowLeft' ? -1 : 1)); return true; }
  if (WAY[k]) { walkTo(k); return true; }
  if (k === 'Enter' && pick.node && node(pick.node)) { const n = node(pick.node); if (n.children.length && view.at !== n.name) enter(n.name); else if (scene.items.get(n.name)?.ext) show2(n.name); else return false; return true; }
  if (k === 'Backspace') return out();
  if (k === '+' || k === '=') middle(1.3); else if (k === '-' || k === '_') middle(1 / 1.3); else if (k === 'f' || k === 'F') fit(); else return false;
  return true;
}

// ---- clock ----
let last = 0, slow = 0, clock = 0;
function frame(now) {
  clock = win.requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (playing) { sim.step(dt); beat += dt; }
  if (move) zoomThrough(dt); else layer.setAttribute('transform', `translate(${cam.x} ${cam.y}) scale(${cam.k})`);
  paint(dt);
  if (dirty && !move) { drawLabels(); dirty = false; }
  if ((slow += dt) > .2) { slow = 0; live(); visited(); }
}
function zoomThrough(dt) {
  move.t = Math.min(1, move.t + dt / .55); const e = 1 - (1 - move.t) ** 3, [ax, ay] = move.at, W = stage.clientWidth / 2, H = stage.clientHeight / 2;
  const put = (l, c, s, px, py, o) => { l.setAttribute('transform', `translate(${px + (c.x - px) * s} ${py + (c.y - py) * s}) scale(${c.k * s})`); l.setAttribute('opacity', o); };
  if (move.dir > 0) { put(move.old, move.from, 1 + e * 2.2, ax, ay, Math.max(0, 1 - e * 1.7)); const s = .35 + .65 * e; put(layer, move.to, s, ax + (W - ax) * e, ay + (H - ay) * e, Math.min(1, e * 1.4)); }
  else { put(move.old, move.from, 1 - e * .7, W, H, Math.max(0, 1 - e * 1.7)); put(layer, move.to, 2.2 - 1.2 * e, W, H, Math.min(1, e * 1.4)); }
  labels.setAttribute('opacity', 0);
  if (move.t >= 1) { move.old.remove(); layer.removeAttribute('opacity'); move = null; dirty = true; }
}
function paint(dt) {
  const items = layer.lastChild, seen = new Set(), size = Math.max(1, Math.min(1.7, .85 / cam.k));
  for (const k of view.line === null ? sim.tokens : walking()) {
    const lane = scene.laneOf.get(k.link); if (!lane || lane.gone || lane.hid) continue; seen.add(k.uid);
    if (view.flow && k.flow !== view.flow) continue;
    let el = tokens.get(k.uid);
    if (!el) {
      el = doc.createElementNS(NS, 'g'); el.innerHTML = k.ask ? `<circle r="5.500" class="h${lane.hue}"/>` : `<g transform="scale(${size})">${SV.glyph(model, k.type, k.id, k.marks)}</g>`;
      el.dataset.type = k.type; if (k.again || k.dead) el.insertAdjacentHTML('beforeend', `<circle class="ring2" cy="${-24 * size}" r="${30 * size}"/>`); el.setAttribute('class', 'item token' + (k.old ? ' old' : '')); tokens.set(k.uid, el); el.slot_ = -1;
    }
    let u = Math.min(1, (sim.t - k.t0) / k.dur); if (lane.kind !== 'stream') u = u * u * (3 - 2 * u); if (k.ask) u = 1 - u;
    const f = u * (lane.xy.length - 1), i = Math.min(lane.xy.length - 2, f | 0), g = f - i, a = lane.xy[i], b = lane.xy[i + 1];
    const x = a[0] + (b[0] - a[0]) * g, y = a[1] + (b[1] - a[1]) * g, d = lane.s[i][0] + lane.s[i][1];
    const edge = Math.min(1, u * 9 + .25, (1 - u) * 9 + .25);
    el.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - (k.ask ? 0 : 5)).toFixed(1)}) scale(${edge.toFixed(2)})`);
    const dim = scene.lit?.on && !scene.lit.lit.has(lane.road.id + '.' + lane.road.lanes.indexOf(lane)); el.style.opacity = dim ? .12 : 1;
    let slot = scene.order.findIndex(o => o.d > d); if (slot < 0) slot = scene.order.length;
    if (slot !== el.slot_) { el.slot_ = slot; items.insertBefore(el, slot < scene.order.length ? els.get(scene.order[slot].name) : null); }
  }
  tokens.forEach((el, id) => { if (!seen.has(id)) { el.remove(); tokens.delete(id); } });
  for (const h of sim.hits.splice(0)) { if (view.line !== null) continue; // while one step is shown, the rest goes on unseen
    const n = scene.repOf.get(h.node) || SV.up(model, h.node).find(x => scene.items.has(x)), i = scene.items.get(n), el = els.get(n); if (!i || !el) continue;
    if (i.node.act === 'queue' || i.node.nat?.works) { const key = heldBy(i); if (heldKey[n] !== key) { heldKey[n] = key; el.querySelector('.hop').innerHTML = SV.formOf(model, n, key); } }
    if (h.said && playing) { const [x, y] = SV.P(i.cx, i.cy, i.z), w = doc.createElementNS(NS, 'text'); w.setAttribute('class', 'said'); w.setAttribute('text-anchor', 'middle'); w.setAttribute('font-size', Math.max(15, 13 / cam.k)); w.textContent = h.said; items.append(w); words.push({ w, x, y: y - 92, t: 0 }); if (words.length > 12) words.shift().w.remove(); }
    if (h.hue === null || still || fx.some(f => f.n === n && f.t < .2)) continue;
    const [x, y] = SV.P(i.cx, i.cy, i.z), r = doc.createElementNS(NS, 'ellipse');
    r.setAttribute('class', 'ripple p' + h.hue); r.setAttribute('cx', x); r.setAttribute('cy', y); items.insertBefore(r, el); fx.push({ n, el, r, t: 0 });
  }
  words = words.filter(q => { q.t += dt; if (q.t > 1.5) { q.w.remove(); return false; } q.w.setAttribute('x', q.x); q.w.setAttribute('y', (q.y - q.t * 9).toFixed(1)); q.w.style.opacity = Math.min(1, (1.5 - q.t) * 2.5); return true; });
  fx = fx.filter(f => {
    f.t += dt; const u = f.t / .7; if (u >= 1) { f.r.remove(); f.el.querySelector('.hop').removeAttribute('transform'); return false; }
    const R = 34 + 34 * u; f.r.setAttribute('rx', R * 1.2247); f.r.setAttribute('ry', R * .7071); f.r.style.opacity = 1 - u;
    f.el.querySelector('.hop').setAttribute('transform', `translate(0 ${(-6 * Math.sin(Math.min(1, u * 1.8) * Math.PI)).toFixed(1)})`); return true;
  });
}
function drawLabels() {
  labels.removeAttribute('opacity'); labels.innerHTML = SV.drawLabels(scene, cam, pick);
  if (scene.lit?.on) {
    labels.querySelectorAll('.name').forEach(x => x.classList.toggle('on', scene.lit.nodes.has(x.dataset.node)));
    const only = view.line !== null && !pick.node && !pick.type && flowOf().steps[view.line].type; // while one step is shown, its own word
    labels.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', scene.lit.lit.has('r' + x.dataset.r) && (!only || x.dataset.type === only) && (!pick.type || x.dataset.type === pick.type || type(x.dataset.type).entity === type(pick.type).entity)));
  }
}

// ---- panel ----
const grouped = () => SV.typeGroups(model).map(g => `${g.name ? `<h4>${esc(g.name)}</h4>` : ''}<div class="types">${g.types.map(t => ty(t.name)).join('')}</div>`).join(''); // every type, in its group
const ty = (t, x = '') => `<button class="ui-chip ty ${type(t).sort}" data-type="${esc(t)}" style="--c:${hue(t)}">${esc(t)}</button>${x}`;
const icon = n => `<svg viewBox="-70 -104 140 158" aria-hidden="true">${n.status ? `<g class="${n.status}">` : '<g>'}${SV.formOf(model, n.name)}</g></svg>`;
const a = k => (/^[aeiou]/.test(k) ? 'an ' : 'a ') + k;
const phrase = k => k === 'shelf' ? 'what this library holds' : k === 'exhibit' ? 'a type' : model.shapes.has(k) ? model.shapes.get(k).about || a(k) : SV.kindOf(k) === 'block' && k !== 'block' ? a(k) : SV.forms[SV.kindOf(k)][0];
const cap = s => s[0].toUpperCase() + s.slice(1);
const bare = s => s.replace(/[\[\]?]/g, '');
const when = f => f.when && f.when.after ? `${f.when.after} s after ${L(f.when.node)} gets ${f.when.type}` : f.every ? `every ${f.every} s` : `when ${L(f.when.node)} gets ${f.when.type}${f.when.nth > 1 ? `, 1 in ${f.when.nth}` : ''}`;
function crossing(name) { // every message over this thing's edge, with whoever is on the other side
  const inside = new Set(SV.leaves(model, name)), ins = [], outs = [];
  const far = x => { const mine = SV.up(model, name), p = SV.up(model, x); const i = p.findIndex(q => mine.includes(q)); return p[(i < 0 ? p.length : i) - 1] || x; };
  const add = (arr, t, who, s) => { const o = arr.find(q => q.t === t && q.s === s); if (o) { if (!o.who.includes(who)) o.who.push(who); } else arr.push({ t, who: [who], s }); };
  for (const l of model.links) {
    if (inside.has(l.to) && !inside.has(l.from)) add(ins, l.type, far(l.from), l.status);
    if (inside.has(l.from) && !inside.has(l.to)) add(outs, l.type, far(l.to), l.status);
  }
  return [ins, outs];
}
const ports = (arr, word) => arr.map(o => `<div class="port">${ty(o.t)}<span>${o.lone ? (word === 'to' ? 'handed back' : o.who[0]) + '</span></div>' : (o.s === 'removed' ? 'no longer ' : o.s === 'added' ? 'new, ' : '') + `${word} ${o.who.map(w => `<button data-show="${esc(w)}"><u>${esc(L(w))}</u></button>`).join(', ')}</span></div>`}`).join('');
const looks = at => { const x = model.notices.filter(q => q.design ? false : !at || q.at === at || q.at && SV.up(model, q.at).includes(at)); return x.length ? '<h3 class="ui-label">Worth a look</h3>' + x.map(q => note(q)).join('') : ''; };
const note = q => !q.at ? `<div class="ui-item ui-notice ui-is-wait row warn"><b>${esc(q.msg)}</b></div>` : `<button class="ui-item ui-notice ui-is-wait row warn" data-show="${esc(q.tie ? q.tie.from : q.at)}"><b>${esc(q.msg)}</b><small>in ${esc(L(q.at))}</small></button>`; // one about the whole document leads nowhere
const joined = (h, arr) => arr.length ? `<h3 class="ui-label">${h}</h3>` + arr.map(([n, s]) => `<button class="ui-item row" data-show="${esc(n)}"><b>${esc(L(n))}</b>${s ? `<span class="mk ${s}" title="${s}"></span>` : ''}<small>${esc(phrase(node(n).kind))}${node(n).parent ? ', in ' + esc(L(node(n).parent)) : ''}</small></button>`).join('') : '';
const runs = n => { // code shows what depends on what, so this is the way to see what runs through it
  const mine = new Set(SV.leaves(model, n.name)); if (![...mine].some(x => SV.isCode(node(x)))) return '';
  const fs = model.flows.filter(f => f.steps.some(s => s.links.some(l => mine.has(l.from) || mine.has(l.to))));
  return fs.length ? '<h3 class="ui-label">See what runs through it</h3>' + fs.map(f => `<button class="ui-item row" data-flow="${esc(f.name)}"><b>${esc(f.label || f.name)}</b><small>${esc(when(f))}</small></button>`).join('') : '';
};
const TALE = { failed: 'failed', recovered: 'worked on another try', dead: 'given up on, sent to dead letters', lost: 'lost', twice: 'came twice', seen: 'came twice and did no harm', waited: 'waited in line', old: 'reads got old data', stale: 'times it took in old data', skipped: 'left out, because too much was waiting for the drawing to keep' };
const WAYS = { from: ['What it reaches', 'reaches'], to: ['What reaches it', 'reaches'] }, steps = n => `${n} step${n === 1 ? '' : 's'}`;
const ways = n => { // how far one gets from here along the lines, either way
  const all = ['from', 'to'].map(w => [w, SV.reach(model, n.name, w, hidden)]).filter(([, r]) => r.at.size); if (!all.length) return '';
  return '<h3 class="ui-label">Follow the lines</h3>' + all.map(([w, r]) => `<button class="ui-item row" data-follow="${w}" data-of="${esc(n.name)}"><b>${WAYS[w][0]}</b><small>${r.at.size} part${r.at.size === 1 ? '' : 's'}, ${r.far === 1 ? 'all one step away' : `up to ${steps(r.far)} away`}</small></button>`).join('');
};
const trailName = () => trail.way === 'from' ? `What ${L(trail.name)} reaches` : `What reaches ${L(trail.name)}`;
function trailPanel() { // every part on the way, nearest first, and how one got there
  const other = trail.way === 'from' ? 'to' : 'from', back = SV.reach(model, trail.name, other, hidden), how = x => { const { line, from } = trail.by.get(x), who = L(from); return line.type ? `${line.type} ${trail.way === 'from' ? 'from' : 'to'} ${who}` : line.kind === 'uses' ? trail.way === 'from' ? `depends on ${who}` : `${who} depends on it` : trail.way === 'from' ? `kept by ${who}` : `keeps ${who}`; };
  const rows = i => [...trail.at].filter(([, k]) => k === i).map(([x]) => `<button class="ui-item row" data-show="${esc(x)}"><b>${esc(L(x))}</b><small>${esc(how(x))}${node(x).parent ? `. In ${esc(SV.up(model, x).slice(1).map(L).join(', in '))}` : ''}</small></button>`).join('');
  return `<h2>${esc(trailName())}</h2><p>${trail.at.size ? `${trail.at.size} part${trail.at.size === 1 ? '' : 's'}, along every line there is, whichever flow it belongs to. They stay lit while you step in and out.${hidden.size ? ' Hidden lines aren\'t followed.' : ''}` : 'Nothing: no line leads ' + (trail.way === 'from' ? 'on from it.' : 'to it.')}</p>`
    + Array.from({ length: trail.far }, (_, i) => `<h3 class="ui-label">${i ? steps(i + 1) + ' away' : 'Next to it'}</h3>${rows(i + 1)}`).join('')
    + `<h3 class="ui-label">And then</h3>${back.at.size ? `<button class="ui-item row" data-follow="${other}" data-of="${esc(trail.name)}"><b>${esc(other === 'from' ? `What ${L(trail.name)} reaches` : `What reaches ${L(trail.name)}`)}</b><small>The other way</small></button>` : ''}<button class="ui-item row" data-stop><b>Stop following</b></button>`;
}
function linePanel([a, b]) { // everything that runs between two parts here, also what runs between things deeper inside them
  const r = scene.roads.find(r => [a, b].includes(r.a) && [a, b].includes(r.b)), lanes = r ? r.lanes.filter(l => !l.hid).flatMap(l => l.links.map(x => [x, l.fwd ? r.a : r.b, l.fwd ? r.b : r.a])) : [];
  const flows = x => [...new Set(x.flows || [])].map(f => { const q = model.flows.find(y => y.name === f); return q && q.label || f; }).join(', ');
  const row = ([x, from, to]) => { const deep = x.from !== from || x.to !== to ? `${L(x.from)} → ${L(x.to)}. ` : ''; return x.type ? `<button class="ui-item row" data-link="${model.links.indexOf(x)}"><b>${esc(x.type)}</b>${x.status ? `<span class="mk ${x.status}" title="${x.status}"></span>` : ''}<small>${esc(deep)}${x.kind === 'read' ? 'Read' : x.kind === 'stream' ? 'Streamed' : 'Sent'}${x.ops ? ` by ${esc(x.ops.join(', '))}` : ''}${flows(x) ? ` in ${esc(flows(x))}` : x.dead ? ' when it is given up on' : ', in no flow'}</small></button>` : `<div class="ui-item row"><b>${esc(x.kind === 'uses' ? 'Depends on it' : 'Keeps its interface')}</b>${x.status ? `<span class="mk ${x.status}" title="${x.status}"></span>` : ''}<small>${esc(deep)}</small></div>`; };
  const way = (from, to) => { const all = lanes.filter(x => x[1] === from); return all.length ? `<h3 class="ui-label">${esc(L(from))} to ${esc(L(to))}</h3>` + all.map(row).join('') : ''; };
  return `<h2>${esc(L(a))} and ${esc(L(b))}</h2><p>What runs between them. Each leads to the two that really talk to each other.</p>${way(a, b)}${way(b, a)}<h3 class="ui-label">The two of them</h3>${[a, b].map(n => `<button class="ui-item row" data-show="${esc(n)}"><b>${esc(L(n))}</b><small>${esc(phrase(node(n).kind))}</small></button>`).join('')}`;
}
const FILES = 12, placeText = q => q.file.replace(/^https?:\/\//, '') + (q.line && !q.url?.startsWith(q.file) ? ':' + q.line : '');
const places = n => { // where its code is, and that of everything in it
  const q = SV.placeOf(model, n.name), deep = [...model.nodes.values()].filter(x => x !== n && x.file && x.status !== 'removed' && SV.up(model, x.name).includes(n.name)), t = q && esc(placeText(q)), at = esc(n.name), files = new Map(); // one row for each file, with what is in it
  for (const x of deep) { const f = placeText({ ...SV.placeOf(model, x.name), line: null }); files.has(f) ? files.get(f).push(x) : files.set(f, [x]); }
  return (q ? `<h3 class="ui-label">Where its code is</h3><div class="ui-item row file"><b>${given.onFile ? `<button data-file="${at}"><u>${t}</u></button>` : q.url ? `<a class="ui-link" href="${esc(q.url)}" target="_blank" rel="noopener noreferrer">${t}</a>` : t}</b><button class="ui-button ui-plain" data-copy="${esc(q.url && !given.onFile ? q.url : placeText(q))}">Copy</button></div>` : '')
    + (files.size ? `<h3 class="ui-label">Files in it</h3>${[...files].slice(0, FILES).map(([f, all]) => { const inner = all.map(x => L(x.name)).filter(x => x !== f.split('/').at(-1)); return `<button class="ui-item row" data-show="${esc(all[0].name)}"><b>${esc(f)}</b>${inner.length ? `<small>${esc(inner.slice(0, 4).join(', '))}${inner.length > 4 ? ` and ${inner.length - 4} more` : ''}</small>` : ''}</button>`; }).join('')}${files.size > FILES ? `<p>And ${files.size - FILES} more, further in.</p>` : ''}` : '');
};
function copy(b) { const said = ok => { b.textContent = ok ? 'Copied' : 'Press copy'; }, by = () => { const s = doc.getSelection && doc.getSelection(); if (s && s.selectAllChildren) s.selectAllChildren(b.parentElement.querySelector('b')); said(false); }; const c = win.navigator.clipboard; if (c && c.writeText) c.writeText(b.dataset.copy).then(() => said(true), by); else by(); }
const nature = n => { const w = SV.natureWords(model, n).filter(([k]) => k !== 'Works like'), q = n.nat || {}; return (w.length ? `<h3 class="ui-label">How it behaves</h3><dl class="ui-facts">${w.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${a === 'One for each' && type(b) ? ty(b) : esc(b)}</dd>`).join('')}</dl><p id="tale"></p>` : '') + (q.limits && q.limits.length ? `<h3 class="ui-label">Limits</h3><ul class="plain">${q.limits.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''); };
const held = (n, r) => { const q = n.promise && n.promise.get(r.name); return q ? `<small class="how">${q.how}${q.why ? `: ${esc(q.why)}` : ''}</small>` : ''; }, swap = k => { const no = SV.lacks(k); return `<button data-show="${esc(k.name)}"><u>${esc(L(k.name))}</u></button>${no.length ? `, which has no ${esc(no.join(', '))}` : ''}`; };
const ops = n => { const c = n.is && model.contracts.get(n.is); if (!c || c.inCode) return ''; const used = new Set(model.links.filter(l => l.status !== 'removed' && (l.to === n.name || l.from === n.name)).flatMap(l => l.ops || [])); return `<h3 class="ui-label">Contract: ${esc(n.is)}</h3><ul class="ops">${c.rules.map(r => `<li class="${used.has(r.name) ? 'used' : ''}${n.promise && n.promise.has(r.name) ? ` ${n.promise.get(r.name).how.replace('in ', '')}` : ''}"><b>${esc(r.name)}</b><small>${esc(r.sig || r.types.join(', '))}</small>${held(n, r)}</li>`).join('')}</ul>${used.size ? '<p>The dark ones are used here.</p>' : ''}`; };
const likeRow = (k, s) => `<button class="ui-item row" data-${node(k).children.length && view.at !== k ? 'enter' : 'show'}="${esc(k)}"><b>${esc(L(k))}</b><small>${esc(s)}</small></button>`;
const like = n => { // what this part works like, and what works like it
  const o = n.like && node(n.like), inner = o ? o.children.filter(k => node(k).status !== 'removed').map(L) : [], all = [...model.nodes.values()].filter(x => x.like === n.name && x.status !== 'removed');
  return (o ? `<h3 class="ui-label">Works like</h3>${likeRow(o.name, `What comes in and goes out takes the way through it${inner.length ? `: ${inner.join(', ')}` : ''}`)}` : '') + (all.length ? `<h3 class="ui-label">What works like it</h3>${all.map(x => likeRow(x.name, phrase(x.kind))).join('')}` : '');
};
const through = l => { const k = SV.wayThrough(model, l); return k ? `, the way through ${esc(L(k))}` : ''; };
const samplePanel = n => { const i = model.icons.get(n.holds); return `<div class="top">${icon(n)}<h2>${esc(i.name)}</h2></div>${i.from ? `<p>From ${esc(i.from)}.</p>` : ''}<p>${i.published ? 'Kept exactly as its owner drew it, on a card.' : 'Cut out in clay, in this page\'s own style.'}</p><h3 class="ui-label">Put it on a shape</h3><pre class="ui-code">shape mine\n  cylinder 30 8\n  icon ${esc(i.name)} ${i.published ? 48 : '66 14'}</pre>`; };
function nodePanel(n) {
  if (n.kind === 'sample') return samplePanel(n);
  const [ins, outs] = crossing(n.name), code = SV.isCode(n), inside = new Set([n.name, ...SV.leaves(model, n.name)]);
  const ends = (kind, a, b) => { const seen = new Map(); for (const t of model.ties) if (t.kind === kind && inside.has(t[a]) && !inside.has(t[b])) seen.set(t[b], t.status); return [...seen]; };
  for (const [k, arr, who] of [['takes', ins, 'nobody here yet'], ['gives', outs, '']]) for (const t of n[k] || []) { const b = bare(t); if (type(b) && !arr.some(o => o.t === b)) arr.push({ t: b, who: [who], lone: true }); }
  const kids = n.children.map(node), c = n.is && model.contracts.get(n.is);
  const kin = n.is ? [...model.nodes.values()].filter(x => x.is === n.is && x !== n) : [];
  return `<div class="top">${icon(n)}<h2>${esc(L(n.name))}</h2></div><p>${esc(cap(phrase(n.kind)))}${n.parent ? `, in ${esc(L(n.parent))}` : ''}.${n.note ? ' ' + esc(n.note.replace(/[.]$/, '')) + '.' : ''}${later(n)}${going(n)}${n.outside ? ' Outside this system: it stands in for whoever is really there.' : ''}</p>`
    + (n.from && model.deps.has(n.from) ? rowTo(n.from, given.onOpen ? 'described in its own document, open it' : 'described in its own document') : '')
    + `<div class="body"><div class="ports in">${ports(ins, 'from')}</div><div class="core">${n.methods && n.methods.length ? `<ul class="asks">${n.methods.map(q => `<li>${esc(q.name)}<small>${esc(q.sig)}</small></li>`).join('')}</ul>` : n.state.length ? `<ul>${n.state.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : `<ul><li>${kids.length ? kids.length + (kids.length === 1 ? ' thing inside' : ' things inside') : ['step', 'route', 'function'].includes(n.act) ? 'Keeps nothing' : 'No state described'}</li></ul>`}<div id="lately"></div></div><div class="ports outs">${ports(outs, 'to')}</div></div>`
    + (kids.length && view.at !== n.name ? `<button class="ui-button ui-main go" data-enter="${esc(n.name)}">Step inside</button>` : '')
    + (code || SV.leaves(model, n.name).some(x => SV.isCode(node(x))) ? (view.at === n.name || !code ? looks(SV.hostOf(model, n.name)) : '') : '')
    + places(n) + ways(n) + like(n) + nature(n)
    + (!code && !SV.leaves(model, n.name).some(x => SV.isCode(node(x))) ? (x => x)(looks(n.name)) : '')
    + ops(n) + runs(n)
    + (n.exposes ? `<h3 class="ui-label">Exposes</h3><p>${esc(n.exposes.join(', '))}. Everything else in it is its own business.</p>` : '')
    + doing(n)
    + joined('Uses', ends('uses', 'from', 'to')) + joined('Used by', ends('uses', 'to', 'from')) + joined('Kept by', ends('keeps', 'to', 'from'))
    + (n.is && (!c || c.inCode) ? `<h3 class="ui-label">${model.contracts.get(n.is)?.inCode ? 'Keeps the interface' : 'Contract'}: ${esc(n.is)}</h3>` + (c ? c.rules.map(r => `<div class="port">${esc(r.name)} <span class="types">${r.types.map(t => type(bare(t)) ? ty(bare(t)) : esc(t)).join('')}${held(n, r)}</span></div>`).join('') : '') + (kin.length && !n.given ? `<p>Could be swapped for ${kin.map(swap).join(', ')}.</p>` : '') : '')
    + (n.is && c && !c.inCode && kin.length && !n.given ? `<p>Could be swapped for ${kin.map(swap).join(', ')}.</p>` : '')
    + (kids.length ? `<h3 class="ui-label">Inside</h3>${kids.map(k => `<button class="ui-item row" data-${k.children.length ? 'enter' : 'show'}="${esc(k.name)}"><b>${esc(L(k.name))}</b><small>${esc(phrase(k.kind))}</small></button>`).join('')}` : '');
}
const count = (n, what) => `${n} thing${n === 1 ? '' : 's'} ${what}`, lostOf = x => x.lost.length ? count(x.lost.length, 'lost') : x.other.length ? count(x.other.length, 'other than asked') : '';
const askedRow = (x, s) => `<button class="ui-item row" data-does="${esc(x.name)}"><b>${esc(SV.label(model.design.model, x.name))}</b>${x.lost.length || x.how === 'missing' ? '<span class="mk removed" title="lost"></span>' : ''}<small>${esc(s)}</small></button>`;
const doing = n => { const all = model.design ? [...model.design.parts.values()].filter(x => x.how !== 'outside' && x.by.includes(n.name)) : []; return all.length ? `<h3 class="ui-label">Does, in ${esc(model.design.name)}</h3>` + all.map(x => askedRow(x, lostOf(x) || 'all it asked for')).join('') : ''; };
const SAY = { missing: 'nothing here does it', later: 'not built yet', notyet: 'not built yet, in the design either' };
const designRow = x => askedRow(x, [SAY[x.how] && !x.by.length ? SAY[x.how] : x.by.length ? `by ${x.by.map(L).join(', ')}${x.how === 'later' ? ', not built yet' : ''}` : `nothing by name, ${x.around ? `somewhere in what does ${SV.label(model.design.model, x.around)}` : 'by its parts'}`, lostOf(x)].filter(Boolean).join('. '));
const planned = () => { // the points of the plan, each with what it brings and what goes
  const all = SV.points(model), say = i => { const { comes, goes } = SV.moves(model, i); return [comes.length && `New: ${comes.join(', ')}`, goes.length && `Gone: ${goes.join(', ')}`].filter(Boolean).join('. ') || (i ? 'Nothing comes or goes' : 'As it is now'); };
  return all.length ? '<h3 class="ui-label">The plan</h3>' + all.map((t, i) => `<button class="ui-item row" data-point="${i}" aria-current="${i === step}"><b>${esc(pointName(t, i))}</b><small>${esc(say(i))}</small></button>`).join('') : '';
};
const pointName = (t, i) => i && i <= model.steps.length ? `${i}. ${t}` : t;
const designs = () => planned() + (model.design ? `<h3 class="ui-label">How it does ${esc(model.design.name)}</h3>` + SV.designList(model).map(designRow).join('') : '');
function designPanel(x) { // one part of the design: what it asked for, what does it here, what was lost
  const d = model.design.model, n = d.nodes.get(x.name), D = k => SV.label(d, k), want = [...SV.natureWords(d, n), ...(x.gets.length ? [['Gets', x.gets.join(', ')]] : []), ...(x.sends.length ? [['Sends', x.sends.join(', ')]] : []), ...(n.state.length ? [['Holds', n.state.join(', ')]] : [])], plainly = k => d.shapes.has(k) ? d.shapes.get(k).about || a(k) : SV.kindOf(k) === 'block' && k !== 'block' ? a(k) : SV.forms[SV.kindOf(k)][0];
  const things = (h, list, none) => `<h3 class="ui-label">${h}</h3>` + (list.length ? `<ul class="plain">${list.map(s => `<li>${esc(cap(s))}</li>`).join('')}</ul>` : none ? `<p>${none}</p>` : '');
  return `<h2>${esc(D(x.name))}</h2><p>${esc(cap(plainly(n.kind)))}${n.parent ? `, in ${esc(D(n.parent))}` : ''}, as ${esc(model.design.name)} asks for it.${n.note ? ' ' + esc(n.note.replace(/[.]$/, '')) + '.' : ''}</p>`
    + `<h3 class="ui-label">What it asked for</h3>${want.length ? `<dl class="ui-facts">${want.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '<p>Nothing in particular.</p>'}`
    + `<h3 class="ui-label">What does it here</h3>${x.by.length ? x.by.map(k => `<button class="ui-item row" data-show="${esc(k)}"><b>${esc(L(k))}</b><small>${esc(phrase(node(k).kind))}${node(k).parent ? ', in ' + esc(L(node(k).parent)) : ''}${SV.planned(model, k) ? ', not built yet' : ''}</small></button>`).join('') + (x.alike ? '<p>Taken to be the same, because it has the same name.</p>' : '') : `<p>${x.around ? `Nothing by name. ${esc(x.around === x.name ? '' : D(x.around))}, which holds it, is done by ${esc(model.design.parts.get(x.around).by.map(L).join(', '))}.` : x.how === 'inside' || x.how === 'partly' ? 'Nothing by itself. Its parts are done one by one.' : 'Nothing yet.'}</p>`}`
    + (x.by.length ? things('What was lost', x.lost, 'Nothing that the two documents say.') + (x.other.length ? things('What is different', x.other) : '') : '')
    + (n.children.length ? `<h3 class="ui-label">Inside it, in the design</h3>` + n.children.map(k => designRow(model.design.parts.get(k))).join('') : '');
}
const going = n => { const p = SV.up(model, n.name).find(x => node(x).until); return p ? ` <b>Goes away${p === n.name ? '' : `, like ${esc(L(p))} around it`}: ${esc(node(p).until)}.</b>` : ''; };
const until = x => x.planned === true ? '' : `: ${esc(x.planned)}`, later = n => { const p = SV.planned(model, n.name), x = p && node(p); return !p ? '' : ` <b>Not built yet${p === n.name ? '' : `, like ${esc(L(p))} around it`}${until(x)}.</b>`; };
function typePanel(t) {
  const carry = [...model.types.values()].filter(o => o !== t && t.entity && o.entity === t.entity), own = model.links.filter(l => l.type === t.name || t.sort === 'entity' && type(l.type).entity === t.name);
  const say = t.sort === 'entity' ? 'An entity: the thing itself, wherever it shows up.' : `${t.sort === 'event' ? 'An event: something that happened' : 'A message: something asked of someone'}${t.entity && t.entity !== t.name ? `, carrying a ${esc(t.entity)}` : ''}.`;
  const f = o => { const b = bare(o.type), k = type(b); return `<div class="${(t.added || []).includes(o.name) ? 'plus' : ''}">${esc(o.name)}: ${k ? `<button data-type="${esc(b)}" style="--c:${hue(b)}">${esc(o.type)}</button>` : esc(o.type)}${o.planned ? ` <small>not built yet${until(o)}</small>` : ''}</div>`; };
  return `<svg class="big" viewBox="-30 -44 60 48" aria-hidden="true">${SV.glyph(model, t.name, 1)}</svg><h2>${esc(t.name)}</h2>${t.about ? `<p>${esc(t.about)}</p>` : ''}<p>${say}${t.group ? ` In the group ${esc(t.group)}.` : ''}${t.planned ? ` <b>Not built yet${until(t)}.</b>` : ''}</p>${t.origin ? rowTo(t.origin, given.onOpen ? 'open where it is described' : 'where it is described', 'From ' + t.origin) : ''}
    <div class="ui-code shape">${t.fields.map(f).join('')}${(t.removed || []).map(o => `<div class="minus">${esc(o.name)}: ${esc(o.type)}</div>`).join('') || (t.fields.length ? '' : 'No fields described')}</div>`
    + (carry.length ? `<h3 class="ui-label">${t.sort === 'entity' ? 'Carried by' : 'Same ' + esc(t.entity) + ', other forms'}</h3><div class="types">${carry.map(o => ty(o.name)).join('')}</div>` : '')
    + (model.kind === 'library' ? usedBy() : `<h3 class="ui-label">Where it travels</h3>`) + (model.kind === 'library' ? '' : own.map(l => `<button class="ui-item row" data-link="${model.links.indexOf(l)}"><b>${esc(L(l.from))} → ${esc(L(l.to))}</b>${l.status ? `<span class="mk ${l.status}" title="${l.status}"></span>` : ''}<small>${t.name === l.type ? '' : 'as ' + esc(l.type) + ', '}${l.kind === 'read' ? 'read' : l.kind === 'stream' ? 'streamed' : 'sent'} in ${esc([...new Set(l.flows.map(f => { const q = model.flows.find(x => x.name === f); return q && q.label || f; }))].join(', '))}${through(l)}</small></button>`).join('') || '<p>Nothing carries it yet.</p>');
}
function dataPanel() { // what the drawing says, in words
  const all = SV.entities(model, compare), rel = scene.lines.filter(l => l.status !== 'removed'), only = (a, k) => [...new Set(a.map(x => x[k]))];
  const says = t => {
    const mine = rel.filter(l => l.from === t.name), who = only(rel.filter(l => l.to === t.name && l.from !== t.name), 'from');
    const field = row => { const ls = mine.filter(l => l.row === row), to = only(ls, 'to').join(' or '); return `${ls[0].field}: ${ls[0].far === 'many' ? 'any number of ' + to : to + (ls[0].far === 'maybe' && ls.length === 1 ? ' or none' : '')}${t.fields[row]?.planned ? ' (not built yet)' : ''}`; };
    return [t.planned && 'Not built yet', only(mine, 'row').map(field).join(', '), who.length && `Named by ${who.join(', ')}`].filter(Boolean).join('. ');
  };
  return `<h2>Data model</h2><p>Each entity with its fields. A line goes from a field to the entity it names.</p><h3 class="ui-label">Entities</h3>` + SV.typeGroups(model, all, 'Other entities').map(g => (g.name ? `<h4>${esc(g.name)}</h4>` : '') + g.types.map(t => `<button class="ui-item row" data-type="${esc(t.name)}"><b>${esc(t.name)}</b>${t.status ? `<span class="mk ${t.status}" title="${t.status}"></span>` : ''}<small>${esc(says(t) || 'On its own')}</small></button>`).join('')).join('');
}
function flowPanel(f) {
  const place = n => { const u = SV.up(model, n).slice(1); return u.length ? u.reverse().map(L).join(', ') : ''; };
  return `<h2>${esc(f.label || f.name)}</h2><p>Runs ${esc(when(f))}.${f.planned ? ` <b>Not built yet${until(f)}.</b>` : ''}${f.until ? ` <b>Goes away: ${esc(f.until)}.</b>` : ''}</p>`
    + (view.line === null ? f.steps.length ? `<button class="ui-button ui-main go" data-walk="0">Walk through it, ${f.steps.length === 1 ? 'one step' : `${f.steps.length} steps`}</button>` : '' : stepBox(f, view.line))
    + `<h3 class="ui-label">Step by step</h3>` + f.steps.map((s, i) => `<div class="ui-item row" data-step="${i}" aria-current="${i === view.line}"><b><button data-walk="${i}"><u>${stepName(s)}</u></button></b><span>${ty(s.type)}</span><small>${s.by ? esc('by ' + s.by + '. ') : ''}${esc(place(s.land))}${s.links.length ? through(s.links[0]).replace(/^, t/, place(s.land) ? ', t' : 'T') : ''}</small></div>`).join('') + (view.line === null ? then(f, f.steps) : '');
}
const stepName = s => s.kind === 'read' ? `${esc(L(s.init[0]))} reads ${esc(L(s.links[0].from))}` : `${esc(s.init.map(L).join(' or '))} → ${esc(L(s.land))}`;
const then = (f, steps) => { const on = model.flows.filter(g => g !== f && g.when && steps.some(s => s.links.some(l => l.to === g.when.node && s.type === g.when.type))); return on.length ? '<h3 class="ui-label">That sets off</h3>' + on.map(g => `<button class="ui-item row" data-flow="${esc(g.name)}"><b>${esc(g.label || g.name)}</b><small>${esc(when(g))}${g.planned ? ', not built yet' : ''}</small></button>`).join('') : ''; };
function stepBox(f, i) { // the step that is shown, in words
  const s = f.steps[i], n = node(s.land), c = s.by && SV.up(model, s.kind === 'read' ? s.links[0].from : s.land).map(node).find(x => x.is && model.contracts.has(x.is)), op = c && model.contracts.get(c.is).rules.find(r => r.name === s.by), after = s.pred === null ? i ? 'Starts when the flow does' : '' : s.pred === i - 1 ? '' : `After step ${s.pred + 1}`, next = f.steps.map((x, j) => [x, j]).filter(([x]) => x.pred === i).map(([, j]) => j + 1);
  return `<div class="core"><b>${i + 1} of ${f.steps.length}. ${stepName(s)}</b><p>${s.kind === 'read' ? 'Reads' : s.kind === 'stream' ? 'Streams' : 'Sends'} ${ty(s.type)}${s.fresh ? ', a new one' : ''}${s.by ? ` by ${esc(s.by)}${op && op.sig ? `: ${esc(op.sig)}` : ''}` : ''}.${after ? ` ${after}.` : ''}${next.length > 1 ? ` Then steps ${next.slice(0, -1).join(', ')} and ${next.at(-1)} at once.` : next.length === 1 && next[0] !== i + 2 ? ` Then step ${next[0]}.` : ''}</p>${n.note ? `<p>${esc(L(n.name))}: ${esc(n.note)}</p>` : ''}</div>` + then(f, [s]);
}
function changePanel() {
  const n = s => model.changes.filter(c => c.s === s).length, w = [[n('added'), 'new'], [n('removed'), 'gone'], [n('changed'), 'altered']].filter(x => x[0]).map(x => x.join(' ')).join(', ');
  const part = (h, k, also) => { const a = model.changes.map((c, i) => [c, i]).filter(([c]) => c[k] && (!also || also(c))); return a.length ? `<h3 class="ui-label">${h}</h3>` + a.map(([c, i]) => { const fixed = ['doc', 'plan', 'group'].includes(k), e = fixed ? 'div' : 'button'; return `<${e} class="ui-item row"${fixed ? '' : ` data-change="${i}"`}><b>${esc(c.text)}</b><span class="mk ${c.s}" title="${c.s}"></span><small>${esc(c.sub)}</small></${e}>`; }).join('') : ''; };
  return `<h2>What changed</h2><p>${w || 'Nothing yet'}. New parts are dark, removed ones are outlines.</p>`
    + (model.fresh.length ? '<h3 class="ui-label">Worth a look, new with this change</h3>' + model.fresh.map(note).join('') : '') + (model.eased.length ? '<h3 class="ui-label">Settled by this change</h3>' + model.eased.map(q => `<div class="ui-item row"><b>${esc(q.msg)}</b><small>no longer</small></div>`).join('') : '') + part('Parts', 'node') + part('Who talks to whom', 'link', c => !c.tie) + part('What depends on what', 'link', c => c.tie) + part('Flows', 'flow') + part('Types', 'type') + part('Shapes, icons and contracts', 'def') + part('Groups of types', 'group') + part('The plan', 'plan') + part('Documents it carries', 'doc')
    + [...model.deps].filter(([n]) => drifted(n)).map(([n, k]) => `<h3 class="ui-label">Where it comes from</h3>${rowTo(n, `this ${k} has changes of its own`)}`).join('');
}
const rowTo = (n, s, b = n) => { const here = model.packed.has(n), e = given.onOpen && !here ? 'button' : 'div'; if (here) s = `a ${model.deps.get(n) || 'document'} that travels with this one`; return `<${e} class="ui-item row"${e === 'button' ? ` data-open="${esc(n)}"` : ''}><b>${esc(b)}</b><small>${esc(s)}</small></${e}>`; }; // another document. Only a host that listens can open it
function usedBy() { const u = [...book('text')].filter(([n]) => n !== model.name).filter(([, d]) => SV.parse(d.text, { docs: book('text') }).deps.has(model.name)); return '<h3 class="ui-label">Used by</h3>' + (u.map(([n, d]) => rowTo(n, 'a ' + d.kind)).join('') || '<p>Nothing yet.</p>'); }
function libraryPanel() {
  const c = [...model.contracts.values()].filter(x => !x.origin);
  return `<h1 class="ui-head">${esc(model.name)}</h1><p>${esc(model.about)}</p>${looks(null)}` + usedBy() + `<h3 class="ui-label">Types</h3>${model.types.size ? grouped() : '<p>None yet.</p>'}`
    + (c.length ? '<h3 class="ui-label">Contracts</h3>' + c.map(x => `<div class="ui-item row"><b>${esc(x.name)}</b><small>${esc(x.rules.map(r => r.name + ' ' + r.types.join(', ')).join('; '))}</small></div>`).join('') : '') + reach();
}
const reach = () => model.deps.size ? '<h3 class="ui-label">Built on</h3>' + [...model.deps].map(([n, k]) => rowTo(n, k === 'library' ? 'a library it uses' : model.does && model.does.name === n ? 'the design that it carries out' : 'a system that stands inside it')).join('') : '';
const under = (head, rows) => rows ? `<h3 class="ui-label">${head}</h3>${rows}` : ''; // no heading over nothing
function systemPanel() {
  return `<h1 class="ui-head">${esc(model.name)}</h1><p>${esc(model.about)}</p>${looks(null)}${designs()}` + under('Follow a flow', model.flows.filter(f => !f.doc).map(f => `<button class="ui-item row" data-flow="${esc(f.name)}"><b>${esc(f.label || f.name)}</b><small>${esc(when(f))}${f.planned ? ', not built yet' : ''}</small></button>`).join(''))
    + (model.types.size ? `<h3 class="ui-label">What moves through it</h3>${grouped()}` : '')
    + under('Step inside', model.roots.filter(r => node(r).children.length).map(r => `<button class="ui-item row" data-enter="${esc(r)}"><b>${esc(L(r))}</b><small>${esc(phrase(node(r).kind))}</small></button>`).join('')) + reach();
}
function chrome() {
  const p = $('panel'); if (p) p.innerHTML = pick.type ? typePanel(type(pick.type)) : pick.node ? nodePanel(node(pick.node)) : pick.line ? linePanel(pick.line) : trail ? trailPanel() : view.data ? dataPanel() : view.flow ? flowPanel(model.flows.find(f => f.name === view.flow)) : view.does ? designPanel(model.design.parts.get(view.does)) : view.at ? nodePanel(node(view.at)) : compare ? changePanel() : model.kind === 'library' ? libraryPanel() : systemPanel();
  if (p) p.scrollTop = 0;
  const path = view.at ? SV.up(model, view.at).reverse() : [], bits = [[model.name, null], ...path.map(n => [L(n), n])];
  $('crumbs').innerHTML = bits.map(([t, n], i) => `<button class="ui-button ui-plain" data-crumb="${n === null ? '' : esc(n)}" aria-current="${!view.flow && !view.data && !view.does && i === bits.length - 1}">${esc(t)}</button>`).join('<i>/</i>') + (view.flow ? `<i>/</i><button class="ui-button ui-plain" aria-current="true">${esc(model.flows.find(f => f.name === view.flow).label || view.flow)}</button>` : view.data ? '<i>/</i><button class="ui-button ui-plain" aria-current="true">Data model</button>' : view.does ? `<i>/</i><button class="ui-button ui-plain" aria-current="true">${esc(SV.label(model.design.model, view.does))}, in ${esc(model.design.name)}</button>`  : '') + (trail ? `<span class="ui-chip">${esc(trailName())}<button class="ui-button ui-plain ui-only" data-stop aria-label="Stop following" title="Stop following">×</button></span>` : '');
  if (given.controls) { if ($('changes')) { $('changes').hidden = !differs() && !compare; $('changes').setAttribute('aria-pressed', compare); } tools(); $('play').textContent = playing ? 'Pause' : 'Play'; $('play').hidden = view.data; }
  $('view').classList.toggle('flat', view.data); $('data').hidden = !SV.entities(plain).some(t => t.fields.length); $('data').setAttribute('aria-pressed', view.data);
  const kinds = new Set(view.data ? scene.lines.flatMap(l => [l.near, l.far]) : scene.roads.flatMap(r => r.lanes.map(l => l.kind))); for (const k of ['planned', 'past']) if (layer.querySelector('.' + k)) kinds.add(k); main.querySelectorAll('#key [data-k]').forEach(x => { x.hidden = !kinds.has(x.dataset.k); });
  const w = $('walk'), f = view.line !== null && flowOf(); w.hidden = !f; if (f) { w.querySelector('span').textContent = `${view.line + 1} of ${f.steps.length}`; w.querySelector('[data-walk=back]').disabled = !view.line; w.querySelector('[data-walk=on]').disabled = view.line === f.steps.length - 1; }
  offer(); live(); if (given.onChange) given.onChange(state());
}
let listed = '';
function tools() { // where the text gives steps, a list of them stands in for the one button
  const all = SV.points(model), s = state(), list = all.map((t, i) => `<option value="${i}">${esc(pointName(t, i))}</option>`).join('');
  if (list !== listed) { listed = list; $('step').innerHTML = `<option value="">The whole plan</option>${list}`; }
  $('step').hidden = !all.length || view.data && ![...model.types.values()].some(t => t.planned || t.fields.some(f => f.planned)); $('step').value = step === null ? '' : String(step);
  $('built').hidden = !!all.length || !SV.anyPlanned(model) || view.data; $('built').setAttribute('aria-pressed', step === 0);
  $('rest').hidden = !s.rest; $('rest').setAttribute('aria-pressed', rest);
  $('view').classList.toggle('three', !$('built').hidden && $('rest').hidden); $('view').classList.toggle('more', !$('step').hidden || !$('rest').hidden);
}
function live() {
  const n = pick.node || (!pick.type && !view.flow && view.at), box = $('lately');
  if (box && n) { let l = null, c = 0; for (const x of SV.leaves(model, n)) { c += sim.got[x] || 0; if (sim.last[x]) l = sim.last[x]; } box.textContent = l ? `Took in ${c} so far, last ${l.type}${l.key !== l.type ? `, ${l.key} ${l.id}` : ` ${l.id}`}` : ''; }
  const tl = $('tale'); if (tl && n) { const t = sim.tale[n] || {}, w = Object.keys(TALE).filter(k => t[k]).map(k => `${t[k]} ${TALE[k]}`); tl.textContent = w.length ? 'So far: ' + w.join(', ') + '.' : ''; }
  if (view.flow && !pick.type && !pick.node && $('panel')) { const on = new Set(sim.tokens.filter(k => k.flow === view.flow).map(k => k.step)); $('panel').querySelectorAll('[data-step]').forEach(r => r.classList.toggle('live', on.has(+r.dataset.step))); }
}

// ---- what the host sees ----
const problems = () => plain.errors.map(e => ({ line: e.line, message: e.msg })), notices = () => plain.notices.map(n => ({ message: n.msg, at: n.at || null }));
const state = () => ({ at: view.at, flow: view.flow, data: view.data, does: view.does, node: pick.node || null, type: pick.type || null, from: trail && trail.way === 'from' ? trail.name : null, to: trail && trail.way === 'to' ? trail.name : null, line: view.line === null ? null : view.line + 1, hide: [...hidden], comparing: compare, playing, planned: SV.anyPlanned(model), onlyBuilt: step === 0, steps: SV.points(model), step, rest: !view.data && !view.does && SV.anyAway(model, step), hideRest: rest, differs: differs(), problems: problems(), notices: notices() });
function goTo({ at = null, flow = null, node: n = null, type: t = null, data: d = false, does = null, from = null, to = null, line = null }) { // names that aren't there lead to the top
  if (from && node(from) || to && node(to)) { follow(from && node(from) ? from : to, from && node(from) ? 'from' : 'to'); return; } trail = null;
  if (d && SV.entities(model).length) { if (!view.data) { left = view; go({ data: true }, 1); } pick = t && type(t) ? { type: t } : {}; focus(); chrome(); return; }
  if (asked(does)) { if (view.does !== does) go({ does }, 1); pick = {}; focus(); chrome(); return; }
  const within = n && node(n) && at && SV.up(model, n).slice(1).includes(at); if (n && node(n) && !within) { show(n); return; }
  if (!at || !node(at)?.children.length) at = null; if (!flow || !model.flows.some(f => f.name === flow)) flow = null; if (flow) at = null;
  if (at !== view.at || flow !== view.flow || view.data || view.does) go({ at, flow }, flow || SV.up(model, at || '').length > SV.up(model, view.at || '').length ? 1 : -1);
  if (flow && line && !n && !t) { walk(line - 1); return; } view.line = null;
  pick = within ? { node: n } : t && type(t) ? { type: t } : {}; focus(); chrome();
}
function update(next = {}) { // text, before, documents, theme, comparing, playing, place and the listeners. The rest is settled when it is mounted
  if (gone) return; let read = false, look = false, anew = false; const has = k => next[k] !== undefined;
  for (const k of ['text', 'before', 'documents']) if (has(k) && next[k] !== given[k]) { given[k] = k === 'documents' ? [...next[k]] : next[k]; read = true; }
  for (const k of ['onChange', 'onProblems', 'onOpen', 'onFile']) if (has(k) && next[k] !== given[k]) { look = look || k === 'onOpen' || k === 'onFile'; given[k] = next[k]; }
  if (has('theme')) { given.theme = next.theme; dress(); }
  if (has('comparing') && !!next.comparing !== compare) { compare = !!next.comparing; read = true; }
  if (has('onlyBuilt') && !!next.onlyBuilt !== (step === 0)) { wanted = next.onlyBuilt ? 0 : null; read = true; anew = rest; }
  if (has('step') && (read || SV.point(plain, next.step) !== step)) { wanted = next.step; read = true; anew = rest; }
  if (has('hideRest') && !!next.hideRest !== rest) { rest = !!next.hideRest; read = anew = true; }
  if (anew) moved = false; // other parts in the drawing, so it is fitted anew
  if (has('hide') && [...next.hide].sort().join() !== [...hidden].sort().join()) { if (read) hidden = new Set(next.hide); else hide(next.hide); }
  if (has('playing') && !!next.playing !== playing) { playing = !!next.playing; look = true; }
  const place = next.place, named = place && Object.values(place).some(Boolean);
  if (read) { if (place) { view = { at: null, flow: null, data: false }; pick = {}; trail = null; } rebuild(!place); if (named) { goTo(place); settle(); } }
  else if (place) goTo(place); else if (look) chrome();
}
// Lights up parts for a moment, such as what somebody else has just changed. What is out of sight shows on whatever holds it.
let glow = 0;
const dark = () => { win.clearTimeout(glow); layers.querySelectorAll('.lit').forEach(e => { e.parentElement.style.removeProperty('--lit'); e.remove(); }); layers.querySelectorAll('[data-lit]').forEach(e => { delete e.dataset.lit; e.style.removeProperty('--lit'); }); };
function lightCards(names, color) { // in the data model it is the entities that light up
  const on = new Set(names), cards = [...layer.querySelectorAll('.card')].filter(e => on.has(e.dataset.type));
  for (const e of cards) { const r = e.firstChild.cloneNode(); for (const [k, v] of [['class', 'lit edge'], ['x', -6], ['y', -6], ['width', +r.getAttribute('width') + 12], ['height', +r.getAttribute('height') + 12], ['rx', 15]]) r.setAttribute(k, v); e.style.setProperty('--lit', color); e.prepend(r); }
  if (cards.length) glow = win.setTimeout(dark, 2600);
}
function light(names, color = 'var(--h0)') {
  if (gone) return; dark(); if (view.data) { lightCards(names, color); return; } const slabs = new Map([...layer.querySelectorAll('[data-slab]')].map(e => [e.dataset.slab, e])), on = new Set();
  for (const name of names) { const n = SV.up(model, name).find(x => els.has(x) || slabs.has(x)); if (n !== undefined) on.add(n); }
  for (const n of on) {
    const e = els.get(n) || slabs.get(n); e.style.setProperty('--lit', color);
    if (!els.has(n)) { e.dataset.lit = ''; continue; }
    const r = doc.createElementNS(NS, 'ellipse'); for (const [k, v] of [['class', 'lit'], ['rx', 62], ['ry', 36]]) r.setAttribute(k, v); e.prepend(r);
  }
  if (on.size) glow = win.setTimeout(dark, 2600);
}
function destroy() {
  if (gone) return; dark(); gone = true;
  win.cancelAnimationFrame(clock); if (ro) ro.disconnect(); hosts.forEach(h => h.remove()); tokens.clear(); els.clear();
}

// ---- input ----
roots.forEach(r => r.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.open) given.onOpen(d.open);
  else if (d.file) { if (given.onFile) given.onFile({ part: d.file, ...SV.placeOf(model, d.file) }); }
  else if (d.copy) copy(b);
  else if (d.type) { pick = { type: d.type }; focus(); chrome(); }
  else if (d.enter) enter(d.enter);
  else if (d.show) { if (node(d.show).holds && node(d.show).kind !== 'sample') { pick = { type: node(d.show).holds }; focus(); chrome(); } else show(d.show); }
  else if (d.flow) go({ flow: d.flow }, 1);
  else if (d.walk) walk(d.walk === 'stop' ? null : d.walk === 'on' ? view.line + 1 : d.walk === 'back' ? view.line - 1 : +d.walk);
  else if (d.does) go({ does: d.does }, 1);
  else if (d.follow) follow(d.of, d.follow);
  else if (d.stop !== undefined) stop();
  else if (d.point) update({ step: +d.point === step ? null : +d.point });
  else if (d.link) showLink(model.links[+d.link]);
  else if (d.change) { const c = model.changes[+d.change]; if (c.flow) { if (model.flows.some(f => f.name === c.flow)) go({ flow: c.flow }, 1); } else if (c.def) { if (c.at) show(c.at); } else if (c.node) show(c.node); else if (c.type) { pick = { type: c.type }; focus(); chrome(); } else if (c.tie) show(c.link.from); else { pick = { type: c.link.type }; showLink(c.link); } }
  else if (d.crumb !== undefined) { if (d.crumb === (view.at || '') && !view.does && !view.flow && !view.data) { pick = {}; focus(); chrome(); } else go({ at: d.crumb || null }, -1); }
}));
$('data').onclick = data;
const compareNow = () => update({ comparing: !compare, place: { data: view.data } }), playNow = () => update({ playing: !playing });
if (given.controls) { if ($('changes')) $('changes').onclick = compareNow; $('play').onclick = playNow; $('built').onclick = () => update({ onlyBuilt: step !== 0 }); $('step').onchange = e => update({ step: e.target.value === '' ? null : +e.target.value }); $('rest').onclick = () => update({ hideRest: !rest }); }
if (given.keys) roots.forEach(r => r.addEventListener('keydown', e => { if (press(e)) { e.preventDefault(); if (e.key === 'Escape' || e.key.toLowerCase() === 'k') e.stopPropagation(); } })); // only while the focus is in here
$('lines').onclick = () => { $('choice').hidden = !$('choice').hidden; offer(); };
$('choice').addEventListener('change', e => { const k = e.target.value, now = new Set(hidden); if (e.target.checked) now.delete(k); else now.add(k); hide(now); });
$('choice').addEventListener('click', e => { if (e.target.closest('[data-all]')) { hide([]); $('choice').querySelector('input')?.focus(); } });
$('choice').addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); $('choice').hidden = true; offer(); $('lines').focus(); } });
roots.forEach(r => r.addEventListener('pointerdown', e => { if (!$('choice').hidden && !e.target.closest('#choice,#lines')) { $('choice').hidden = true; offer(); } }));
$('look').onclick = () => { if (found()) shut(true); else look(); };
$('find').addEventListener('input', hunt);
$('find').addEventListener('keydown', e => { // what is typed here is nobody else's
  e.stopPropagation(); const last = hits.length - 1;
  if (e.key === 'Escape') shut(true); else if (e.key === 'ArrowDown') on = Math.min(last, on + 1); else if (e.key === 'ArrowUp') on = Math.max(0, on - 1); else if (e.key === 'Enter' && !e.isComposing) choose(on, e.metaKey || e.ctrlKey); else return;
  e.preventDefault(); if (e.key.startsWith('Arrow')) mark();
});
$('hits').addEventListener('pointerdown', e => e.preventDefault()); // or the box loses the focus first, and closes
$('hits').addEventListener('click', e => { const h = e.target.closest('[data-hit]'); if (h) choose(+h.dataset.hit); });
$('find').addEventListener('focusout', e => { if (e.relatedTarget && !$('find').contains(e.relatedTarget)) shut(); }); // not when it is the window that loses the focus
roots.forEach(r => r.addEventListener('pointerdown', e => { if (found() && !e.target.closest('#find,#look')) shut(); }));

const zoomAt = (f, x, y) => { const k = Math.max(.25, Math.min(3, cam.k * f)); f = k / cam.k; cam = { k, x: x - (x - cam.x) * f, y: y - (y - cam.y) * f }; dirty = moved = true; };
const middle = f => zoomAt(f, stage.clientWidth / 2, stage.clientHeight / 2); $('in').onclick = () => middle(1.3); $('out').onclick = () => middle(1 / 1.3); $('fit').onclick = fit;
// On a page that scrolls, the wheel and a one-finger drag up or down stay the page's until someone clicks into the drawing.
stage.classList.toggle('shares', given.scroll === 'page'); if (given.keys || given.scroll === 'page') stage.tabIndex = 0;
stage.addEventListener('wheel', e => { if (given.scroll === 'page' && !main.activeElement && !e.ctrlKey && !e.metaKey) return; e.preventDefault(); const r = stage.getBoundingClientRect(); if (e.ctrlKey || e.metaKey || !e.deltaX && Math.abs(e.deltaY) >= 40) zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0018)), e.clientX - r.left, e.clientY - r.top); else { cam.x -= e.deltaX; cam.y -= e.deltaY; dirty = moved = true; } }, { passive: false });
const fingers = new Map(); let dragged = 0, target = null;
stage.addEventListener('contextmenu', e => { // picks what would otherwise open, so that one can read about it, and follow its lines, from out here
  const n = e.target.closest('[data-node]'), s = e.target.closest('[data-slab]'), name = n ? n.dataset.node : s && s.dataset.slab; if (move || !node(name) || node(name).holds || name === view.at) return;
  e.preventDefault(); target = null; pick = { node: name }; focus(); chrome();
});
stage.addEventListener('pointerdown', e => { if (move || e.button > 1) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 1) { dragged = 0; target = e.target; } stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => {
  const p = fingers.get(e.pointerId); if (!p) return; const q = [e.clientX, e.clientY], r = stage.getBoundingClientRect();
  if (fingers.size === 2) { const o = [...fingers].find(f => f[0] !== e.pointerId)[1], a = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1, b = Math.hypot(q[0] - o[0], q[1] - o[1]); zoomAt(b / a, (q[0] + o[0]) / 2 - r.left, (q[1] + o[1]) / 2 - r.top); dragged = 99; }
  else { dragged += Math.hypot(q[0] - p[0], q[1] - p[1]); if (dragged > 5) { stage.classList.add('pan'); cam.x += q[0] - p[0]; cam.y += q[1] - p[1]; dirty = moved = true; } }
  fingers.set(e.pointerId, q);
});
const lift = e => { const was = fingers.delete(e.pointerId); stage.classList.remove('pan'); if (was && e.type === 'pointerup' && dragged <= 5 && target) tap(target); if (!fingers.size) target = null; };
stage.addEventListener('pointerup', lift); stage.addEventListener('pointercancel', lift);
function tap(t) {
  const y = t.closest('[data-type]'), n = t.closest('[data-node]'), s = t.closest('[data-slab]'), l = t.closest('[data-lane]');
  if (y) pick = { type: y.dataset.type };
  else if (view.does) { const x = n && n.dataset.node, r = s && s.dataset.slab; if (node(x)) return show(x); if (node(r)) return enter(r); pick = {}; } // the design's own part leads nowhere, it is what this level is about
  else if (n && node(n.dataset.node).holds && node(n.dataset.node).kind !== 'sample') pick = { type: node(n.dataset.node).holds };
  else if (n) { const x = node(n.dataset.node); if (x.children.length) return enter(x.name); if (pick.node === x.name) pick = {}; else if (scene.items.get(x.name)?.ext) return show2(x.name); else pick = { node: x.name }; }
  else if (l) { const [r, i] = l.dataset.lane.split('.'), lane = scene.roads[r].lanes[i]; pick = node(scene.roads[r].a) && node(scene.roads[r].b) && !view.flow ? { line: [scene.roads[r].a, scene.roads[r].b] } : lane.types.length ? { type: lane.types[0] } : { node: lane.fwd ? scene.roads[r].a : scene.roads[r].b }; }
  else if (s && s.dataset.slab !== view.at && !view.flow) return enter(s.dataset.slab);
  else pick = {};
  focus(); chrome();
}
function show2(name) { go({ at: node(name).parent }, -1, null); pick = { node: name }; focus(); chrome(); }
const ro = win.ResizeObserver && new win.ResizeObserver(() => { if (scene && !gone) { settle(); fit(); } }); if (ro) ro.observe(stage);

dress(); given.documents = [...given.documents]; rebuild(); if (options.place && Object.values(options.place).some(Boolean)) { goTo(options.place); settle(); } clock = win.requestAnimationFrame(frame);
return { update, up: () => !gone && up(), fit: () => { if (!gone) fit(); }, find: () => { if (!gone) look(); }, press: e => !gone && press(e), light, destroy, get state() { return state(); }, get model() { return plain; } };
}
