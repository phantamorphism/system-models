// Reading and checking, for a server, a worker or a test. Nothing here needs a browser.
import { SV } from './sv.js';
import './model.js';
import './plan.js';
import './groups.js';
import './forms.js';
import './icons.js';
import './nature.js';
import './shapes.js';
import './imports.js';
import './design.js';
import './code.js';
import './place.js';
import { shelf } from './documents.js';

export const parse = (text, { documents } = {}) => SV.parse(text, { docs: shelf(documents, 'text', text) });
export const compare = (before, after, { documents } = {}) => SV.diff(before, after, shelf(documents, 'before', before), shelf(documents, 'text', after));
export const check = (text, { documents } = {}) => { // plain data, ready to send somewhere
  const m = parse(text, { documents });
  return { name: m.name, kind: m.kind, problems: m.errors.map(e => ({ line: e.line, message: e.msg })), notices: m.notices.map(n => ({ message: n.msg, at: n.at || null })) };
};
export const nameOf = text => SV.docName(text);
export const readSvg = text => SV.readSvg(text);
export const iconText = (name, marks, from) => SV.iconText(name, marks, from);
export const isTaken = word => !!SV.forms[word] || SV.RESERVED.includes(word); // words a new shape can't be called
