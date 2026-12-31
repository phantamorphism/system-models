// What draws a system model in the browser, inside the frame of artifacts. `artifact` is all it has there, see
// "artifacts/viewer". The drawing is the library's. Around it there is a strip with what can't be read, and the text.
// build.js puts the platform libraries in front of this as PLATFORMS.
import { mount } from 'system-models';
import { block, read, said } from './lines.js';
import { change, replace } from './edits.js';

const css = `
.strip{display:flex;align-items:center;gap:8px;padding:6px 14px;border-bottom:1px solid var(--line);flex:none}.strip span{flex:1}
.strip button{font:inherit;font-size:14px;color:inherit;background:none;border:1px solid var(--line);border-radius:7px;min-height:32px;padding:0 12px;cursor:pointer}.strip button[aria-pressed=true]{background:var(--panel)}
.strip .wrong{color:var(--bad);border-color:currentColor;text-align:start}.strip [hidden],.halves [hidden]{display:none}
.halves{flex:1;display:flex;min-height:0}.drawing{flex:1;min-width:0;position:relative}
.text{flex:0 0 min(40%,560px);display:flex;flex-direction:column;border-inline-end:1px solid var(--line);min-width:0}
.text textarea{flex:1;resize:none;border:0;outline:0;padding:14px;font:14px/1.5 ui-monospace,"SF Mono",Menlo,Consolas,monospace;color:var(--ink);background:var(--bg);white-space:pre;overflow:auto;tab-size:2}
.text p{margin:0;padding:8px 14px;font-size:14px;background:var(--panel);display:flex;gap:10px;align-items:center;justify-content:space-between}
@media(max-width:760px){.halves{flex-direction:column}.text{flex:0 0 45%;border-inline-end:0;border-bottom:1px solid var(--line)}}`;
const el = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };
const textOf = data => data.lines.map(l => l[1]).join('\n') + data.end;

artifact.viewer((element, now) => {
  let text = textOf(now.data), tree = read(text);
  const wrong = el('button', { type: 'button', className: 'wrong', hidden: true }), open = el('button', { type: 'button', textContent: 'Text' });
  const area = el('textarea', { spellcheck: false, ariaLabel: 'The description', wrap: 'off' }), said_ = el('span'), theirs = el('button', { type: 'button', textContent: 'Drop mine' }), note = el('p', { hidden: true }, said_, theirs);
  const half = el('div', { className: 'text', hidden: true }, area, note), drawing = el('div', { className: 'drawing' });
  element.append(el('style', { textContent: css }), el('div', { className: 'strip' }, open, el('span'), wrong), el('div', { className: 'halves' }, half, drawing));
  note.className = 'strip'; open.setAttribute('aria-pressed', 'false');

  // ---- The drawing ----
  let problems = [], state = null, model = null; // it already calls while it is being mounted
  model = mount(drawing, {
    text, documents: PLATFORMS, theme: now.theme, scroll: 'drawing',
    onProblems(list) { problems = list; wrong.hidden = !list.length; wrong.textContent = list.length === 1 ? `Line ${list[0].line}: ${list[0].message}` : `${list.length} lines can't be read, the first is line ${list[0]?.line}`; },
    onChange(s) { state = s; if (model) tell(); },
  });

  /** The line where something is described. */
  const lineOf = ({ node, at, type, flow }) => {
    if (type) return tree.items.find(x => new RegExp(`^(entity|message|event)\\s+${type}(\\s|$)`).test(said(x.text)));
    if (node || !flow && at) { const n = model.model.nodes.get(node || at); return n && tree.items.find(x => x.line === n.line); }
    return flow && tree.items.find(x => { const s = said(x.text); return s.startsWith('flow ') && [' every ', ' when '].some(w => s.slice(5).trimStart().startsWith(flow + w)); });
  };
  const idOf = x => now.data.lines[tree.items.indexOf(x)]?.[0];
  function tell() { const x = lineOf(state); artifact.select(x ? [idOf(x)] : [], x ? block(tree.root, x).slice(0, 2000) : ''); }

  /** The parts that a changed line is about: its own, the two ends of a step, or all that send and get a type. */
  const about = x => {
    const m = model.model, chain = []; for (let up = x; up && up.text !== undefined; up = up.parent) chain.push(up);
    for (const up of chain) { const part = [...m.nodes.values()].find(n => n.line === up.line && n.kind !== 'shelf'); if (part && m.kind !== 'library') return [part.name]; }
    const top = said(chain[chain.length - 1].text), [word, name] = top.split(/\s+/);
    if (word === 'flow') {
      const flow = m.flows.find(f => [' every ', ' when '].some(w => top.slice(5).trimStart().startsWith(f.name + w))); if (!flow) return [];
      const step = chain.length > 1 && said(x.text).match(/^(.+?)\s+(?:~>|->|<-)\s+(.+?)\s*:/), links = m.links.filter(l => l.flows.includes(flow.name));
      if (!step) return links.flatMap(l => [l.from, l.to]);
      return [...step[1].split(/\s+or\s+/), step[2]].map(p => m.nodes.has(p) ? p : [...m.nodes.keys()].find(k => k.endsWith('/' + p.split('/').pop()))).filter(Boolean);
    }
    if (/^(entity|message|event)$/.test(word)) return m.links.filter(l => l.type === name).flatMap(l => [l.from, l.to]);
    if (word === 'shape') return [...m.nodes.values()].filter(n => n.kind === name).map(n => n.name);
    return [];
  };
  const light = ({ ids, color }) => { const set = new Set(ids); model.light(now.data.lines.flatMap(([id], i) => set.has(id) ? about(tree.items[i]) : []), color); };

  // ---- The text beside it. What somebody types goes to the server as one small replacement, once they pause ----
  let base = text, sending = null, late = null, pause = 0; // base: the text that what is in the field was made from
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
    clearTimeout(pause); const mine = !sending && now.editable && change(base, area.value); if (!mine) return;
    sending = area.value;
    const { ok, text: why } = await artifact.run('edit', { edits: [{ old: mine.old, new: mine.new }] }), was = sending, next = late ?? (ok ? was : text); sending = late = null;
    if (ok) { take(next, was); if (area.value !== base) typed(); } else { take(next, base); if (area.value !== base) say(`Not saved: ${why}`, true); }
  };
  const typed = () => { clearTimeout(pause); pause = setTimeout(send, 700); };
  area.oninput = typed; area.onblur = send;
  theirs.onclick = () => { clearTimeout(pause); base = text; put(text); say(''); };
  const show = on => { half.hidden = !on; open.setAttribute('aria-pressed', String(on)); if (!on) send(); };
  open.onclick = () => show(half.hidden);
  wrong.onclick = () => { show(true); const lines = area.value.split('\n'), n = Math.min(problems[0].line, lines.length), from = lines.slice(0, n - 1).reduce((k, l) => k + l.length + 1, 0); area.focus(); area.setSelectionRange(from, from + lines[n - 1].length); area.scrollTop = Math.max(0, (n - 6) * 21); };
  const allow = () => { area.readOnly = !now.editable; if (!now.editable && area.value !== base) say('This can\'t be changed any more. What you typed last is not saved.', true); };
  area.value = text; allow(); tell();

  return {
    update(next) {
      now = next; const to = textOf(now.data);
      if (to !== text) { text = to; tree = read(text); model.update({ text, theme: now.theme }); tell(); if (sending !== null) late = text; else take(text, base); } else model.update({ theme: now.theme });
      allow(); if (now.changed) light(now.changed);
    },
    end() { clearTimeout(pause); model.destroy(); },
  };
});
