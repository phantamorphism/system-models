// A description that somebody types while what is stored is a graph: the two say the same, and are not the same text. Here is
// what comes of that. Pure, for the editor in the browser and for the pack on the server.
import { said } from '../../artifact/src/lines.js';

const MOST = 4e6; // cells of the table below. Past that, what differs counts as one piece
/** Where `b` differs from `a`, in lines: [from, to) in `a` became [x, y) in `b`. */
function pieces(a, b) {
  let top = 0, end = 0; while (top < a.length && top < b.length && a[top] === b[top]) top++;
  while (end < a.length - top && end < b.length - top && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const n = a.length - top - end, m = b.length - top - end, out = []; if (!n && !m) return out;
  if (!n || !m || n * m > MOST) return [{ from: top, to: top + n, x: top, y: top + m }];
  const w = m + 1, t = new Uint16Array((n + 1) * w); // the longest run of lines that both have, from here on
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[top + i] === b[top + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  for (let i = 0, j = 0; i < n || j < m;) {
    if (i < n && j < m && a[top + i] === b[top + j]) { i++; j++; continue; }
    const p = { from: top + i, x: top + j }; while ((i < n || j < m) && !(i < n && j < m && a[top + i] === b[top + j])) if (j >= m || i < n && t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++;
    out.push({ ...p, to: top + i, y: top + j });
  }
  return out;
}

const deep = lines => (lines.find(l => l.trim()) ?? '').match(/^\s*/)[0].length;
/**
 * What two people made of one text, in one: `mine` with what `theirs` changed in it. Null when both changed the same lines,
 * unless `win` says that mine stand there.
 */
export function merge(base, mine, theirs, win = false) {
  const [o, a, b] = [base, mine, theirs].map(t => t.split('\n').map(l => l.trimEnd())), raw = mine.split('\n'), A = pieces(o, a), B = pieces(o, b), out = []; let at = 0, i = 0, k = 0; // at: in base
  const mineOf = p => raw.slice(p.x, p.y), theirsOf = p => b.slice(p.x, p.y), insert = p => p.from === p.to;
  let shift = 0; const keep = to => { out.push(...raw.slice(at + shift, to + shift)); at = to; }; // lines that nobody changed, as they stand in mine
  while (i < A.length || k < B.length) {
    const p = A[i], q = B[k], apart = (x, y) => insert(x) && insert(y) ? x.from < y.from : x.to <= y.from;
    if (p && (!q || apart(p, q))) { keep(p.from); out.push(...mineOf(p)); at = p.to; shift = p.y - p.to; i++; continue; }
    if (q && (!p || apart(q, p))) { keep(q.from); out.push(...theirsOf(q)); at = q.to; k++; continue; }
    // Both put something in at the same place: what belongs deeper comes first, so that it stays with the line above.
    if (insert(p) && insert(q)) { keep(p.from); const [m, t] = [mineOf(p), theirsOf(q)]; if (m.map(l => l.trimEnd()).join('\n') === t.join('\n')) out.push(...m); else out.push(...(deep(m) > deep(t) ? [...m, ...t] : [...t, ...m])); shift = p.y - p.to; i++; k++; continue; }
    // All pieces that lie over each other, as one.
    let from = Math.min(p.from, q.from), to = Math.max(p.to, q.to), i2 = i + 1, k2 = k + 1;
    for (let more = true; more;) { more = false; if (A[i2] && A[i2].from < to) { to = Math.max(to, A[i2++].to); more = true; } if (B[k2] && B[k2].from < to) { to = Math.max(to, B[k2++].to); more = true; } }
    const [la, lb] = [A[i2 - 1], B[k2 - 1]], m = raw.slice(p.x - (p.from - from), la.y + (to - la.to)), t = b.slice(q.x - (q.from - from), lb.y + (to - lb.to));
    if (!win && m.map(l => l.trimEnd()).join('\n') !== t.join('\n')) return null;
    keep(from); out.push(...m); at = to; shift = la.y - la.to; i = i2; k = k2;
  }
  keep(o.length); return out.join('\n');
}

/** What is not kept of a text when this is what is stored: the lines with a comment, those that aren't there in these words, and whether the order is another. */
export function lost(text, stored) {
  const has = new Map(), flat = s => s.trim().replace(/\s+/g, ' '), comments = [], otherwise = []; let last = -1, moved = false;
  stored.split('\n').forEach((l, i) => { const k = flat(l); if (k) has.set(k, [...(has.get(k) ?? []), i]); });
  const take = k => { const at = has.get(k); if (!at?.length) return false; const n = at.find(x => x > last) ?? at[0]; at.splice(at.indexOf(n), 1); if (n < last) moved = true; last = n; return true; };
  text.split('\n').forEach((l, i) => {
    const k = flat(l), plain = flat(said(l)); if (!k || take(k)) return;
    if (plain !== k) comments.push(i + 1);
    if (plain && (plain === k || !take(plain))) otherwise.push(i + 1);
  });
  return { comments, otherwise, moved };
}
const lines = (list, most = 5) => `line${list.length === 1 ? '' : 's'} ${list.slice(0, most).join(', ')}${list.length > most ? ` and ${list.length - most} more` : ''}`;
/** The same in words, or '' when nothing is lost. */
export function told({ comments, otherwise, moved }) {
  const all = [comments.length && `${comments.length === 1 ? 'a comment is' : `${comments.length} comments are`} left out (${lines(comments)})`, otherwise.length && `${lines(otherwise)} ${otherwise.length === 1 ? 'is' : 'are'} not kept or stand${otherwise.length === 1 ? 's' : ''} in other words`, moved && 'the lines stand in another order'].filter(Boolean);
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all[all.length - 1]}` : all[0] ?? '';
}

/** Short for a text, to ask whether somebody else has the same. */
export const print = text => { let [a, b] = [0xdeadbeef, 0x41c6ce57]; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return `${text.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`; };
/** How a refusal starts when the graph isn't the one any more that a text was written from. */
export const STALE = 'somebody changed this meanwhile';
/** Why a text without its first line is refused, on the server and while somebody types it. */
export const NAMELESS = 'a description needs the line that names it, such as "system Photo sharing"';
