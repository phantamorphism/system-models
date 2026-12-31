// Replacing exact text, on the server and in the text beside the drawing alike.
const count = (text, s) => text.split(s).length - 1;

/** The text with one replacement made, or why it can't be: { text } or { why }. An empty `old` puts the new text at the end. */
export function replace(text, old, now) {
  if (old === '') return { text: text + (!text || text.endsWith('\n') ? '' : '\n') + now + (now.endsWith('\n') ? '' : '\n') };
  const n = count(text, old); if (n !== 1) return { why: n ? 'many' : 'none', n };
  let from = text.indexOf(old), to = from + old.length;
  if (now === '' && (from === 0 || text[from - 1] === '\n') && text[to] === '\n') to++; // whole lines go with their line break
  return { text: text.slice(0, from) + now + text.slice(to) };
}

/** The one replacement of whole lines that makes `a` into `b`, with as many lines around it as it takes to occur once. Null when they are the same. */
export function change(a, b) {
  if (a === b) return null;
  const [x, y] = [a.split('\n'), b.split('\n')]; let top = 0, end = 0;
  while (top < x.length && top < y.length && x[top] === y[top]) top++;
  while (end < x.length - top && end < y.length - top && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
  for (;;) {
    const old = x.slice(top, x.length - end).join('\n'), now = y.slice(top, y.length - end).join('\n'), done = old && replace(a, old, now);
    if (done && done.text === b) return { old, new: now };
    if (!top && !end) return { old: a, new: b };
    if (top) top--; if (end) end--;
  }
}
