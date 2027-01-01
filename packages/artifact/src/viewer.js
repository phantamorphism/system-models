// What draws a system model in the browser, inside the frame of artifacts. `artifact` is all it has there, see
// "artifacts/viewer". The drawing is the library's. Around it there is a strip with what can't be read, and the text.
// build.js puts the platform libraries in front of this as PLATFORMS.
import palette from '@phantamorphism/palette/palette.css';
import { mount, parse } from 'system-models';
import { block, read, said } from './lines.js';
import { change, replace } from './edits.js';

// The page is this viewer's own, so Palette stands on all of it. --room is what artifacts lays over the lower end of the page.
const css = `${palette}
.strip{display:flex;align-items:center;gap:var(--ui-space-2);min-height:calc(var(--ui-size-control) + 10px);padding:0 12px 6px;border-bottom:1px solid var(--ui-line);flex:none}.strip span{flex:1}.strip [hidden],.halves [hidden]{display:none}
.halves{flex:1;display:flex;min-height:0}.drawing{flex:1;min-width:0;position:relative;--foot:var(--room,0px)}
.text{flex:0 0 min(40%,560px);display:flex;flex-direction:column;border-inline-end:1px solid var(--ui-line);min-width:0}
.text textarea{flex:1;resize:none;border:0;outline:0;padding:14px 16px calc(14px + var(--room,0px));font:var(--ui-size-text)/1.6 var(--ui-mono);color:var(--ui-text);background:var(--ui-page);white-space:pre;overflow:auto;tab-size:2;scrollbar-width:thin;scrollbar-color:var(--ui-line) transparent}
.text p{margin:0 8px calc(8px + var(--room,0px));justify-content:space-between}
@media(max-width:760px){.halves{flex-direction:column}.text{flex:0 0 45%;border-inline-end:0;border-bottom:1px solid var(--ui-line)}.text textarea{padding-bottom:14px}.text p{margin-bottom:8px}}`;
const el = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };
const textOf = data => data.lines.map(l => l[1]).join('\n') + data.end;
/** One version of the document: its text, its lines as a tree, and their IDs in the same order. */
const version = data => { const text = textOf(data); return { text, ...read(text), ids: data.lines.map(l => l[0]) }; };

