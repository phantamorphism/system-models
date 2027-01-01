// Writes the type as two modules: core.js, which needs nothing, and index.js, which hands it what "artifacts/type" exports.
// The platform libraries are in there once. They go into the script for the browser when the server starts.
import fs from 'node:fs';
import { documents } from '../examples/read.js';
import { bundle, write } from '../../tools/bundle.mjs';
const at = f => new URL(f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8');

const PLATFORMS = ['cloudflare', 'aws', 'gcloud', 'kubernetes', 'databases', 'cell'];
const ships = documents.filter(d => PLATFORMS.includes(d.id) || d.id.endsWith('-icons'));
// The terms of the icons stand at the start of the examples' own modules. They go wherever the icons go.
const terms = ships.map(d => (read(`../examples/dist/${d.id}.js`).match(/^\/\*![\s\S]*?\*\/\n/) || [''])[0]).join('') + `/*!\nICONS.md, named above:\n\n${read('../examples/ICONS.md').replace(/\*\//g, '* /').trim()}\n*/\n`;

// ---- The guide: what is particular here, then FORMAT.md without what only makes sense in this repository ----
let format = read('../../FORMAT.md');
const drop = (from, to = '') => { const next = format.replace(from, to); if (next === format) throw new Error(`FORMAT.md has changed: ${from} finds nothing. Look at what the guide should leave out, in build.js`); format = next; };
drop(/^# How a system is described\n\n/, '## The format\n\n');
drop(/ An agent can write or edit it; the page draws[^\n]*\nExamples:[^\n]*\n/, '\n');
drop(/^  - `tools\/read-code\.cjs[^\n]*\n/m);
drop(/`node tools\/icons\.cjs[^\n]*\n/, 'Write its paths as marks on the card.\n');
drop(/^- A change is two descriptions, before and after[^\n]*\n/m);
drop(/ \(sources and terms in ICONS\.md\)/); drop(/ Open a library on the page to see its words\./, ' Their words are listed at the end.');
drop(/^- Documents refer to each other by the name on their first line\.[\s\S]*?(?=^- A document can carry another one)/m, `- \`use AWS\` near the top brings in everything a library holds. The same name from two places with different meanings is an error, never a silent pick.
- A description can name the libraries that come with it, and the documents that it carries a copy of:\n`);
drop(/^- A document can carry another one with it, [^\n]*\n/m);
drop(/^  - It is a copy\. It doesn't follow[^\n]*\n/m, '  - It is a copy, and doesn\'t follow the other document by itself. \`artifact_systemmodel_bring\` puts one in and brings it up to date.\n  - \`outside\` parts let a system be drawn on its own. They fall away when it stands in another with \`from:\`, and lines to its inner parts read \`Payment provider/Payment record\`.\n');
drop(/^  - What changed says what a swap does[^\n]*\n/m); drop(/ What changed says which of those are new\./);
drop(/^\nCode: in `packages[\s\S]*$/m);
const left = format.match(/.*(npm |packages\/|tools\/|ICONS\.md|\.cjs).*/); if (left) throw new Error(`the guide would name something that only this repository has: ${left[0]}`);
const words = ships.filter(d => PLATFORMS.includes(d.id)).map(d => {
  const kinds = [...d.text.matchAll(/^shape (\w+)\n((?:  .*\n?)*)/gm)].map(([, name, body]) => { const tag = (body.match(/^  tag: (.+)$/m) || [])[1]; return tag && tag.toLowerCase().replace(/\W/g, '') !== name ? `${name} (${tag})` : name; });
  return `- \`use ${d.name}\`: ${kinds.join(', ')}`;
});
const guide = `${read('src/guide.md').trimEnd()}\n\n${format.trimEnd()}\n\n## The words of the platform libraries\n\n${words.join('\n')}\n`;

const { version } = JSON.parse(read('package.json')), banner = `/*! system-models-artifact ${version}. MIT licence. ${read('../../LICENSE').match(/^Copyright.*$/m)[0]} */\n`;
const viewer = bundle(at('src/viewer.js'), { global: '' });
const core = bundle(at('src/type.js')).replace(/\nconst \{ typeWith \} = (\$\w+);\nexport \{ typeWith \};\n$/, (_, id) => `
const platforms = ${JSON.stringify(ships.map(d => d.text))};
const guide = ${JSON.stringify(guide)};
const terms = ${JSON.stringify(terms)};
const viewer = ${JSON.stringify(viewer)};
export const typeWith = kit => ${id}.typeWith(kit, { platforms, guide, script: \`\${terms}(() => {\\nconst PLATFORMS = \${JSON.stringify(platforms)};\\n\${viewer}})();\\n\` });
`);
if (!core.includes('export const typeWith')) throw new Error('tools/bundle.mjs ends a module in another way now');
write(at('dist/core.js'), banner + core);
write(at('dist/index.js'), `${banner}import * as kit from 'artifacts/type';\nimport { typeWith } from './core.js';\n/** Hand it to serveArtifacts: { types: [...builtInTypes, systemModels] } */\nexport const systemModels = typeWith(kit);\n`);
