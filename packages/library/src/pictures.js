// Single pieces as SVG text, for lists and menus around a drawing. They need `defs` once in the page and the styles of drawing.css.
import { SV } from './core.js';
export const defs = SV.DEFS;
export const picture = kind => `<svg viewBox="-70 -104 140 158" aria-hidden="true">${SV.form(kind, { pips: SV.kindOf(kind) === 'actor' ? SV.pips([0, 1, 2], [0, 1]) : '' })}</svg>`;
// What a description defines itself: its shapes, icons and looks.
export const pictures = model => [
  ...[...model.shapes.values()].filter(s => s.parts.length && !s.origin).map(s => ({ name: s.name, svg: `<svg viewBox="-60 -104 120 150">${SV.drawShape(s)}</svg>` })),
  ...[...model.icons.values()].filter(l => l.marks.length && !l.origin).slice(0, 24).map(l => ({ name: l.name, svg: `<svg viewBox="-60 -96 120 116">${l.published ? SV.card(l, 66, [0, 0, 0]) : SV.carve(l, 78, 14, false, [0, 0, 0])}</svg>` })),
  ...[...model.looks.values()].filter(l => l.marks.length && !l.origin).map(l => ({ name: l.name, svg: `<svg viewBox="-3 -3 44 34"><g class="g${[...model.types.values()].find(t => t.look === l.name)?.hue ?? 0}">${l.marks.join('')}</g></svg>` }))
];
