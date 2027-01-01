// The system as text to type and paste in. What is typed goes to the command describe once they pause, as a whole, and comes
// back as a graph. So the text in the field and the one that the graph gives say the same in other words, and both are kept
// here: nobody's words are exchanged under their hands, and what the graph has no place for is said.
import { STALE, lost, merge, print, told } from './typing.js';

const LONG = 190_000; // what artifacts takes in one message, with some room
const css = `.typed{position:absolute;inset:0;display:flex;flex-direction:column;background:var(--ui-page);color:var(--ui-text)}
.typed .says{display:flex;align-items:center;flex-wrap:wrap;gap:var(--ui-space-2);flex:none;margin:8px 12px 0}.typed .says[hidden],.typed .says [hidden]{display:none}.typed .says span{flex:1 1 20em;min-width:0;overflow-wrap:anywhere}
.typed textarea{flex:1;min-height:0;width:100%;margin:0;resize:none;border:0;border-radius:0;outline:0;box-shadow:none;padding:14px 20px calc(14px + var(--room,0px));font:var(--ui-size-text)/1.6 var(--ui-mono);color:var(--ui-text);background:none;white-space:pre;overflow:auto;tab-size:2;scrollbar-width:thin}`;
const el = (tag, props = {}, ...kids) => { const x = Object.assign(document.createElement(tag), props); x.append(...kids); return x; };

/**
 * `stored(now)`: the text of a graph. `check(text)`: { problems: [{ line, message }], stored }, the last being what the text
 * comes to once it is a graph, or null while it has problems. There is one editor for as long as the document is open, so
 * that what somebody typed is still there when they come back from another view.
 */
