// What System models brings to Blueprint: its kinds as vocabularies, its reading of what holds between parts as checks, its
// simulation as walks that can be played, and a few more things to ask and do. Nothing here knows Blueprint's code: a pack
// is a plain object, and Blueprint says what goes into one.
import { SV } from '../../library/src/core.js';
import { check as checkText } from '../../library/src/parse.js';
import { shelf } from '../../library/src/documents.js';
import { read, write } from '../../artifact/src/lines.js';
import { rename } from '../../artifact/src/names.js';
import { DEFS, SHELF, carriedNode, fromText, isGroup, isPart, toText } from './graph.js';
import { NAMELESS, STALE, lost, print, told } from './typing.js';
import { layerOf, partKind, vocabulary } from './vocabulary.js';

const OWN = 'vocab.own.json', cut = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;

export function systemPack(documents) {
  const layers = vocabulary(documents), libraries = new Map(documents.map(t => SV.docName(t)).filter(d => d.kind === 'library').map(d => [layerOf(d.name), d.name]));
  const docs = text => shelf(documents, 'text', text);
  /** a graph with what a description also needs to know: the libraries it uses and the kinds of its own */
  const full = ({ graph, vocab }) => ({ ...graph, uses: (graph.vocabulary || []).map(v => libraries.get(v)).filter(Boolean), kinds: Object.fromEntries(Object.entries(vocab.kinds).filter(([k]) => vocab.origin.kinds[k] === OWN)) });

  /** what a type, contract, look or icon is called where it is used */
  const wordOf = n => n.id.replace(/^(contract|look|icon)\./, '');

  function check(input) {
    const graph = full(input), { text, at } = toText(graph, { ids: true }), { problems, notices } = checkText(text, { documents }), by = new Set(graph.nodes.map(n => n.id)), out = [];
    const about = id => by.has(id) ? { nodeId: id } : (e => e ? { nodeId: e.from } : {})(graph.edges.find(e => e.id === id));
    for (const p of problems) out.push({ severity: 'error', code: 'system-model', path: at[p.line - 1] ?? '', message: p.message, ...about(at[p.line - 1]) });
    for (const n of notices) out.push({ severity: 'warning', code: 'worth-a-look', path: n.at ?? '', message: n.message, ...(n.at ? about(n.at.split('/')[0]) : {}) });
    for (const e of graph.edges) for (const end of [e.from, e.to]) { const n = graph.nodes.find(x => x.id === end); if (n && !isPart(n)) out.push({ severity: 'error', code: 'not-a-part', path: e.id, message: `${n.label} is a ${n.kind}, and lines go between parts. What a line carries stands in its prop "type"`, nodeId: n.id }); }
    for (const n of graph.nodes) if (DEFS.includes(n.kind) && !['document', 'plan'].includes(n.kind) && n.label !== wordOf(n)) out.push({ severity: 'error', code: 'type-name', path: n.id, message: `${wordOf(n)} can't be shown as ${n.label}, because whatever uses it names it ${wordOf(n)}. The command rename changes it everywhere`, nodeId: n.id });
    return out;
  }

  /** Runs the model without drawing it, and hears of everything that moves. `only`: this clock and no other, and it ticks once */
  function run(input, seconds, only) {
    const graph = full(input), { text } = toText(graph, { ids: true }), m = SV.parse(text, { docs: docs(text) }); if (m.errors.length) return null;
    if (only) for (const f of m.flows) if (f.every && f.name !== only) f.every = 0;
    const sim = new SV.Sim(m); let ticked = false; if (only) sim.tick = f => { if (!ticked && f.steps.length) sim.start(f, {}); ticked = true; };
    const log = [], fly = sim.fly.bind(sim), hit = sim.hit.bind(sim), edges = new Map();
    for (const e of graph.edges) edges.set([e.from, e.kind, e.to, e.props?.type].join('|'), e.id);
    // The model has a line end at the innermost first part. The graph's edge may end at what is around it.
    const up = x => SV.up(m, x), idOf = l => edges.get(l.key) ?? up(l.from).flatMap(a => up(l.to).map(b => edges.get([a, l.kind, b, l.type].join('|')))).find(Boolean);
    sim.fly = (link, x, more, land) => { log.push({ t: sim.t, id: idOf(link), type: link.type, n: x.id, ...more }); fly(link, x, more, land); };
    sim.hit = (node, hue, said) => { if (said) log.push({ t: sim.t, said, node }); hit(node, hue, said); };
    for (let i = 0; i < seconds * 20 && !(ticked && !sim.q.length && !sim.tokens.length); i++) sim.step(.05);
    return { m, sim, log, graph };
  }

  const SAID = { Failed: 'fails', Lost: 'and it is lost', Twice: 'has it twice now', 'Seen it': 'has seen it before, so nothing happens', Wakes: 'wakes up' };
  /** One run from each clock, with everything it sets off, for the player on the board. */
  function simulate(input, from) {
    const out = [];
    for (const f of input.graph.flows || []) {
      if (!f.props?.every || from && f.id !== from) continue;
      const r = run(input, 60, f.id); if (!r) return []; const steps = [], L = n => SV.label(r.m, n);
      for (const e of r.log) { if (e.said) { const last = steps[steps.length - 1]; if (last) last.text = [last.text, `${L(e.node)} ${SAID[e.said] ?? e.said}`].filter(Boolean).join('. '); } else if (e.id) steps.push({ ref: e.id, text: `${e.type} ${e.n}${e.again ? ', once more' : ''}${e.dead ? ', given up on' : ''}` }); }
      if (steps.map(s => s.ref).join() !== f.steps.map(s => s.ref).join()) out.push({ id: `run.${f.id}`, name: `Run: ${f.name}`, description: 'with everything it sets off', steps: steps.slice(0, 60) });
    }
    return out;
  }

  const TALE = { failed: 'failed', recovered: 'worked on another try', dead: 'given up on, sent to dead letters', lost: 'lost', twice: 'came twice', seen: 'came twice and did no harm', waited: 'waited in line', old: 'read old data', stale: 'took in old data', skipped: 'left out, because too much was waiting for the drawing to keep' };
  const string = { type: 'string' };
  return {
    name: '@system-models/base', description: 'Systems of parts that send each other typed things.', layers, check, simulate,
    queries: {
      text: { description: 'the whole system as a description, which is shorter than the graph. For reading, or to give to the command describe', run: input => toText(full(input)).text },
      design: { description: 'for a system that carries out a design: each part of the design, what does it here, and what of it was lost', run(input) {
        const text = toText(full(input)).text, m = SV.parse(text, { docs: docs(text) }); if (!m.design) return 'It names no design. Bring one in with the command bring and design: true.';
        const SAY = { missing: 'nothing does it', around: 'nothing by name', inside: 'by its parts', later: 'not built yet', notyet: 'not built yet, in the design either' };
        return [`How it does ${m.design.name}:`, ...SV.designList(m).map(x => `${SV.label(m.design.model, x.name)}: ${x.by.length ? `by ${x.by.map(n => SV.label(m, n)).join(', ')}${x.how === 'later' ? ', not built yet' : ''}` : SAY[x.how]}${x.lost.length ? `. Lost: ${x.lost.join('; ')}` : ''}${x.other.length ? `. Different: ${x.other.join('; ')}` : ''}`)].join('\n');
      } },
      run: { args: '[seconds]', description: 'acts it out and says what each part went through: what failed, was lost, came twice or waited', run(input, [seconds = '120']) {
        const r = run(input, Math.max(5, Math.min(600, +seconds || 120))); if (!r) return 'It has problems, so it can\'t be acted out. Ask for issues.';
        const left = r.sim.left(), lines = [...r.m.nodes.values()].filter(n => r.sim.got[n.name] || r.sim.tale[n.name]).map(n => `${SV.label(r.m, n.name)}: took in ${r.sim.got[n.name] || 0}${Object.entries(r.sim.tale[n.name] || {}).map(([k, v]) => `, ${v} ${TALE[k] ?? k}`).join('')}${left[n.name] ? `, ${left[n.name]} still waiting when the time was up` : ''}`);
        return [`After ${Math.round(r.sim.t)} seconds of the drawing. The odds are the drawing's own, not a forecast.`, ...lines].join('\n');
      } },
    },
    commands: {
      describe: {
        description: 'Write the whole system as a description in the text format of System models, or replace it with another. What is still there keeps its identity and history. Best for a new system. For a change to a part of it use edit.',
        input: { type: 'object', required: ['text'], properties: { text: { ...string, description: 'It starts with "system <name>". artifact_guide explains it' }, was: { ...string, description: 'Only for the editor in the viewer. Leave it out' } } },
        inView: true, // Text, where people type. `was` stands for the text they started from, so that nobody writes over what somebody else has just changed
        run(input, { text, was }) {
          if (was !== undefined && print(toText(full(input)).text) !== was) throw new Error(`${STALE}, so nothing was written over`);
          if (!/^(system|library)[ \t]+\S/m.test(text)) throw new Error(NAMELESS);
          if (SV.docName(text).kind === 'library') throw new Error('this is a library. A document here is a system, and starts with "system"');
          const { problems } = checkText(text, { documents }), lines = text.split('\n');
          if (problems.length) throw new Error(`${problems.length === 1 ? 'one line' : `${problems.length} lines`} can't be read, so nothing was changed:\n${problems.slice(0, 12).map(p => `- line ${p.line} ${JSON.stringify(cut((lines[p.line - 1] || '').trim(), 70))}: ${p.message}`).join('\n')}`);
          const r = fromText(text, { documents, had: input.graph, all: was !== undefined }), { comments } = lost(text, toText({ ...r.graph, uses: r.uses, kinds: r.kinds }).text);
          return { graph: { ...input.graph, ...r.graph, vocabulary: ['@system-models/base', ...r.uses.map(layerOf)] }, kinds: r.kinds, ...(comments.length && { remarks: [`What is stored is a graph, and there ${told({ comments, otherwise: [] })}. Words that should stay go into a note or an about.`] }) };
        },
      },
      bring: {
        description: 'Put a copy of another document in this one, such as a library of types that several systems use, or bring the copy that is here up to date. Send its whole text as a description. With use, what a library holds can be used here as if it were described here. Whoever can read this document can read the copy, and it doesn\'t follow the other by itself.',
        input: { type: 'object', required: ['text'], properties: { text: { ...string, description: 'It starts with "library <name>" or "system <name>"' }, use: { type: 'boolean', description: 'For a library. Yes unless you say no' }, design: { type: 'boolean', description: 'For a system that is the design this one carries out. Then the prop does of a part names the parts of the design that it does' } } },
        run(input, { text, use = true, design = false }) {
          const { kind, name } = SV.docName(text); if (!/^(system|library)[ \t]+\S/m.test(text)) throw new Error('the text needs the line that names it, such as "library Shared types"');
          const { nodes } = input.graph, node = carriedNode(text, use && kind === 'library'), old = nodes.find(n => n.kind === 'document' && n.label === name), id = old?.id ?? node.id;
          if (!old && nodes.some(n => n.id === id)) throw new Error(`something here has the id ${id} already`);
          const put = { ...old, ...node, props: { ...node.props, ...(old?.props?.design || design && kind === 'system' ? { design: true } : {}) }, id, parent: SHELF }, shelf = nodes.some(n => n.id === SHELF) ? [] : [{ id: SHELF, label: 'Types and contracts', kind: 'shelf', summary: 'What moves through the system, and what its parts promise' }];
          // What it holds goes from here: two descriptions of one thing would be in each other's way.
          const held = SV.parse(text, { docs: docs(text) }), same = new Set(nodes.filter(n => n !== old && ['entity', 'message', 'event'].includes(n.kind) && node.props.used && held.types.has(n.id) && SV.sameType(held.types.get(n.id), { sort: n.kind, fields: n.props?.fields || [] })).map(n => n.id));
          const left = Object.fromEntries(Object.entries(full(input).kinds).filter(([, d]) => d.traits?.carried !== name));
          const graph = { ...input.graph, nodes: [...shelf, ...(old ? nodes.map(n => n === old ? put : n) : [...nodes, put])].filter(n => !same.has(n.id)) }, back = toText({ ...full({ ...input, graph }), kinds: left }).text, { problems } = checkText(back, { documents });
          if (problems.length) throw new Error(`it doesn't fit, so nothing was changed:\n${problems.slice(0, 12).map(p => `- ${p.message}`).join('\n')}`);
          const r = fromText(back, { documents, had: graph }); return { graph: { ...graph, ...r.graph, vocabulary: input.graph.vocabulary }, kinds: { ...left, ...r.kinds } };
        },
      },
      group: {
        description: 'Put types into a group, so that a lot of them stays readable on the board, in the data model and in lists. A type keeps its name and everything that uses it. Without a name they go out of their groups. Without anything, the types that are in no group are sorted by what they are, if there are many.',
        input: { type: 'object', properties: { name: { ...string, maxLength: 80, description: 'The group, made if it isn\'t there yet' }, types: { type: 'array', maxItems: 500, items: string } } },
        run(input, { name = '', types = [] }) {
          const known = SV.parse(toText(full(input)).text, { docs: docs(toText(full(input)).text) }).types, no = types.filter(t => !known.has(t)), label = name.replace(/[\s:]+/g, ' ').trim(); if (no.length) throw new Error(`no type called ${no.join(', ')}`); if (label && !types.length) throw new Error('say which types go into it');
          let { nodes } = input.graph; const into = new Set(types), g = label && nodes.find(n => isGroup(n) && n.label === label), id = g ? g.id : 'types.new-group', own = new Set(nodes.filter(n => ['entity', 'message', 'event'].includes(n.kind)).map(n => n.id)), more = types.filter(t => !own.has(t));
          nodes = [...nodes, ...(label && !g ? [{ id, parent: SHELF, label, kind: 'shelf' }] : [])].map(n => into.has(n.id) && own.has(n.id) ? { ...n, parent: label ? id : SHELF } : isGroup(n) ? { ...n, props: { ...n.props, more: [...(n.props?.more || '').split(',').map(s => s.trim()).filter(t => t && !into.has(t)), ...(n.id === id ? more : [])].join(', ') } } : n);
          const graph = { ...input.graph, nodes }, r = fromText(toText(full({ ...input, graph })).text, { documents, had: { ...graph, nodes: nodes.filter(n => n.id !== 'types.new-group') } });
          return { graph: { ...graph, ...r.graph, vocabulary: graph.vocabulary }, kinds: r.kinds };
        },
      },
      rename: {
        description: 'Give a type, a contract, a look or a kind of part another name everywhere it is used. A part or a flow is renamed with edit, by its label.',
        input: { type: 'object', required: ['from', 'to'], properties: { from: { ...string, minLength: 1 }, to: { ...string, minLength: 1, maxLength: 80 }, what: { ...string, enum: ['type', 'contract', 'look', 'kind'], description: 'Only needed when the name means more than one of these' } } },
        run(input, { from, to, what }) {
          const { root, items } = read(toText(full(input)).text), all = what ? [what] : ['type', 'contract', 'look', 'kind'], tried = all.map(w => [w, rename(items, from, to, w)]), good = tried.filter(([, r]) => !r.why), taken = tried.find(([, r]) => r.why === 'taken');
          if (good.length > 1) throw new Error(`${from} is the name of more than one thing. Say which in "what": ${good.map(g => g[0]).join(' or ')}`);
          if (!good.length) throw new Error(taken ? `there is already a ${taken[0]} called ${to}` : `no type, contract, look or kind described here is called ${from}`);
          const [[sort, r]] = good; r.texts.forEach((text, node) => { node.text = text; }); const text = write(root), { problems } = checkText(text, { documents });
          if (problems.length) throw new Error(`${to} can't be its name, so nothing was changed: ${problems[0].message}`);
          // The graph as it would be had it always been called that, so that everything keeps its id. A type goes by its name, so its own id is the new name.
          const { graph } = input, is = n => sort === 'type' ? n.id === from && ['entity', 'message', 'event'].includes(n.kind) : DEFS.includes(n.kind) && n.label === from && (sort === 'contract' ? n.kind === 'contract' : ['look', 'icon'].includes(n.kind));
          const had = { ...graph, nodes: graph.nodes.map(n => sort === 'kind' ? n.kind === from ? { ...n, kind: to } : n : is(n) ? { ...n, id: n.id.slice(0, n.id.length - from.length) + to, label: to } : n), edges: graph.edges.map(e => sort === 'type' && e.props?.type === from ? { ...e, props: { ...e.props, type: to } } : e) };
          const next = fromText(text, { documents, had }); return { graph: { ...graph, ...next.graph, vocabulary: graph.vocabulary }, kinds: next.kinds };
        },
      },
      kind: {
        description: 'Define a kind of part for this system, or change it: how it looks in 3D, what it is like and how it behaves. Then use it as the kind of a node. Without lines the word gets a plain block. The lines are those of a shape in artifact_guide, such as "like: queue", "tag: SQS", "box 70 30 6", "keeps: 14 days".',
        input: { type: 'object', required: ['name'], properties: { name: { ...string, minLength: 1, maxLength: 40 }, lines: { ...string, description: 'One a line' } } },
        run(input, { name, lines = '' }) {
          if (!/^[a-z]\w*$/.test(name)) throw new Error('a kind is named with one word that starts with a small letter');
          const kinds = full(input).kinds, tag = (lines.match(/^\s*tag:\s*(.+)$/m) || [])[1];
          return { graph: input.graph, kinds: { ...kinds, [name]: partKind(tag || name, lines.trim() ? { shape: lines.replace(/^\n+|\s+$/g, '') } : {}) } };
        },
      },
    },
  };
}
export { toText };
