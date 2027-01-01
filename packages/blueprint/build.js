// Writes dist/core.js, one module that needs nothing: the pack, the converters, the guide and the view for the browser as
// text. Blueprint is not in it. The server puts the two together, see example/worker.js.
import fs from 'node:fs';
import { documents } from '../examples/read.js';
import { bundle, write } from '../../tools/bundle.mjs';
const at = f => new URL(f, import.meta.url), read = f => fs.readFileSync(at(f), 'utf8');

// Every library, and the systems that an example names: one stands inside a part of another, one is the design that another carries out. Another document
// of the server can't be named, only carried as a copy, so these are all there is to name.
const ships = documents.filter(d => d.kind === 'library' || ['provider', 'lockers'].includes(d.id));
// The terms of the icons stand at the start of the examples' own modules. They go wherever the icons go.
const terms = ships.map(d => (read(`../examples/dist/${d.id}.js`).match(/^\/\*![\s\S]*?\*\/\n/) || [''])[0]).join('') + `/*!\nICONS.md, named above:\n\n${read('../examples/ICONS.md').replace(/\*\//g, '* /').trim()}\n*/\n`;
const view = bundle(at('src/view.js'), { global: '' });
const core = bundle(at('src/type.js')).replace(/\nconst \{ systemsWith, contentOf \} = (\$\w+);\nexport \{ systemsWith, contentOf \};\n$/, (_, id) => `
const platforms = ${JSON.stringify(ships.map(d => d.text))};
const guide = ${JSON.stringify(read('src/guide.md').trimEnd())};
const terms = ${JSON.stringify(terms)};
const view = ${JSON.stringify(view)};
/** \`kit\`: what "artifacts/type" exports. \`make\`: blueprintType, from a checkout of Blueprint. */
export const systemModels = (kit, make) => ${id}.systemsWith(kit, make, { platforms, guide, view: \`\${terms}(() => {\\nconst PLATFORMS = \${JSON.stringify(platforms)};\\n\${view}})();\\n\` });
/** A description as the content to create a document with. */
export const contentOf = text => ${id}.contentOf(text, platforms);
`);
if (!core.includes('export const systemModels')) throw new Error('tools/bundle.mjs ends a module in another way now');
const { version } = JSON.parse(read('package.json'));
write(at('dist/core.js'), `/*! system-models-blueprint ${version}. MIT licence. ${read('../../LICENSE').match(/^Copyright.*$/m)[0]} */\n${core}`);