export function editor(api, { stored, check }) {
  let mine, seen, here; // what is in the field, the stored text that it has taken in, and the one there is now
  let sending = null, arrived = false, again = false, clash = false, refused = '', editable = false, comparing = false, on = false, pause = 0, read = null;
  const area = el('textarea', { spellcheck: false, ariaLabel: 'The system as a description', wrap: 'off' }); area.setAttribute('autocapitalize', 'off'); area.setAttribute('autocomplete', 'off');
  const words = el('span'), button = (name, onclick, cls = '') => el('button', { type: 'button', className: `ui-button ${cls}`, textContent: name, onclick });
  const go = button('Show it', () => jump()), drop = button('Drop mine', () => { clearTimeout(pause); mine = seen = here; clash = false; refused = ''; draw(); }), keep = button('Keep mine', () => { mine = merge(seen, mine, here, true); seen = here; clash = false; draw(); send(); }), same = button('Show it as it is stored', () => { mine = seen = here; draw(); });
  const says = el('div', { className: 'says ui-notice', hidden: true }, words, go, drop, keep, same); says.setAttribute('role', 'status');
  const root = el('div', { className: 'typed bp-root' }, el('style', { textContent: css }), says, area);
  const look = () => { if (read?.text !== mine || read.of !== here) read = { text: mine, of: here, ...check(mine) }; return read; };
  /** Puts the text into the field, with the cursor where it was in the words. */
  const put = value => {
    if (area.value === value) return; const had = area.value, [a, b] = [area.selectionStart, area.selectionEnd], top = area.scrollTop; let i = 0, e = 0;
    while (i < had.length && had[i] === value[i]) i++; while (e < had.length - i && e < value.length - i && had[had.length - 1 - e] === value[value.length - 1 - e]) e++;
    const move = p => p <= i ? p : p >= had.length - e ? p + value.length - had.length : i; area.value = value; area.setSelectionRange(move(a), move(b)); area.scrollTop = top;
  };
  const draw = () => {
    put(comparing ? here : mine); area.readOnly = comparing || !editable;
    const { problems, stored: own } = comparing || mine === here ? { problems: [] } : look(), saved = own !== undefined && own === here, gone = saved ? told(lost(mine, here)) : '';
    const [text, tone, ...buttons] = comparing || mine === here ? [''] : clash ? ['Somebody else changed the same lines. Yours are not saved.', 'ui-is-wait', drop, editable && keep]
      : problems.length ? [`Not saved yet. ${problems.length > 1 ? `${problems.length} lines can't be read, the first is line ${problems[0].line}` : `Line ${problems[0].line}`}: ${problems[0].message}`, 'ui-is-bad', go]
      : refused ? [`Not saved: ${refused}`, 'ui-is-bad', drop] : !editable && !saved ? ['This can\'t be changed any more. What you typed last is not saved.', 'ui-is-wait', drop]
      : gone ? [`Saved as a graph, and there ${gone}. Your own text stays here until you close this.`, 'ui-is-wait', same] : [''];
    words.textContent = text; says.hidden = !text; says.className = `says ui-notice ${tone ?? ''}`; for (const b of [go, drop, keep, same]) b.hidden = !buttons.includes(b);
  };
  const jump = () => { const [p] = look().problems; if (!p) return; const all = mine.split('\n'), n = Math.min(Math.max(1, p.line), all.length), from = all.slice(0, n - 1).reduce((k, l) => k + l.length + 1, 0); area.focus(); area.setSelectionRange(from, from + all[n - 1].length); area.scrollTop = Math.max(0, (n - 6) * 21); };

  /** Takes what others changed into the field. What was typed stays, unless they changed the same lines: then it waits for an answer. */
  const settle = () => {
    if (here === seen || sending !== null) return;
    if (mine === seen) { mine = seen = here; clash = false; return; }
    const { stored: own } = look(); if (own === here) { seen = here; clash = false; return; }
    const both = merge(seen, mine, here), nothing = own === seen; // nothing: of what is in the field, nothing waits to be saved
    if (nothing) { mine = both !== null && check(both).stored === here ? both : here; seen = here; } else if (both === null) { clash = true; return; } else { mine = both; seen = here; }
    clash = false;
  };
  const unsaved = () => mine !== seen && look().stored !== seen;
  async function send() {
    clearTimeout(pause); if (sending !== null || comparing || !editable || clash || !unsaved()) { draw(); return; }
    const { stored: own } = look(); if (own === null) { draw(); return; }
    if (mine.length * 1.1 > LONG) { refused = 'this is more than can be sent from here at once. An agent can write it.'; draw(); return; }
    sending = mine; arrived = again = false; refused = '';
    const { ok, text: why } = await api.run('describe', { text: mine, was: print(seen) }); sending = null;
    // It was made from what was there, or it would have been refused. So whatever has arrived since has this in it.
    if (ok) { seen = own; if (!arrived) here = own; } else if (why.includes(STALE)) again = true; else refused = why;
    settle(); draw(); if (ok ? unsaved() : again && arrived) { again = false; if (ok) typed(); else send(); }
  }
  const typed = () => { clearTimeout(pause); pause = setTimeout(send, 700); };
  area.oninput = () => { mine = area.value; refused = ''; if (clash) { clash = false; settle(); } if (!says.hidden) draw(); typed(); };
  area.onblur = () => { if (!comparing) send(); };
  root.addEventListener('keydown', e => { if (e.target === area && !e.ctrlKey && !e.metaKey && !e.altKey) e.stopPropagation(); });

  const update = now => {
    const text = stored(now), begins = !!now.before; if (mine === undefined) mine = seen = here = text;
    if (text !== here) arrived = true; here = text; editable = now.editable; const ends = comparing && !begins; comparing = begins; root.dataset.theme = now.theme;
    if (!comparing) settle(); // while two versions are compared, what was typed waits
    draw(); if (!comparing && on && sending === null && (again || ends)) { again = false; send(); }
  };
  return {
    mount(element, now) { on = true; element.append(root); update(now); },
    update,
    end() { send(); on = false; root.remove(); },
  };
}
