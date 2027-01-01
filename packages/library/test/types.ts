// Never run, only checked: how the library is meant to be used, and two ways it is not.
import { mount, parse, compare, check, pictures, picture, defs, nameOf } from '../types/index.js';
import type { MountedModel, Problem } from '../types/index.js';
import chat, { documents } from '../../examples/types/document.js';

const el = document.createElement('div');
const m: MountedModel = mount(el, { text: chat.text, before: chat.before, documents, theme: 'dark', onProblems: (p: Problem[]) => console.log(p[0]?.line), onChange: s => console.log(s.at, s.differs), onOpen: name => name.length });
m.update({ text: 'system A', before: null, comparing: true, place: { at: 'Server' } });
m.update({ step: 'Web shop', hideRest: true }); m.update({ step: m.state.step === null ? 0 : null }); const plan: string[] = m.state.steps;
m.update({ documents: new Set(['library B']) });
const up: boolean = m.up(); m.fit(); m.destroy();
const parts: string[] = [...parse('system A', { documents: ['library B'] }).nodes.keys(), ...compare('', '').changes.map(c => c.sub), ...check('').notices.map(n => n.message), ...pictures(m.model).map(p => p.svg), picture('server'), defs, nameOf('').name];
// @ts-expect-error a description is needed
mount(el, {});
// @ts-expect-error no such theme
m.update({ theme: 'blue' });
export { up, parts, plan };
