// A system as a graph, and the same system as a description. The graph is what a document holds: parts, types, contracts
// and looks are nodes, lines are edges, flows are flows. The description is what the rest of this repository reads, so
// checking, the simulation and the 3D drawing all work on a graph as they are, by way of toText.
import { SV } from '../../library/src/core.js';
import { shelf } from '../../library/src/documents.js';
import { read, said } from '../../artifact/src/lines.js';
import { partKind } from './vocabulary.js';

/** The nodes that aren't parts. They live in one node of their own, so that they don't stand between the parts. */
export const DEFS = ['entity', 'message', 'event', 'contract', 'look', 'icon', 'document', 'plan'];
export const SHELF = 'types';
export const isPart = n => n.kind !== 'shelf' && !DEFS.includes(n.kind);
const TYPES = ['entity', 'message', 'event'];
/** Where a lot of them stand that nobody grouped, apart by what they are. They come and go by themselves, so a description doesn't name them. */
const SORTED = { entity: ['sorted.entities', 'Entities'], message: ['sorted.messages', 'Messages'], event: ['sorted.events', 'Events'], contract: ['sorted.contracts', 'Contracts'], look: ['sorted.looks', 'Looks and icons'], icon: ['sorted.looks', 'Looks and icons'] };
/** The groups of types that somebody made: a shelf that isn't the one around them all, nor one of those. */
export const isGroup = n => n.kind === 'shelf' && n.id !== SHELF && !Object.values(SORTED).some(([id, label]) => n.id === id && n.label === label);
const LINES = { message: '->', stream: '~>', read: '<-', reference: '->' }, oneLine = s => String(s ?? '').replace(/\s*[\r\n]+\s*/g, ' ').trim();
/** `planned` in the graph: "yes", or when it will be built */
const later = v => v === 'yes' ? 'planned' : `planned: ${oneLine(v)}`, soon = v => v === true ? 'yes' : v;
const list = s => (s || '').split(',').map(x => x.trim()).filter(Boolean);
/** What a part may be called in a description. Anything else goes by its id there, with what people read beside it. */
const plain = s => !!s && s === oneLine(s) && !/(^|\s)#|->|~>|<-|:|,|\sor\s|\s(every|when|gets)\s/.test(s);
/** What a description can say of where something is. A ticket, or a path that it can't write, stays in the graph only. */
const isFile = r => !!r && ['file', 'url'].includes(r.type) && typeof r.value === 'string' && r.value === oneLine(r.value) && SV.isPlace(r.value) && SV.isWeb(r.value) === (r.type === 'url');
/** A part or a type that isn't built yet has the status "planned", and in `planned` when it will be, if it says so. A graph from before that has "yes" there, and so has a flow, which has no status. */
const notYet = n => n.props?.planned || (n.status === 'planned' ? 'yes' : '');

// ---------------------------------------------------------------- graph to description

/**
 * `ids`: every part and flow goes by its id, with its label under `called`. So two versions of a graph can be compared, and
 * whoever reads the result finds the way back. Without it, it reads the way a person would write it.
 * `at` says for each line which node, edge or flow it is about.
 */
