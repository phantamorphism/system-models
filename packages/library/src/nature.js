// What a part really does, beyond how it looks. A kind says it once, in its shape block, and a part can say otherwise.
//   delivers: at least once      a message can turn up twice
//   keeps: 14 days               it holds what nobody has taken yet, so a failure is tried again
//   retries: 3                   how often, before it gives up
//   works: 1 at a time           the rest wait in line
//   lag: 2 s                     reads can be this far behind
//   called by: cfworker          who can reach it (written by: only who can change it).   calls: lambda, sqs   who it can reach
//   limit: 128 KB a message      worth knowing. Any number of these
//   is: Queue                    the contract it comes with
import { SV } from './sv.js';
SV.NATURE = /^(delivers|keeps|retries|works|lag|limit|repeat|called by|written by|calls)\s*:\s*(.+)$/;
SV.PARTLY = /^(fails|dead letters|copies)\s*:\s*(.+)$/; // only a part can say these
SV.natureLine = (o, k, v, onPart) => { // returns an error, or nothing
  o = o.nature = o.nature || {}; let r;
  const list = v.split(',').map(x => x.trim()).filter(Boolean);
  if (k === 'delivers') { if (!/^(at least once|at most once|exactly once|about once)$/.test(v)) return 'write "delivers: at least once", "at most once", "exactly once" or "about once"'; o.delivers = v; }
  else if (k === 'keeps') o.keeps = v === 'nothing' ? null : v;
  else if (k === 'retries') { if (!(r = v.match(/^(\d+)$/))) return 'retries is a number'; o.retries = +r[1]; }
  else if (k === 'works') { if (!(r = v.match(/^(\d+) at a time$/)) || !+r[1]) return 'write "works: 1 at a time"'; o.works = +r[1]; }
  else if (k === 'lag') { if (v === 'none') o.lag = 0; else if (!(r = v.match(/^([\d.]+)\s*s$/))) return 'write "lag: 2 s"'; else o.lag = Math.min(20, +r[1]); }
  else if (k === 'limit') (o.limits = o.limits || []).push(v);
  else if (k === 'called by') o.calledBy = list; else if (k === 'written by') o.writtenBy = list; else if (k === 'calls') o.calls = list;
  else if (k === 'fails') { if (!(r = v.match(/^1 in (\d+)$/)) || +r[1] < 2) return 'write "fails: 1 in 5"'; o.fails = +r[1]; }
  else if (k === 'dead letters') o.dead = v;
  else if (k === 'repeat') { if (v !== 'safe') return 'write "repeat: safe" when getting the same thing twice does no harm'; o.repeat = true; }
  else if (k === 'copies') { if (!/^\d+$/.test(v) || !+v) return 'copies is a number'; o.copies = +v; }
};
// The words a kind goes by, from its own to what it is like in the end.
SV.kindsOf = (m, n) => { const out = []; let k = n.kind, s = n.shape || m.shapes.get(k); for (let i = 0; i < 6 && k; i++) { out.push(k); if (!s || !s.like) break; k = s.like; s = m.shapes.get(k); } if (n.act) out.push(n.act); return out; };
// Under a type every line with a colon is a field. One that is plainly meant as something else is pointed out, because it is
// drawn like the rest and nobody would notice: "planned: second version", "note: What it is for".
SV.misread = m => {
  const several = s => s.split('|').some(x => /\S\s+\S/.test(x.trim()));
  for (const t of m.types.values()) if (!t.origin || m.carried.has(t.origin)) for (const f of t.fields) {
    if (!(f.name === 'note' && several(f.type) || f.name === 'planned' && (several(f.type) || /^(later|soon|next|yes|v?\d.*)$/i.test(f.type)))) continue;
    m.notices = m.notices.filter(n => !n.msg.startsWith(`${t.name}.${f.name} names `)); // one remark about a line is enough
    m.notices.push({ msg: `"${f.name}: ${f.type}" under ${t.name} is read as a field called ${f.name}.${f.name === 'planned' ? ' Only parts and flows can be planned' : ''}`, at: null, tie: null });
  }
};
SV.natures = m => {
  for (const n of m.nodes.values()) {
    if (n.nat) continue; const chain = []; let s = n.shape || m.shapes.get(n.kind); for (let i = 0; s && i < 6; i++) { chain.push(s); s = s.like && m.shapes.get(s.like); }
    const own = n.nature || {}; n.nat = Object.assign({}, ...chain.map(x => x.nature || {}).reverse(), own); n.nat.limits = [...chain.flatMap(x => x.nature && x.nature.limits || []), ...(own.limits || [])];
    if (!n.is) { const c = chain.find(x => x.is); if (c) { n.is = c.is; n.given = true; } }
  }
};
SV.reaches = (m, l) => { // may whoever starts this line reach the other end? an error, or null
  const a = l.kind === 'read' ? l.to : l.from, b = l.kind === 'read' ? l.from : l.to, up = x => SV.up(m, x).map(y => m.nodes.get(y)), say = n => SV.label(m, n.name), has = (n, want) => up(n).some(x => SV.kindsOf(m, x).some(k => want.includes(k)));
  const target = up(b).find(x => x.nat && x.nat.calledBy), from = up(a).find(x => x.nat && x.nat.calls), inside = target && SV.up(m, a).includes(target.name), within = from && SV.up(m, b).includes(from.name);
  const set = up(b).find(x => x.nat && x.nat.writtenBy);
  const word = k => { const s = m.shapes.get(k); return s && s.tag || k; }, or = q => q.map(word).join(' or ');
  if (target && !inside && !target.nat.calledBy.includes('anyone') && !has(a, target.nat.calledBy)) return `${SV.label(m, a)} can't reach ${say(target)} directly. ${m.shapes.get(target.kind)?.tag || 'It'} is reached from ${or(target.nat.calledBy)}`;
  if (set && l.kind !== 'read' && !SV.up(m, a).includes(set.name) && !has(a, set.nat.writtenBy)) return `${SV.label(m, a)} can't write to ${say(set)}. ${m.shapes.get(set.kind)?.tag || 'It'} is written by ${or(set.nat.writtenBy)}`;
  if (from && !within && l.kind !== 'read' && !has(b, from.nat.calls)) return `${say(from)} can't send to ${SV.label(m, b)}. ${m.shapes.get(from.kind)?.tag || 'It'} sends to ${or(from.nat.calls)}`;
  return null;
};
// Where the dead letters go is a line of its own, so it is drawn like any other.
SV.deadLines = (m, err) => {
  for (const n of [...m.nodes.values()]) if (n.nature && n.nature.dead && !n.doc) {
    const f = SV.find(m, n.nature.dead); if (f.error) { err(n.line, f.error); continue; } n.nat.dead = f.id;
    for (const type of new Set(m.links.filter(l => l.to === n.name).map(l => l.type))) { const key = [n.name, 'message', f.id, type].join('|'); if (!m.links.some(l => l.key === key)) m.links.push({ key, from: n.name, to: f.id, kind: 'message', type, flows: [], dead: true }); }
  }
};
// What the whole thing implies, that no single part says.
SV.foresee = m => {
  const L = n => SV.label(m, n), nat = n => m.nodes.get(n).nat || {}, say = (msg, at) => { if (!m.notices.some(x => x.msg === msg)) m.notices.push({ msg, at, tie: null }); };
  const ent = t => m.types.get(t)?.entity;
  for (const l of m.links) {
    if (l.dead) continue; const a = nat(l.from), b = nat(l.to);
    const passes = ['queue', 'topic'].includes(m.nodes.get(l.to).act); // they only pass it on
    if (/^(at least|about) once$/.test(a.delivers) && (l.kind !== 'read' || a.keeps) && !passes && !SV.up(m, l.to).some(x => nat(x).repeat)) say(`${L(l.to)} can get the same ${l.type} twice, and doesn't say that is safe`, l.to);
    if (l.kind !== 'read' && a.retries && b.fails && !a.dead) say(`If ${L(l.to)} keeps failing, ${L(l.from)} has nowhere to put the ${l.type}`, l.from);
    if (l.kind !== 'read' && !a.keeps && !a.retries && a.delivers === 'at most once' && b.fails) say(`When ${L(l.to)} fails, the ${l.type} from ${L(l.from)} is lost`, l.to);
  }
  // Reading back, in one flow, what was written a moment ago, from something that lags.
  for (const f of m.flows) f.steps.forEach((s, i) => { if (s.kind !== 'read') return; for (const l of s.links) if (nat(l.from).lag && f.steps.slice(0, i).some(q => q.kind !== 'read' && ent(q.type) && ent(q.type) === ent(l.type) && q.land !== s.land && m.nodes.get(q.land).act !== 'step' && !SV.isCode(m.nodes.get(q.land)))) say(`${L(s.land)} can read an old ${l.type} from ${L(l.from)} right after it was written`, l.from); });
};
// In words, for the panel and for what a change does.
SV.natureWords = (m, n) => {
  const q = n.nat || {}, out = [];
  if (q.copies > 1) out.push(['Copies', String(q.copies)]);
  if (q.delivers) out.push(['Delivers', q.delivers]); if (q.keeps) out.push(['Keeps', q.keeps]); if (q.retries !== undefined) out.push(['Tries again', q.retries ? q.retries + (q.retries === 1 ? ' time' : ' times') : 'never']);
  if (q.dead) out.push(['Dead letters', SV.label(m, q.dead)]); if (q.works) out.push(['Works', q.works + ' at a time']); if (q.lag) out.push(['Reads lag', 'up to ' + q.lag + ' s here']);
  if (q.calledBy) out.push(['Reached from', q.calledBy.map(k => m.shapes.get(k)?.tag || k).join(', ')]); if (q.writtenBy) out.push(['Written by', q.writtenBy.map(k => m.shapes.get(k)?.tag || k).join(', ')]); if (q.calls) out.push(['Can send to', q.calls.map(k => m.shapes.get(k)?.tag || k).join(', ')]);
  if (q.fails) out.push(['Fails', '1 in ' + q.fails + ', for this drawing']); if (q.repeat) out.push(['Same thing twice', 'does no harm']);
  return out;
};
