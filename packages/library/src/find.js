// Finding something in a system by its name, or by any other word it is described with: what it is, its note, its state,
// what it offers, its fields. Every word asked for has to be there. A name counts for more than the rest.
import { SV } from './sv.js';
{
const plain = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, ''), flat = s => plain(s).toLowerCase().trim();
/** How well a word fits a text: all of it, its start, the start of a word in it, somewhere in it, or not at all. */
const fits = (text, word) => {
  const t = plain(text), low = t.toLowerCase(); let best = 0;
  if (low.trim() === word) return 4;
  for (let i = low.indexOf(word); i >= 0; i = low.indexOf(word, i + 1)) best = Math.max(best, i === 0 ? 3 : /[^\p{L}\p{N}]/u.test(t[i - 1]) || /\p{Lu}/u.test(t[i]) && /\p{Ll}/u.test(t[i - 1]) ? 2 : 1);
  return best;
};
function things(m) { // everything that can be found: { sort, name, label, where, says: [[how, text]] }
  const out = [], add = (sort, name, label, where, says) => out.push({ sort, name, label, where, says: says.filter(([, t]) => t && String(t).length) });
  for (const n of m.nodes.values()) {
    if (n.kind === 'shelf' || n.holds && n.kind !== 'sample') continue; // the shelves of a library: what they hold is found as a type
    const s = m.shapes.get(n.kind), up = SV.up(m, n.name).slice(1).reverse().map(x => SV.label(m, x));
    add('part', n.name, SV.label(m, n.name), up, [['is', n.kind], ['is', s && s.tag], ['', n.note], ...(n.state || []).map(x => ['holds', x]), ...[n.is, ...(n.also || [])].map(x => ['keeps', x]), ...(n.methods || []).map(x => ['offers', x.name]), ...(n.exposes || []).map(x => ['exposes', x]), ['', s && s.about], ['in', n.file], ['', n.name]]);
  }
  for (const t of m.types.values()) add('type', t.name, t.name, [], [['is', t.sort], ['in the group', t.group], ['', t.about], ...t.fields.map(f => ['has', `${f.name}: ${f.type}`])]);
  for (const f of m.flows) if (!f.doc) add('flow', f.name, f.label || f.name, [], [['is', 'flow'], ['', f.name], ...[...new Set(f.steps.map(s => s.by).filter(Boolean))].map(x => ['calls', x])]);
  return out;
}
/** The best first: [{ sort: 'part' | 'type' | 'flow', name, label, where, why }]. `why` says where a word stands that isn't in the name. */
SV.search = (m, asked) => {
  const all = flat(asked), words = all.split(/\s+/).filter(Boolean); if (!words.length) return [];
  const hits = [];
  things(m).forEach((x, i) => {
    let score = fits(x.label, all) * 40, why = null, own = false;
    for (const w of words) {
      const name = fits(x.label, w); let best = name * 10, said = null;
      if (!name) for (const [how, t] of x.says) { const f = fits(t, w); if (f > 1 && f > best) { best = f; said = how === 'is' ? null : `${how ? how + ' ' : ''}${t}`; } } // here only from the start of a word, or one letter would find everything
      if (best) { own = true; why ??= said; } else if (x.where.some(t => fits(t, w))) best = .5; else return;
      score += best;
    }
    if (own) hits.push({ sort: x.sort, name: x.name, label: x.label, where: x.where, why, score: score - x.where.length * .2, i });
  });
  return hits.sort((a, b) => b.score - a.score || a.i - b.i).map(({ score, i, ...x }) => x);
};
}