export function toText(graph, { ids = false } = {}) {
  const out = [], at = [], by = new Map(graph.nodes.map(n => [n.id, n])), parts = graph.nodes.filter(isPart), kids = new Map(), own = graph.kinds || {};
  const put = (deep, text, id = null) => { out.push('  '.repeat(deep) + text); at.push(id); }, gap = () => { if (out.length && out[out.length - 1] !== '') { out.push(''); at.push(null); } };
  for (const n of parts) { const p = by.has(n.parent) && isPart(by.get(n.parent)) ? n.parent : null; if (!kids.has(p)) kids.set(p, []); kids.get(p).push(n); }

  // Names. Two bits of code may share one, if they stand in different modules.
  const same = new Map(); for (const n of parts) { if (!same.has(n.label)) same.set(n.label, []); same.get(n.label).push(n); }
  const code = n => SV.CODE.includes(n.kind), twins = all => all.length > 1 && all.every(code) && new Set(all.map(n => n.parent)).size === all.length;
  const fits = n => plain(n.label) && (same.get(n.label).length === 1 || twins(same.get(n.label)));
  const named = n => { const o = n.label !== n.id && by.get(n.label); return fits(n) && !(o && isPart(o) && !fits(o)) ? n.label : n.id; }; // only the id of another part is in the way, and only where that part is written by it
  const name = n => ids ? n.id : named(n), ref = id => { const n = by.get(id); return !ids && twins(same.get(n.label) || []) && named(n) === n.label ? `${named(by.get(n.parent))}/${n.label}` : name(n); };
  const end = (id, inner) => ref(id) + (inner ? '/' + inner : '');

  put(0, `system ${said(oneLine(graph.project.name)).replace(/ #/g, ' ') || 'Untitled'}`);
  if (graph.project.summary) put(0, `about ${oneLine(graph.project.summary)}`);
  const docs = graph.nodes.filter(n => n.kind === 'document'), travels = docs.filter(n => n.props?.text), design = docs.find(n => n.props?.design), uses = [...graph.uses || [], ...travels.filter(n => n.props.used).map(n => n.label)]; if (uses.length) put(0, `use ${uses.join(', ')}`); if (design) put(0, `does ${oneLine(design.label)}`, design.id);
  const plan = graph.nodes.find(n => n.kind === 'plan' && n.props?.steps?.length); if (plan) put(0, `steps: ${plan.props.steps.map(s => oneLine(s.name)).join(', ')}`, plan.id);
  const groups = graph.nodes.filter(isGroup).map(g => [g, [...graph.nodes.filter(n => n.parent === g.id && ['entity', 'message', 'event'].includes(n.kind)).map(n => n.id), ...list(g.props?.more)]]).filter(([, held]) => held.length);
  if (groups.length) { gap(); put(0, 'groups:'); for (const [g, held] of groups) put(1, `${oneLine(g.label).replace(/\s*:\s*|(^|\s)#+/g, ' ').trim() || 'Group'}: ${held.join(', ')}`, g.id); }
  for (const sort of [['entity', 'message', 'event'], ['contract'], ['look'], ['icon']]) {
    const all = graph.nodes.filter(n => sort.includes(n.kind)); if (all.length) gap();
    for (const n of all) {
      const p = n.props || {}, word = n.kind === 'contract' || n.kind === 'look' || n.kind === 'icon' ? n.id.replace(/^(contract|look|icon)\./, '') : n.id;
      put(0, `${n.kind} ${word}${p.look ? ` as ${p.look}` : ''}`, n.id);
      if (n.summary && sort.includes('entity')) put(1, `about ${oneLine(n.summary).replace(/^:+\s*/, '')}`, n.id);
      if (notYet(n) && sort.includes('entity')) put(1, later(notYet(n)).replace(/^planned:/, 'planned'), n.id);
      for (const f of p.fields || []) { put(1, `${f.name}: ${f.type}`, n.id); if (f.planned) put(2, later(f.planned), n.id); } for (const r of p.rules || []) put(1, `${r.name}: ${r.sig}`, n.id); for (const l of (p.marks || '').split('\n')) if (l.trim()) put(1, l, n.id);
    }
  }
  for (const [k, d] of Object.entries(own)) if (d?.traits?.shape) { gap(); put(0, `shape ${k}`, null); for (const l of d.traits.shape.split('\n')) if (l.trim()) put(1, l); }

  gap();
  const uselines = new Map(); for (const e of graph.edges) if (e.kind === 'uses' && by.has(e.to)) { if (!uselines.has(e.from)) uselines.set(e.from, []); uselines.get(e.from).push(ref(e.to)); }
  const part = (n, deep) => {
    const p = n.props || {}, say = (k, v) => put(deep + 1, `${k}: ${v}`, n.id);
    put(deep, `${p.outside && !deep ? 'outside ' : ''}${n.kind} ${name(n)}`, n.id);
    if (name(n) !== n.label) say('called', oneLine(n.label));
    if (p.from) say('from', p.from); if (p.does) say('does', oneLine(p.does)); if (p.is) { say('is', p.is); for (const k of p.promise || []) put(deep + 2, `${k.name}: ${k.how}${k.why ? `, ${oneLine(k.why)}` : ''}`, n.id); } if (p.like && by.has(p.like)) say('like', ref(p.like)); if (p.state) say('state', oneLine(p.state)); if (n.summary) say('note', oneLine(n.summary)); if (isFile(n.ref)) say('file', n.ref.value); if (notYet(n)) put(deep + 1, later(notYet(n)), n.id); if (p.until) say('until', oneLine(p.until));
    if (p.delivers) say('delivers', p.delivers); if (p.keeps) say('keeps', p.keeps); if (p.retries !== undefined) say('retries', p.retries); if (p.works !== undefined) say('works', `${p.works} at a time`); if (p.lag !== undefined) say('lag', p.lag ? `${p.lag} s` : 'none');
    if (p.calledBy) say('called by', p.calledBy); if (p.writtenBy) say('written by', p.writtenBy); if (p.calls) say('calls', p.calls); for (const l of p.limits || []) say('limit', oneLine(l.limit));
    if (p.repeat) say('repeat', 'safe'); if (p.failsOneIn) say('fails', `1 in ${p.failsOneIn}`); if (p.deadLetters && by.has(p.deadLetters)) say('dead letters', ref(p.deadLetters)); if (p.each) say('copies', `one for each ${p.each}`); else if (p.copies !== undefined) say('copies', p.copies);
    for (const k of ['takes', 'gives', 'exposes']) if (p[k]) say(k, p[k]);
    if (uselines.has(n.id)) say('uses', uselines.get(n.id).join(', ')); for (const m of p.methods || []) say(m.name, m.sig);
    for (const k of kids.get(n.id) || []) part(k, deep + 1);
  };
  (kids.get(null) || []).forEach(n => part(n, 0));

  const lines = new Map(graph.edges.filter(e => LINES[e.kind] && by.has(e.from) && by.has(e.to) && isPart(by.get(e.from)) && isPart(by.get(e.to))).map(e => [e.id, e]));
  const write = (es, step = {}) => {
    const [e] = es, p = e.props || {}, q = step.props || {}, back = e.kind === 'read', left = es.map(x => back ? end(x.to, x.props?.toPart) : end(x.from, x.props?.fromPart)), right = back ? end(e.from, p.fromPart) : end(e.to, p.toPart);
    return `${left.join(' or ')} ${LINES[e.kind]} ${right}: ${q.new ? 'new ' : ''}${p.type}${q.by ? ` by ${q.by}` : ''}${(q.marks || '').split(/[\s,]+/).filter(Boolean).map(m => ` +${m}`).join('')}`;
  };
  const used = new Set((graph.flows || []).flatMap(f => f.steps.map(s => s.ref))), free = [...lines.values()].filter(e => !used.has(e.id));
  if (free.length) { gap(); for (const e of free) put(0, `link ${write([e])}`, e.id); }
  const flowNames = new Map(); for (const f of graph.flows || []) flowNames.set(f.name, (flowNames.get(f.name) || 0) + 1);
  for (const f of graph.flows || []) {
    const p = f.props || {}, title = !ids && plain(f.name) && flowNames.get(f.name) === 1 ? f.name : f.id, w = by.get(p.when);
    gap(); put(0, `flow ${title} ${w && p.gets ? `when ${end(p.when, p.whenPart)} gets ${p.gets}${p.nth > 1 ? `, 1 in ${p.nth}` : ''}${p.after ? `, after ${p.after}s` : ''}` : `every ${p.every || 8}s`}`, f.id);
    if (title !== f.name) put(1, `called: ${oneLine(f.name)}`, f.id); if (p.planned) put(1, later(p.planned), f.id); if (p.until) put(1, `until: ${oneLine(p.until)}`, f.id);
    for (let i = 0; i < f.steps.length; i++) {
      const s = f.steps[i], e = lines.get(s.ref); if (!e) continue; // a step at a node is for the board
      const es = [e]; while (f.steps[i + 1]?.props?.or && lines.has(f.steps[i + 1].ref)) es.push(lines.get(f.steps[++i].ref));
      put(1, write(es, s), e.id);
    }
  }
  for (const n of travels) { gap(); put(0, `with ${n.props.sort || 'library'} ${oneLine(n.label)}`, n.id); for (const l of n.props.text.split('\n')) if (l.trim()) put(1, l.trimEnd(), n.id); else gap(); }
  return { text: out.join('\n').trimEnd() + '\n', at };
}
/** A document that travels with a system, as a node: what it is called, and the rest of its text. */
export const carriedNode = (text, used) => { const { kind, name } = SV.docName(text), lines = text.replace(/\r\n?/g, '\n').split('\n'), i = lines.findIndex(l => said(l) === `${kind} ${name}`); return { id: `document.${slug(name)}`, label: name, kind: 'document', props: { sort: kind, text: [...lines.slice(0, i), ...lines.slice(i + 1)].join('\n').replace(/^(\s*\n)+|\s+$/g, ''), ...(used && { used: true }) } }; };

