// Writes each document as a module of its own, so that a host takes only what it uses, and one page that shows two of them.
import fs from 'node:fs';
import { SV } from '../library/src/core.js';
import { page, write } from '../../tools/bundle.mjs';
import { documents, shelf } from './read.js';
const at = f => new URL(f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8'), $ = id => '$' + id.replace(/\W/g, '_');
const text = t => '`' + t.replace(/[\\`]|\$\{/g, c => '\\' + c) + '`';
const others = d => { // what others made keeps their terms, wherever it is copied to
  const from = [...new Set([...`${d.before}\n${d.text}`.matchAll(/^icon .*\n(?:  (?:as|about): .*\n)*  from: (.+)$/gm)].map(r => r[1]))]; if (!from.length && !d.licences.length) return '';
  return `/*!\n${d.name}: made by others, and still theirs. The MIT licence of this project doesn't cover it.\n${(from.length ? from : [d.text.match(/^about (.+)$/m)[1]]).map(x => '  ' + x).join('\n')}\nThe terms of each are in ICONS.md, beside this project's licences folder.\n${d.licences.map(l => `\n---- ${l} ----\n${read(`licenses/${l}.txt`).trim()}\n`).join('')}*/\n`;
};
fs.rmSync(at('dist'), { recursive: true, force: true });
for (const d of documents) {
  const needs = new Set(['text', 'before'].flatMap(k => [...SV.parse(d[k], { docs: shelf(k) }).deps.keys()])), on = documents.filter(x => needs.has(x.name));
  write(at(`dist/${d.id}.js`), others(d) + on.map(x => `import ${$(x.id)} from './${x.id}.js';\n`).join('')
    + `export default {\n  id: '${d.id}', name: ${JSON.stringify(d.name)}, kind: '${d.kind}', form: '${d.form}',\n  text: ${text(d.text)}${d.changed ? `,\n  before: ${text(d.before)}` : ''}\n};\n// What it is built on. Hand these over with it.\nexport const documents = [${on.map(x => $(x.id)).join(', ')}];\n`);
}
write(at('dist/index.js'), documents.map(d => `import ${$(d.id)} from './${d.id}.js';\n`).join('') + `// All of them, icons included: about 400 KB. Import one by its name to take only what it needs.\nexport const documents = [${documents.map(d => $(d.id)).join(', ')}];\n`);
for (const f of ['ICONS.md', ...fs.readdirSync(at('licenses')).map(f => 'licenses/' + f)]) write(at('dist/' + f), read(f));
write(at('dist/two-models.html'), page(at('pages/two-models.html')));
