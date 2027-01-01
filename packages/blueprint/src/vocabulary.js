// The kinds a system is made of, as a vocabulary of Blueprint. What a part can say about itself is the same for every kind
// of part, so a queue of AWS and a plain server differ in how they look and behave, not in what one can write about them.
import { SV } from '../../library/src/core.js';

const text = label => ({ type: 'string', label }), number = label => ({ type: 'number', label }), yes = label => ({ type: 'boolean', label });
// Text that names types, or contracts, says so. Then Blueprint can answer what depends on a type, and draw how types hang together.
const TYPES = ['entity', 'message', 'event'], types = label => ({ ...text(label), names: TYPES });
const rows = (item, typed) => ({ type: 'list', item: Object.fromEntries(item.map(k => [k, { type: 'string', required: true, ...(k === typed && { names: TYPES }) }])) });
export const PART = {
  state: text('holds'), is: { ...text('keeps the contract'), names: ['contract'] }, promise: { type: 'list', item: { name: { type: 'string', required: true }, how: { type: 'string', required: true }, why: { type: 'string' } } }, copies: number('copies'), each: types('one for each'),
  delivers: { type: 'enum', values: ['at least once', 'at most once', 'exactly once', 'about once'], label: 'delivers' }, keeps: text('keeps what nobody has taken for'), retries: number('tries again'), works: number('works on, at a time'), lag: number('reads lag by, in seconds'),
  repeat: yes('safe to repeat'), failsOneIn: number('fails, one in'), deadLetters: { type: 'node', label: 'dead letters go to' }, like: { type: 'node', label: 'works like' }, calledBy: text('called by'), writtenBy: text('written by'), calls: text('calls'), limits: rows(['limit']),
  takes: types('takes'), gives: types('gives'), exposes: types('exposes'), methods: rows(['name', 'sig'], 'sig'), outside: yes('outside'), from: text('described in'), does: text('does, in the design'), planned: text('not built yet'), until: text('goes away with'),
};
// One line icon for all, for the lists where there is no room for the drawing.
const CUBE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9"/></svg>';
const SHEET = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M5 4h14v16H5zM5 9h14M9 9v11"/></svg>';
export const partKind = (label, traits, color = '#64748b') => ({ label, color, icon: CUBE, container: true, props: PART, display: { chips: ['is', 'copies', 'each', 'delivers'] }, traits });

const fields = { look: text('drawn as'), fields: { type: 'list', item: { ...rows(['name', 'type'], 'type').item, planned: text('not built yet') } }, planned: text('not built yet') }, shown = { list: { prop: 'fields', columns: ['name', 'type'], planned: 'planned' } };
const line = (label, color, style) => ({ label, color, props: { type: { ...types('carries'), required: true }, fromPart: text('from inside'), toPart: text('to inside') }, display: { label: [{ prop: 'type' }], style } });
const base = {
  name: '@system-models/base', description: 'Parts of a system, the types that move between them, contracts, looks, lines and flows.',
  kinds: {
    ...Object.fromEntries(Object.keys(SV.forms).filter(k => !['shelf', 'exhibit', 'sample', 'plinth'].includes(k)).map(k => [k, partKind(k, {}, SV.CODE.includes(k) ? '#7c3aed' : ['actor', 'person'].includes(k) ? '#0f766e' : ['database', 'table', 'bucket', 'files'].includes(k) ? '#15803d' : ['queue', 'topic'].includes(k) ? '#b45309' : undefined)])),
    shelf: { label: 'Types', color: '#475569', icon: SHEET, container: true, props: { more: types('and, from documents it carries') } },
    entity: { label: 'Entity', color: '#1d4ed8', icon: SHEET, props: fields, display: shown }, message: { label: 'Message', color: '#6d28d9', icon: SHEET, props: fields, display: shown }, event: { label: 'Event', color: '#be185d', icon: SHEET, props: fields, display: shown },
    contract: { label: 'Contract', color: '#334155', icon: SHEET, props: { rules: rows(['name', 'sig'], 'sig') }, display: { list: { prop: 'rules', columns: ['name', 'sig'] } } },
    document: { label: 'Document it carries', color: '#475569', icon: SHEET, props: { sort: { type: 'enum', values: ['library', 'system'], label: 'is a' }, used: yes('its types are used here'), design: yes('the design this system carries out'), text: text('what it says') } },
    plan: { label: 'Steps of the plan', color: '#475569', icon: SHEET, props: { steps: { ...rows(['name']), required: true } }, display: { list: { prop: 'steps', columns: ['name'] } } },
    look: { label: 'Look', color: '#64748b', icon: SHEET, props: { marks: { ...text('marks'), required: true } } }, icon: { label: 'Icon', color: '#64748b', icon: SHEET, props: { marks: { ...text('marks'), required: true } } },
  },
  edgeKinds: { message: line('sends', '#2563eb', { line: 'solid', width: 2 }), stream: line('streams', '#0891b2', { line: 'solid', width: 4 }), read: line('reads', '#15803d', { line: 'dotted', width: 2 }), reference: line('refers to', '#64748b', { line: 'dashed', width: 2 }), uses: { label: 'uses', color: '#475569', display: { style: { line: 'dashed', arrow: 'open' } } } },
  flow: { branches: true, alternative: 'or', label: [{ prop: 'every', prefix: 'every ', suffix: ' s' }, { prop: 'when', prefix: 'when ' }, { prop: 'whenPart', prefix: '/' }, { prop: 'gets', prefix: ' gets ' }, { prop: 'nth', prefix: ', 1 in ' }, { prop: 'after', prefix: ', after ', suffix: ' s' }, { prop: 'planned', prefix: ', planned: ' }, { prop: 'until', prefix: ', until ' }],
    props: { every: number('starts every, in seconds'), when: { type: 'node', label: 'starts when' }, whenPart: text('inside it'), gets: types('gets'), nth: number('one in'), after: number('after, in seconds'), planned: text('not built yet'), until: text('goes away with') }, stepProps: { or: yes('instead of the one before'), new: yes('a new one'), marks: text('marked with'), by: text('by the operation') } },
};

const COLORS = { AWS: '#c2410c', Cloudflare: '#d97706', 'Google Cloud': '#1d4ed8', Kubernetes: '#2563eb', Databases: '#15803d', Cell: '#0f766e' };
export const layerOf = name => `@system-models/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
/** The vocabulary, with a layer for each library. `documents` are their texts */
export function vocabulary(documents) {
  const docs = new Map(documents.map(t => { const n = SV.docName(t); return [n.name, { kind: n.kind, text: t }]; }));
  return [base, ...[...docs].filter(([, d]) => d.kind === 'library').map(([name, d]) => {
    const m = SV.parse(d.text, { docs });
    return { name: layerOf(name), description: `${name}. ${m.about}`.trim(), extends: [base.name], kinds: Object.fromEntries([...m.shapes.values()].filter(s => !s.origin).map(s => [s.name, partKind(s.tag || s.name, { library: name }, COLORS[name])])) };
  })];
}
