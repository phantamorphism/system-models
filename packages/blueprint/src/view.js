// What System models draws in the browser, inside Blueprint's viewer: the system in 3D, and as text. Both read the graph by
// way of its description, and what stands in the drawing goes by the ids of the graph. So whoever steps into a part here is
// in the same part on the board. build.js puts the platform libraries in front of this as PLATFORMS.
import { mount } from 'system-models';
import { SV } from '../../library/src/core.js';
import drawing from '../../library/src/drawing.css';
import { shelf } from '../../library/src/documents.js';
import { check } from '../../library/src/parse.js';
import { editor } from './editor.js';
import { DEFS, fromText, isPart, toText } from './graph.js';
import { NAMELESS } from './typing.js';
import { layerOf } from './vocabulary.js';

const NAMES = new Map(PLATFORMS.map(t => SV.docName(t)).filter(d => d.kind === 'library').map(d => [layerOf(d.name), d.name])), OWN = 'vocab.own.json';
const full = ({ graph, vocab }) => ({ ...graph, uses: (graph.vocabulary || []).map(v => NAMES.get(v)).filter(Boolean), kinds: Object.fromEntries(Object.entries(vocab.kinds).filter(([k]) => vocab.origin.kinds[k] === OWN)) });
const texts = new WeakMap(), textOf = v => { if (!texts.has(v.graph)) texts.set(v.graph, toText(full(v), { ids: true }).text); return texts.get(v.graph); };

blueprint.view({
  id: '3d', label: '3D',
  mount(element, first, api) {
    element.style.setProperty('--foot', 'var(--room, 0px)'); // what artifacts lays over the lower end of the page
    let now = first, model = null, quiet = true;
    const find = id => now.graph.nodes.find(n => n.id === id) ?? now.before?.graph.nodes.find(n => n.id === id);
    /** the drawing knows parts and types. What is inside the shelf of types is shown at the top */
    const placeOf = ({ focus, selected }) => { const s = selected && find(selected), f = focus !== 'root' && find(focus); return s && isPart(s) ? { node: s.id, ...(f && isPart(f) && { at: f.id }) } : s && ['entity', 'message', 'event'].includes(s.kind) ? { type: s.id } : f && isPart(f) ? { at: f.id } : {}; };
    const typed = t => find(t) ? t : now.graph.nodes.find(n => n.kind === 'document' && n.label === model?.model.types.get(t)?.origin)?.id; // one from a document that travels here
    const outer = name => name && (find(name) ? name : name.split('/')[0]); // inside a system that stands in a part, that part is what the graph knows
    model = mount(element, {
      text: textOf(first), before: first.before && textOf(first.before), comparing: !!first.before, documents: PLATFORMS, theme: first.theme, scroll: 'drawing', controls: 'play', place: placeOf(first.place),
      onChange(s) { if (!quiet) api.moved({ focus: outer(s.at) ?? 'root', selected: outer(s.node) ?? (s.type && typed(s.type)) ?? null }); },
    });
    quiet = false;
    const light = ({ ids, color }) => model.light(model.state.data ? ids : ids.flatMap(id => { const n = find(id), e = now.graph.edges.find(x => x.id === id); return n ? isPart(n) ? [id] : now.graph.edges.filter(x => x.props?.type === id).flatMap(x => [x.from, x.to]) : e ? [e.from, e.to] : []; }), color);
    return {
      update(next) {
        const was = now; now = next; const begins = next.before && !was.before, ends = !next.before && was.before;
        if (next.graph !== was.graph || next.before !== was.before || next.theme !== was.theme) model.update({ text: textOf(next), before: next.before && textOf(next.before), theme: next.theme, ...((begins || ends) && { comparing: !!next.before }), ...(begins && { place: { data: model.state.data } }) });
        if (next.changed) light(next.changed);
      },
      end() { model.destroy(); },
    };
  },
});

// The same as text, to type and paste in. What makes it a graph is the command describe, as for an agent.
const LIBRARY = 'this is a library. A document here is a system, and starts with "system"', editors = new WeakMap();
blueprint.view({
  id: 'text', label: 'Text',
  mount(element, first, api) {
    if (!editors.has(api)) {
      let graph = first.graph;
      const it = editor(api, {
        stored(now) { graph = now.graph; return toText(full(now)).text; },
        check(text) {
          if (!/^(system|library)[ \t]+\S/m.test(text)) return { problems: [{ line: 1, message: NAMELESS }], stored: null }; if (SV.docName(text).kind === 'library') return { problems: [{ line: 1, message: LIBRARY }], stored: null };
          const { problems } = check(text, { documents: PLATFORMS }); if (problems.length) return { problems, stored: null };
          const r = fromText(text, { documents: PLATFORMS, had: graph, all: true }); return { problems, stored: toText({ ...r.graph, uses: r.uses, kinds: r.kinds }).text };
        },
      });
      editors.set(api, it);
    }
    const it = editors.get(api); it.mount(element, first); return it;
  },
});

// The cards on the board show each kind as it stands in the drawing: its own shape, the library's, or one of the built-in bodies.
const CSS = drawing.replace(/:root,:host\{/, 'svg{').replace(/@media\(prefers-color-scheme:dark\)\{:root[\s\S]*?\}\}/, '').replace(/:root\[data-theme=dark\],:host\(\[data-theme=dark\]\)\{/, 'svg[data-theme=dark]{');
const drawn = new Map();
blueprint.look((kind, vocab, theme) => {
  const d = vocab.kinds[kind]; if (DEFS.includes(kind) || kind === 'shelf' || !d) return;
  const own = vocab.origin.kinds[kind] === OWN ? d.traits?.shape || d.traits?.drawn || '' : '', key = [theme, kind, d.traits?.library, own].join('|');
  if (!drawn.has(key)) {
    const text = `system Kinds\n${d.traits?.library ? `use ${d.traits.library}\n` : ''}${own ? `shape ${kind}\n${own.split('\n').map(l => `  ${l}`).join('\n')}\n` : ''}${SV.CODE.includes(kind) ? 'process Host\n  ' : ''}${kind} It\n`;
    const m = SV.parse(text, { docs: shelf(PLATFORMS, 'text', text) });
    drawn.set(key, m.nodes.has('It') ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-80 -104 160 160" data-theme="${theme}"><style>${CSS}</style>${SV.DEFS}${SV.formOf(m, 'It', '')}</svg>` : undefined);
  }
  return drawn.get(key);
});
