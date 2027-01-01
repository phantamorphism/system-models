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
  else if (k === 'copies') { delete o.copies; delete o.each; if ((r = v.match(/^one for each (\w+)$/))) o.each = r[1]; else if (!/^\d+$/.test(v) || !+v) return 'write "copies: 3", or "copies: one for each Order" with the name of a type'; else o.copies = +v; }
};
// The words a kind goes by, from its own to what it is like in the end.
SV.kindsOf = (m, n) => { const out = []; let k = n.kind, s = n.shape || m.shapes.get(k); for (let i = 0; i < 6 && k; i++) { out.push(k); if (!s || !s.like) break; k = s.like; s = m.shapes.get(k); } if (n.act) out.push(n.act); return out; };
// Under a type every line with a colon is a field. One that is plainly meant as something else is pointed out, because it is
// drawn like the rest and nobody would notice: "planned: second version", "note: What it is for".
SV.misread = m => {
  const several = s => s.split('|').some(x => /\S\s+\S/.test(x.trim()));
  for (const t of m.types.values()) if (!t.origin || m.carried.has(t.origin)) for (const f of t.fields) {
    if (!(f.name === 'note' && several(f.type) || f.name === 'planned' && (several(f.type) || SV.isStep(m, f.type) || /^(later|soon|next|yes|v?\d.*)$/i.test(f.type)))) continue;
    m.notices = m.notices.filter(n => !n.msg.startsWith(`${t.name}.${f.name} names `)); // one remark about a line is enough
    m.notices.push({ msg: `"${f.name}: ${f.type}" under ${t.name} is read as a field called ${f.name}.${f.name === 'planned' ? ` Without a colon it is about all of ${t.name}, and under a field about that field` : ''}`, at: null, tie: null });
  }
};
SV.natures = m => {
  for (const n of m.nodes.values()) {
    if (n.nat) continue; const chain = []; let s = n.shape || m.shapes.get(n.kind); for (let i = 0; s && i < 6; i++) { chain.push(s); s = s.like && m.shapes.get(s.like); }
    const own = n.nature || {}; n.nat = Object.assign({}, ...chain.map(x => x.nature || {}).reverse(), own); n.nat.limits = [...chain.flatMap(x => x.nature && x.nature.limits || []), ...(own.limits || [])];
    const c = chain.find(x => x.is); if (c && !n.is) { n.is = c.is; n.given = true; }
    SV.promise(n, c && c.is === n.is ? c.kept : null, n.kept);
  }
};
// Under `is: Host`, for each line of that contract: `sleep: missing`, `files: in part, no folders`, or `kept`, which goes without
// saying unless its kind says otherwise. `promise` has what isn't simply kept.
SV.PROMISE = /^(\w+)\s*:\s*(kept|(?:kept )?in part|missing)(?:\s*,\s*(.+))?$/;
SV.promise = (n, ...lists) => { const all = new Map(); for (const q of lists) for (const k of q || []) if (k.how === 'kept') all.delete(k.name); else all.set(k.name, k); n.promise = all.size ? all : undefined; };
SV.sameKept = (a, b) => JSON.stringify((a.kept || []).map(k => [k.name, k.how, k.why])) === JSON.stringify((b.kept || []).map(k => [k.name, k.how, k.why]));
SV.promises = (m, err) => { // each has to be a line of the contract it stands under
  const look = (kept, all) => { const c = all.map(i => m.contracts.get(i)).filter(Boolean); if (c.length) for (const k of kept || []) if (!c.some(x => x.rules.some(q => q.name === k.name))) err(k.line, `${c.map(x => x.name).join(' or ')} has no "${k.name}". It has ${c.flatMap(x => x.rules.map(q => q.name)).join(', ')}`); };
  for (const n of m.nodes.values()) if (!n.doc) look(n.kept, [n.is, ...(n.also || [])]); for (const s of m.shapes.values()) if (!s.origin) look(s.kept, [s.is]);
};
SV.lacks = n => n.promise ? [...n.promise.values()].filter(k => k.how === 'missing').map(k => k.name) : [];
// `like: An agent` under a part: it works like that other part. What it doesn't say itself it has from there, and a line to or
// from it stands for the way through the other. How many there are, what it can reach and where it gives up stay its own.
const SHARED = ['delivers', 'keeps', 'retries', 'works', 'lag', 'repeat'];
SV.alike = (m, err) => {
  const done = new Set(), settle = (n, way) => {
    if (!n.like || n.doc || done.has(n)) return; done.add(n);
    const f = SV.find(m, n.like), o = m.nodes.get(f.id), no = f.error || (way.includes(o) ? `${n.like} works like ${SV.label(m, n.name)}, so this goes round in a circle` : SV.up(m, n.name).includes(f.id) || SV.up(m, f.id).includes(n.name) ? `one of ${SV.label(m, n.name)} and ${n.like} stands inside the other, so it can't work like it` : null);
    if (no) { err(n.likeLine, no); n.like = undefined; return; }
    settle(o, [...way, o]); n.like = f.id; m.ties.push({ key: ['like', n.name, f.id].join('|'), kind: 'like', from: n.name, to: f.id, line: n.likeLine });
    for (const k of SHARED) if (!(k in (n.nature || {})) && o.nat[k] !== undefined) n.nat[k] = o.nat[k];
    if ((!n.is || n.given) && o.is && (!o.given || o.like)) { n.is = o.is; n.also = o.also; n.given = true; n.promise = o.promise; } else if (n.is && n.is === o.is) SV.promise(n, o.promise && [...o.promise.values()], n.promise && [...n.promise.values()], n.kept);
  };
  for (const n of m.nodes.values()) settle(n, [n]);
};
// Which other part a line goes the way through: what one of its ends works like. Null for most.
SV.wayThrough = (m, l) => { for (const end of [l.to, l.from]) for (const x of SV.up(m, end)) if (m.nodes.get(x).like) return m.nodes.get(x).like; return null; };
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
  // An operation that is used, and that whoever should have it lacks.
  for (const l of m.links) if (l.ops && !SV.plannedLine(m, l)) {
    const end = l.kind === 'read' ? l.from : l.to, host = SV.up(m, end).find(x => m.nodes.get(x).is && m.contracts.has(m.nodes.get(x).is)), q = host && m.nodes.get(host).promise;
    for (const op of q ? l.ops : []) if (q.has(op)) say(`${L(l.kind === 'read' ? l.to : l.from)} uses ${op}, and ${L(host)} ${q.get(op).how === 'missing' ? 'doesn\'t have it' : 'has it only in part'}${q.get(op).why ? `: ${q.get(op).why}` : ''}`, host);
  }
  // One for each order, and something comes in that doesn't say which. Who is one for each too knows, and so does whoever had it before in the same flow.
  for (const l of m.links) {
    const to = SV.up(m, l.to).find(x => nat(x).each), each = to && nat(to).each; if (!to || l.kind === 'read' || l.dead || m.nodes.get(to).doc || SV.plannedLine(m, l) || SV.up(m, l.from).some(x => nat(x).each === each) || SV.up(m, l.from).includes(to) || SV.tellsWhich(m, l.type, each) !== false) continue;
    if (m.flows.some(f => f.steps.some((s, i) => { if (!s.links.includes(l)) return false; for (let j = s.pred; j !== null; j = f.steps[j].pred) if (SV.tellsWhich(m, f.steps[j].type, each)) return true; return !!f.when && !!SV.tellsWhich(m, f.when.type, each); }))) continue;
    say(`${l.type} goes to ${L(to)}, and nothing says for which ${each}`, to);
  }
  // What arrives where it can't stay, and nothing goes on from there. What isn't built yet may still be half a thought.
  const goes = (l, act) => m.flows.some(f => f.when && f.when.node === l.to && f.when.type === l.type || f.steps.some((s, i) => s.links.includes(l) && f.steps.some(q => q.pred === i)))
    || m.links.some(o => o !== l && !o.dead && o.from === l.to && (['queue', 'topic'].includes(act) ? o.type === l.type : o.kind !== 'read' && (!o.flows.length || o.flows.some(f => l.flows.includes(f)))));
  for (const l of m.links) {
    const t = m.nodes.get(l.to); if (l.kind === 'read' || l.dead || !l.named || t.doc || t.outside || t.like || !['queue', 'topic', 'step', 'route'].includes(t.act) || SV.plannedLine(m, l) || goes(l, t.act)) continue;
    say(t.act === 'queue' ? `Nothing takes ${l.type} out of ${L(l.to)}` : t.act === 'topic' ? `Nobody listens for ${l.type} at ${L(l.to)}` : `${l.type} arrives at ${L(l.to)}, and nothing happens with it there`, l.to);
  }
  SV.looseFields(m, say);
  // Reading back, in one flow, what was written a moment ago, from something that lags.
  for (const f of m.flows) f.steps.forEach((s, i) => { if (s.kind !== 'read') return; for (const l of s.links) if (nat(l.from).lag && f.steps.slice(0, i).some(q => q.kind !== 'read' && ent(q.type) && ent(q.type) === ent(l.type) && q.land !== s.land && m.nodes.get(q.land).act !== 'step' && !SV.isCode(m.nodes.get(q.land)))) say(`${L(s.land)} can read an old ${l.type} from ${L(l.from)} right after it was written`, l.from); });
};
// Whether a thing of this type says which order it is about: it is one, holds one, or has a field such as orderId. Null: its fields aren't described.
SV.tellsWhich = (m, type, each, seen = []) => {
  const t = m.types.get(type), flat = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''); if (type === each) return true; if (!t || !t.fields.length) return null;
  return t.fields.some(f => flat(f.name).includes(flat(each)) || (f.type.match(/\w+/g) || []).some(w => w === each || m.types.has(w) && !seen.includes(w) && SV.tellsWhich(m, w, each, [...seen, type])));
};
// Fields that name a type that isn't there, and lines between tables that no field stands behind. Types that only code hands
// round are left alone: what is read from code names a lot that isn't worth describing. So are words every language has.
const KNOWN = new Set('Date Map Set Record Array Promise String Number Boolean Object Uint8Array ArrayBuffer Blob File Error'.split(' '));
SV.looseFields = (m, say) => {
  const code = l => SV.isCode(m.nodes.get(l.from)) || SV.isCode(m.nodes.get(l.to)), carried = new Map(); for (const l of m.links) carried.set(l.type, (carried.get(l.type) ?? true) && code(l));
  const words = f => (f.type.match(/[A-Za-z_]\w*/g) || []), inCode = new Set([...carried].filter(([, c]) => c).map(([t]) => t));
  for (const t of m.types.values()) if (!t.origin && !t.planned && !inCode.has(t.name)) for (const f of t.fields) {
    if (f.planned) continue; // what isn't built yet may still be half a thought
    if (f.type.includes('|') && !words(f).some(w => m.types.has(w))) continue; // a list of values
    for (const w of words(f)) if (/^[A-Z]\w*[a-z]/.test(w) && !KNOWN.has(w) && !m.types.has(w) && !m.contracts.has(w)) say(`${t.name}.${f.name} names ${w}, and no type here has that name`, null);
  }
  const flat = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''), held = n => { const k = flat(SV.label(m, n)); return [...m.types.values()].find(t => t.sort === 'entity' && [flat(t.name), flat(t.name) + 's', flat(t.name) + 'es', flat(t.name).replace(/y$/, 'ies')].includes(k)); };
  for (const l of m.links) { // such a line says that the rows of one table name those of another
    const table = n => m.nodes.get(n).act === 'table'; if (l.flows.length || l.dead || l.kind !== 'message' || !table(l.from) || !table(l.to)) continue;
    const e = held(l.from); if (e && m.types.get(l.type)?.sort === 'entity' && !e.fields.some(f => words(f).includes(l.type))) say(`A line goes from ${SV.label(m, l.from)} to ${SV.label(m, l.to)}, and ${e.name} has no field that names ${/^[AEIOU]/.test(l.type) ? 'an' : 'a'} ${l.type}`, l.from);
  }
};
// In words, for the panel and for what a change does.
SV.natureWords = (m, n) => {
  const q = n.nat || {}, out = [];
  if (n.like) out.push(['Works like', SV.label(m, n.like)]); if (q.copies > 1) out.push(['Copies', String(q.copies)]); if (q.each) out.push(['One for each', q.each]);
  if (q.delivers) out.push(['Delivers', q.delivers]); if (q.keeps) out.push(['Keeps', q.keeps]); if (q.retries !== undefined) out.push(['Tries again', q.retries ? q.retries + (q.retries === 1 ? ' time' : ' times') : 'never']);
  if (q.dead) out.push(['Dead letters', SV.label(m, q.dead)]); if (q.works) out.push(['Works', q.works + ' at a time']); if (q.lag) out.push(['Reads lag', 'up to ' + q.lag + ' s here']);
  if (q.calledBy) out.push(['Reached from', q.calledBy.map(k => m.shapes.get(k)?.tag || k).join(', ')]); if (q.writtenBy) out.push(['Written by', q.writtenBy.map(k => m.shapes.get(k)?.tag || k).join(', ')]); if (q.calls) out.push(['Can send to', q.calls.map(k => m.shapes.get(k)?.tag || k).join(', ')]);
  if (q.fails) out.push(['Fails', '1 in ' + q.fails + ', for this drawing']); if (q.repeat) out.push(['Same thing twice', 'does no harm']);
  return out;
};