// ---------------------------------------------------------------- description to graph

const slug = s => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9_.-]+/g, '-').replace(/^-+|-+$/g, '') || 'part';
const rest = (x, deep = 0) => x.kids.map(k => '  '.repeat(deep) + k.text + (k.kids.length ? '\n' + rest(k, deep + 1) : '')).join('\n');

/**
 * The graph a description describes. `had`: the graph there was, so that what is still there keeps its id, and what a
 * description has no words for. `all`: the text has everything that toText said of it, so what it leaves out is gone. Problems of the description have to be asked for first: this reads what can be read.
 */
export function fromText(text, { documents = [], had = null, all: whole = false } = {}) {
  const m = SV.parse(text, { docs: shelf(documents, 'text', text) }), { root, items } = read(text), lines = new Map(items.map(x => [x.line, x])), nodes = [], edges = [], flows = [], kinds = {}, uses = [];
  const taken = new Set(['root', SHELF]), was = new Map((had?.nodes || []).map(n => [n.id, n])), extra = n => Object.fromEntries(['description', 'status', 'owner', 'tags', 'evidence', 'confidence', 'ref', 'action'].filter(k => n?.[k] !== undefined).map(k => [k, n[k]]));
  const state = (n, planned) => { const { status, ...more } = extra(n), now = planned ? 'planned' : status === 'planned' ? undefined : status; return now === undefined ? more : { ...more, status: now }; };
  const place = (file, old) => file ? { ref: { ...(old && isFile(old) && old.value === file ? old : {}), type: SV.isWeb(file) ? 'url' : 'file', value: file } } : whole && isFile(old) ? { ref: undefined } : {};
  const free = base => { let id = base; for (let i = 2; taken.has(id); i++) id = `${base}-${i}`; taken.add(id); return id; };
  const def = (id, label, kind, props, about, planned) => { taken.add(id); nodes.push({ id, parent: SHELF, label, kind, ...state(was.get(id), planned), ...(about || !(whole && TYPES.includes(kind)) && was.get(id)?.summary ? { summary: about || was.get(id).summary } : {}), ...(Object.values(props).some(v => v !== undefined) ? { props: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)) } : {}) }); };

  // Types, contracts, looks and icons, and the kinds that it defines itself.
  for (const t of m.types.values()) if (!t.origin) def(t.name, t.name, t.sort, { look: t.look || undefined, fields: t.fields.length ? t.fields.map(f => ({ name: f.name, type: f.type, ...(f.planned && { planned: soon(f.planned) }) })) : undefined, planned: t.planned === true ? undefined : t.planned }, t.about, t.planned);
  for (const c of m.contracts.values()) if (!c.origin && !c.inCode) def(`contract.${c.name}`, c.name, 'contract', { rules: c.rules.length ? c.rules.map(r => ({ name: r.name, sig: r.sig })) : undefined });
  for (const x of root.kids) {
    const r = said(x.text).match(/^(look|icon|shape|use)\s+(.+)$/); if (!r) continue;
    if (r[1] === 'use') uses.push(...list(r[2]).filter(n => !m.carried.has(n))); else if (r[1] === 'shape') kinds[r[2]] = partKind(m.shapes.get(r[2])?.tag || r[2], { shape: rest(x) }); else def(`${r[1]}.${r[2]}`, r[2], r[1], { marks: rest(x) });
  }

  const asked = new Set(root.kids.flatMap(x => list((said(x.text).match(/^use\s+(.+)$/) || [])[1])));
  for (const d of m.carried.values()) {
    const n = carriedNode(d.text, asked.has(d.name)), old = (had?.nodes || []).find(o => o.kind === 'document' && o.label === d.name); def(old?.id ?? free(n.id), n.label, n.kind, { ...n.props, design: m.does?.name === d.name || undefined });
    for (const x of read(d.text).root.kids) { const r = said(x.text).match(/^shape\s+(\S+)$/), s = r && m.shapes.get(r[1]); if (s && s.origin === d.name) kinds[s.name] = partKind(s.tag || s.name, { carried: d.name, drawn: rest(x) }); } // its text says what they are, and a card on the board has to know too
  }

  if (m.does && !m.carried.has(m.does.name)) { const old = (had?.nodes || []).find(o => o.kind === 'document' && o.label === m.does.name); def(old?.id ?? free(`document.${slug(m.does.name)}`), m.does.name, 'document', { sort: 'system', design: true }); } // one that is built in

  if (m.steps.length) def((had?.nodes || []).find(o => o.kind === 'plan')?.id ?? free('plan.steps'), 'Steps of the plan', 'plan', { steps: m.steps.map(name => ({ name })) });

  // Parts. One that had this name keeps its id, first of all where it stands in the same part.
  const ids = new Map(), hadParts = (had?.nodes || []).filter(isPart), mine = [...m.nodes.values()].filter(n => !n.doc), pool = new Map();
  for (const n of hadParts) { if (!pool.has(n.label)) pool.set(n.label, []); pool.get(n.label).push(n); }
  const claim = (n, test) => { if (ids.has(n.name)) return; const all = pool.get(n.label || n.name) || [], i = all.findIndex(o => !taken.has(o.id) && test(o)); if (i < 0) return; ids.set(n.name, all[i].id); taken.add(all[i].id); };
  const byId = test => { for (const n of mine) { const o = was.get(n.name); if (o && !ids.has(n.name) && isPart(o) && !taken.has(n.name) && test(n, o)) { ids.set(n.name, n.name); taken.add(n.name); } } };
  byId((n, o) => (n.label || n.name) === o.label); // "events" may be the id of Events and the name of another
  for (const n of mine) claim(n, o => o.kind === n.kind && (o.parent || null) === (n.parent ? ids.get(n.parent) ?? '?' : null));
  for (const n of mine) claim(n, o => o.kind === n.kind); for (const n of mine) claim(n, () => true);
  byId(() => true);
  for (const n of mine) if (!ids.has(n.name)) ids.set(n.name, free(slug(n.label || n.name)));
  /** what a name in the text leads to: a part here, and what in it, when a whole system stands there */
  const find = name => { const f = SV.find(m, name); if (f.error) return null; let x = m.nodes.get(f.id); while (x.doc) x = m.nodes.get(x.parent); return { id: ids.get(x.name), name: f.id, inner: f.id === x.name ? undefined : f.id.slice(x.name.length + 1) }; };
  for (const n of mine) {
    const q = n.nature || {}, id = ids.get(n.name), dead = q.dead && find(q.dead), like = n.like && find(n.like), props = {
      from: n.from, does: n.does?.map(q => q.name).join(', '), outside: n.outside || undefined, is: n.is && !n.given ? [n.is, ...(n.also || [])].join(', ') : undefined, promise: n.is && !n.given && n.kept ? n.kept.map(k => ({ name: k.name, how: k.how, ...(k.why && { why: k.why }) })) : undefined, state: n.state.length ? n.state.join(', ') : undefined,
      delivers: q.delivers, keeps: q.keeps === null ? 'nothing' : q.keeps, retries: q.retries, works: q.works, lag: q.lag, calledBy: q.calledBy?.join(', '), writtenBy: q.writtenBy?.join(', '), calls: q.calls?.join(', '), limits: q.limits?.map(limit => ({ limit })),
      repeat: q.repeat, failsOneIn: q.fails, deadLetters: dead?.id, like: like?.id, copies: q.copies, each: q.each, takes: n.takes?.join(', '), gives: n.gives?.join(', '), exposes: n.exposes?.join(', '), planned: n.planned === true ? undefined : n.planned || undefined, until: n.until, methods: n.methods?.length ? n.methods.map(x => ({ name: x.name, sig: x.sig })) : undefined };
    for (const k in props) if (props[k] === undefined) delete props[k];
    if (!SV.forms[n.kind] && !m.shapes.has(n.kind)) kinds[n.kind] ??= partKind(n.kind, {});
    nodes.push({ id, ...(n.parent ? { parent: ids.get(n.parent) } : {}), label: n.label || n.name, kind: n.kind, ...(n.note ? { summary: n.note } : {}), ...state(was.get(id), n.planned), ...place(n.file, was.get(id)?.ref), ...(Object.keys(props).length ? { props } : {}) }); if (!nodes.at(-1).ref) delete nodes.at(-1).ref;
  }
  if (nodes.some(n => n.parent === SHELF)) nodes.unshift({ id: SHELF, label: 'Types and contracts', kind: 'shelf', ...extra(was.get(SHELF)), summary: was.get(SHELF)?.summary ?? 'What moves through the system, and what its parts promise' });

  // Groups of types are shelves in that one. What else stands in a group stays there, and what stands in none is sorted once there is a lot of it.
  const shelves = [], by = new Map(nodes.map(n => [n.id, n])), shelfFor = (id, label, more) => { taken.add(id); const o = was.get(id); shelves.push({ id, parent: SHELF, label, kind: 'shelf', ...extra(o), ...(o?.summary ? { summary: o.summary } : {}), ...(more?.length ? { props: { more: more.join(', ') } } : {}) }); return id; };
  for (const name of m.groups) {
    const held = [...m.types.values()].filter(t => t.placed && t.group === name); if (!held.length) continue;
    const id = shelfFor((had?.nodes || []).find(o => isGroup(o) && o.label === name)?.id ?? free(`types.${slug(name)}`), name, held.filter(t => t.origin).map(t => t.name)); for (const t of held) if (!t.origin) by.get(t.name).parent = id;
  }
  for (const n of nodes) if (['contract', 'look', 'icon', 'document'].includes(n.kind)) { const g = was.get(was.get(n.id)?.parent); if (!g || !isGroup(g)) continue; if (!shelves.some(s => s.id === g.id)) shelfFor(g.id, g.label); n.parent = g.id; }
  const loose = nodes.filter(n => n.parent === SHELF && SORTED[n.kind]); if (loose.length > SV.CROWD) for (const n of loose) { const [id, label] = SORTED[n.kind]; if (!shelves.some(s => s.id === id)) shelfFor(id, label); n.parent = id; }
  nodes.splice(1, 0, ...shelves);

  // Lines, each once however many flows run along it, and the flows.
  const keyOf = e => [e.from, e.kind, e.to, e.props?.type, e.props?.fromPart, e.props?.toPart].join('|'), hadEdges = new Map((had?.edges || []).map(e => [keyOf(e), e])), all = new Map(); let count = 0;
  const edge = e => { const k = keyOf(e); if (!all.has(k)) { const o = hadEdges.get(k) || e.kind === 'reference' && hadEdges.get(keyOf({ ...e, kind: 'message' })); let id = o?.id; while (!id) { const x = `line-${++count}`; if (!taken.has(x) && ![...hadEdges.values()].some(y => y.id === x)) id = x; } taken.add(id); all.set(k, id); edges.push({ id, ...e, ...(o?.label ? { label: o.label } : {}) }); } return all.get(k); };
  for (const n of mine) for (const u of n.uses || []) { const t = find(u.name); if (t) edge({ from: ids.get(n.name), to: t.id, kind: 'uses' }); }
  const table = id => m.nodes.get(mine.find(n => ids.get(n.name) === id)?.name)?.act === 'table', moved = m.links.filter(l => l.flows.length).map(l => l.key);
  const line = (s, props = {}, alone = false) => {
    const r = s.match(/^(.+?)\s+(~>|->|<-)\s+(.+?)\s*:\s*(.+)$/); if (!r) return []; const marks = []; let type, by, fresh;
    for (const w of r[4].split(/\s+/)) if (w[0] === '+') marks.push(w.slice(1)); else if (w === 'new') fresh = true; else if (type && w === 'by') by = ''; else if (by === '') by = w; else type = w;
    const right = find(r[3]), back = r[2] === '<-', kind = back ? 'read' : r[2] === '~>' ? 'stream' : 'message';
    return right ? r[1].split(/\s+or\s+/).map(find).filter(Boolean).map((left, i) => {
      const [a, b] = back ? [right, left] : [left, right], p = { ...(i ? { or: true } : { ...(fresh && { new: true }), ...(by && { by }), ...(marks.length && { marks: marks.join(' ') }) }), ...props };
      return { ref: edge({ from: a.id, to: b.id, kind: alone && kind === 'message' && table(a.id) && table(b.id) && !moved.some(k => k === [a.name, kind, b.name, type].join('|')) ? 'reference' : kind, props: { type, ...(a.inner && { fromPart: a.inner }), ...(b.inner && { toPart: b.inner }) } }), ...(Object.keys(p).length ? { props: p } : {}) };
    }) : [];
  };
  const hadFlows = new Map((had?.flows || []).map(f => [f.name, f])), flowIds = new Set();
  for (const x of root.kids) {
    const s = said(x.text); let r = s.match(/^link\s+(.+)$/); if (r && / (~>|->|<-) /.test(s)) { line(r[1], {}, true); continue; }
    if (!(r = s.match(/^flow\s+(.+?)\s+(every|when)\s/))) continue;
    const f = m.flows.find(f => !f.doc && f.name === r[1]); if (!f) continue;
    const label = f.label || f.name, o = hadFlows.get(label) || (had?.flows || []).find(y => y.id === f.name); let id = o?.id ?? slug(label); for (let i = 2; flowIds.has(id); i++) id = `${slug(label)}-${i}`; flowIds.add(id);
    const w = f.when && find((s.match(/\swhen\s+(.+?)\s+gets\s/) || [])[1] ?? ''), props = f.every ? { every: f.every } : { ...(w && { when: w.id, ...(w.inner && { whenPart: w.inner }) }), gets: f.when.type, ...(f.when.nth > 1 && { nth: f.when.nth }), ...(f.when.after && { after: f.when.after }) };
    if (f.planned) props.planned = soon(f.planned); if (f.until) props.until = f.until;
    const steps = x.kids.flatMap(k => line(said(k.text))).map((s, i, a) => { const t = o?.steps?.[i]; return t?.ref === s.ref && t.text ? { ...s, text: t.text } : s; });
    if (steps.length) flows.push({ id, name: label, ...(o?.description ? { description: o.description } : {}), props, steps });
  }
  return { graph: { project: { name: m.name, ...(m.about ? { summary: m.about } : {}) }, nodes, edges, flows }, uses, kinds };
}
