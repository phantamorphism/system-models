import { SV } from './sv.js';
import './imports.js';
// The documents a description can name, by the name on their first line. Each is a text, or { text, before } when it has changed too.
// `own` is the one being read, which others may refer to.
export const shelf = (documents, which = 'text', own) => {
  const all = new Map(), put = text => { const n = SV.docName(text); if (!all.has(n.name)) all.set(n.name, { kind: n.kind, text }); };
  if (own !== undefined) put(own);
  for (const d of documents || []) put(typeof d === 'string' ? d : which === 'before' && typeof d.before === 'string' ? d.before : d.text);
  return all;
};