artifact.viewer((element, now) => {
  let here = version(now.data), past = now.before ? version(now.before) : null; // past is only there while two versions are compared: here is then what came of it
  const wrong = el('button', { type: 'button', className: 'ui-button ui-danger wrong', hidden: true }), open = el('button', { type: 'button', className: 'ui-button ui-plain', textContent: 'Text' });
  const area = el('textarea', { spellcheck: false, ariaLabel: 'The description', wrap: 'off' }), said_ = el('span'), theirs = el('button', { type: 'button', className: 'ui-button', textContent: 'Drop mine' }), note = el('p', { hidden: true }, said_, theirs);
  const half = el('div', { className: 'text', hidden: true }, area, note), drawing = el('div', { className: 'drawing' });
  element.append(el('style', { textContent: css }), el('div', { className: 'strip' }, open, el('span'), wrong), el('div', { className: 'halves' }, half, drawing));
  note.className = 'ui-notice ui-is-wait'; element.classList.add('ui'); open.setAttribute('aria-pressed', 'false');

  // ---- The drawing ----
  let problems = [], state = null, model = null; // it already calls while it is being mounted
  model = mount(drawing, {
    text: here.text, before: past && past.text, comparing: !!past, documents: PLATFORMS, theme: now.theme, scroll: 'drawing', controls: 'play', // the page around it has the button that compares
    onProblems(list) { problems = list; wrong.hidden = !list.length; wrong.textContent = list.length === 1 ? `Line ${list[0].line}: ${list[0].message}` : `${list.length} lines can't be read, the first is line ${list[0]?.line}`; },
    onChange(s) { state = s; if (model) tell(); },
  });

  const modelOf = v => v === here ? model.model : v.model ??= parse(v.text, { documents: PLATFORMS });
  /** The name of the document that travels with this one and holds a line. */
  const carrier = x => { const up = x.parent, r = up && up.parent && said(up.text).match(/^with\s+(?:system|library)\s+(.+)$/); return r ? r[1] : null; };
  /** The line of a version where something is described. */
  const lineOf = (v, { node, at, type, flow }) => {
    if (type) { const all = v.items.filter(x => new RegExp(`^(entity|message|event)\\s+${type}(\\s|$)`).test(said(x.text))), from = (modelOf(v).types.get(type) || {}).origin; return all.find(x => carrier(x) === (from || null)) || all[0]; }
    if (node || !flow && at) { const n = modelOf(v).nodes.get(node || at); return n && v.items.find(x => x.line === n.line); }
    return flow && v.items.find(x => { const s = said(x.text); return !carrier(x) && s.startsWith('flow ') && [' every ', ' when '].some(w => s.slice(5).trimStart().startsWith(flow + w)); });
  };
  function tell() { // what is gone is still drawn in a comparison, and is described only in the version before
    for (const v of past ? [here, past] : [here]) { const x = lineOf(v, state); if (x) { artifact.select([v.ids[v.items.indexOf(x)]], block(v.root, x).slice(0, 2000)); return; } }
    artifact.select([], '');
  }

  /** The parts that a changed line is about: its own, the two ends of a step, or all that send and get a type. */
  const about = (v, x) => {
    const m = modelOf(v), chain = []; for (let up = x; up && up.text !== undefined; up = up.parent) chain.push(up);
    for (const up of chain) { const part = [...m.nodes.values()].find(n => n.line === up.line && n.kind !== 'shelf'); if (part && m.kind !== 'library') return [part.name]; }
    const inside = said(chain[chain.length - 1].text).match(/^with\s+(?:system|library)\s+(.+)$/); if (inside) { const stands = [...m.nodes.values()].filter(n => n.from === inside[1]); if (stands.length) return stands.map(n => n.name); chain.pop(); if (!chain.length) return []; }
    const top = said(chain[chain.length - 1].text), [word, name] = top.split(/\s+/);
    if (word === 'flow') {
      const flow = m.flows.find(f => [' every ', ' when '].some(w => top.slice(5).trimStart().startsWith(f.name + w))); if (!flow) return [];
      const step = chain.length > 1 && said(x.text).match(/^(.+?)\s+(?:~>|->|<-)\s+(.+?)\s*:/), links = m.links.filter(l => l.flows.includes(flow.name));
      if (!step) return links.flatMap(l => [l.from, l.to]);
      return [...step[1].split(/\s+or\s+/), step[2]].map(p => m.nodes.has(p) ? p : [...m.nodes.keys()].find(k => k.endsWith('/' + p.split('/').pop()))).filter(Boolean);
    }
    if (/^(entity|message|event)$/.test(word)) return model.state.data ? [name] : m.links.filter(l => l.type === name).flatMap(l => [l.from, l.to]);
    if (top === 'groups:') { const named = chain.length > 1 ? said(x.text).replace(/^[^:]*:/, '').split(',').map(s => s.trim()) : []; return model.state.data ? named : []; }
    if (word === 'shape') return [...m.nodes.values()].filter(n => n.kind === name).map(n => n.name);
    return [];
  };
  const light = ({ ids, color }) => { const set = new Set(ids); model.light((past ? [here, past] : [here]).flatMap(v => v.ids.flatMap((id, i) => set.has(id) ? about(v, v.items[i]) : [])), color); };

  // ---- The text beside it. What somebody types goes to the server as one small replacement, once they pause ----
  // While two versions are compared the field shows what came of it, and what somebody had typed waits in `aside`.
  let base = here.text, sending = null, late = null, pause = 0, aside = null; // base: the text that what is in the field was made from
  const say = (words, mine) => { note.hidden = !words; said_.textContent = words || ''; theirs.hidden = !mine; };
  const put = value => { // others' changes, with the cursor where it was in the words
    if (area.value === value) return; const [a, b] = [area.selectionStart, area.selectionEnd], top = area.scrollTop, had = area.value; let i = 0; while (i < had.length && had[i] === value[i]) i++;
    const move = p => p <= i ? p : Math.max(i, p + value.length - had.length); area.value = value; area.setSelectionRange(move(a), move(b)); area.scrollTop = top;
  };
  /** Takes in what the server has now, under what has been typed since `from`. */
  const take = (next, from) => {
    const mine = change(from, area.value); if (!mine) { base = next; put(next); say(''); return; }
    const mixed = next.split(mine.old).length === 2 ? replace(next, mine.old, mine.new).text : null;
    if (mixed === null) { say('Somebody else changed the same lines. Yours are not saved.', true); return; }
    base = next; put(mixed); say('');
  };
  const send = async () => {
    clearTimeout(pause); const mine = !sending && !past && now.editable && change(base, area.value); if (!mine) return;
    sending = area.value;
    const { ok, text: why } = await artifact.run('edit', { edits: [{ old: mine.old, new: mine.new }] }), was = sending, next = late ?? (ok ? was : here.text); sending = late = null;
    if (past) { if (ok) base = was; return; } // the rest is done when they stop comparing
    if (ok) { take(next, was); if (area.value !== base) typed(); } else { take(next, base); if (area.value !== base) say(`Not saved: ${why}`, true); }
  };
  const typed = () => { clearTimeout(pause); pause = setTimeout(send, 700); };
  area.oninput = typed; area.onblur = send;
  theirs.onclick = () => { clearTimeout(pause); base = here.text; put(here.text); say(''); };
  const show = on => { half.hidden = !on; open.setAttribute('aria-pressed', String(on)); if (!on) send(); };
  open.onclick = () => show(half.hidden);
  wrong.onclick = () => { show(true); const lines = area.value.split('\n'), n = Math.min(problems[0].line, lines.length), from = lines.slice(0, n - 1).reduce((k, l) => k + l.length + 1, 0); area.focus(); area.setSelectionRange(from, from + lines[n - 1].length); area.scrollTop = Math.max(0, (n - 6) * 21); };
  const allow = () => { area.readOnly = !now.editable; if (!now.editable && !past && area.value !== base) say('This can\'t be changed any more. What you typed last is not saved.', true); };
  area.value = here.text; allow(); tell();

  return {
    update(next) {
      const was = { text: here.text, before: past && past.text }; now = next; here = version(now.data); past = now.before ? version(now.before) : null;
      const { text } = here, before = past && past.text, begins = past && was.before === null, ends = !past && was.before !== null;
      // Where they are and how far they have zoomed in stays, but whoever asks what changed gets the list of it, which is at the top.
      model.update({ text, before, theme: now.theme, ...((begins || ends) && { comparing: !!past }), ...(begins && { place: { data: model.state.data } }) });
      if (text !== was.text || before !== was.before) tell();
      if (begins) { aside = area.value; say(''); }
      if (past) put(text);
      else {
        if (ends) { area.value = aside ?? base; aside = null; }
        if (sending !== null) late = text; else if (ends || text !== was.text) { take(text, base); if (ends && area.value !== base) typed(); }
      }
      allow(); if (now.changed) light(now.changed);
    },
    end() { clearTimeout(pause); model.destroy(); },
  };
});
