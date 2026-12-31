// Every document as it stands in systems/ and libraries/, in the order of catalog.json. A change is two files: NAME.before.txt and NAME.after.txt.
import fs from 'node:fs';
import { SV } from '../library/src/core.js';
const file = f => { const u = new URL(f, import.meta.url); return fs.existsSync(u) ? fs.readFileSync(u, 'utf8') : null; };
export const documents = JSON.parse(file('catalog.json')).map(({ id, form = 'files', licences = [] }) => {
  const now = file(`systems/${id}.txt`) ?? file(`systems/${id}.after.txt`) ?? file(`libraries/${id}.txt`), was = file(`systems/${id}.before.txt`);
  if (now === null) throw new Error(`catalog.json names ${id}, but there is no such file`);
  return { id, ...SV.docName(now), form, text: now, before: was ?? now, changed: was !== null, licences };
});
export const shelf = (side = 'text') => new Map(documents.map(d => [d.name, { kind: d.kind, text: d[side] }]));
