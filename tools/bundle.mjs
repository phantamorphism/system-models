// Joins modules into one file, so that a build needs nothing but Palette installed. It reads the plain forms this project uses, at the start of a line:
//   import { a, b as c } from './x.js'    import * as x from './x.js'    import x from './x.js'    import './x.js'    import text from './x.css'
//   export const a    export function a    export default a    export { a, b as c }    export { a } from './x.js'
// Each module becomes a function that returns what it exports, so names never meet. Modules can't import each other in a circle.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const named = fs.readdirSync(path.join(root, 'packages')).map(d => path.join(root, 'packages', d)).concat(path.join(root, 'node_modules/@phantamorphism/palette')); // what may be imported by name
const packages = new Map(named.filter(d => fs.existsSync(path.join(d, 'package.json'))).map(d => { const p = JSON.parse(fs.readFileSync(path.join(d, 'package.json'), 'utf8')); return [p.name, { dir: d, exports: p.exports || {} }]; }));

export function resolve(name, from) { // a file beside the one that asks, or what a package here exports
  if (/^[./]/.test(name)) return path.resolve(path.dirname(from), name);
  const pkg = [...packages].find(([n]) => name === n || name.startsWith(n + '/')); if (!pkg) throw new Error(`${from}: no package here for "${name}"`);
  const sub = '.' + name.slice(pkg[0].length), { dir, exports } = pkg[1]; let to = exports[sub];
  if (!to) for (const [k, v] of Object.entries(exports)) { const [a, b] = k.split('*'); if (b !== undefined && sub.startsWith(a) && sub.endsWith(b)) { const mid = sub.slice(a.length, sub.length - b.length); to = JSON.parse(JSON.stringify(v).replaceAll('*', mid)); } }
  if (!to) throw new Error(`${from}: ${pkg[0]} doesn't export "${sub}"`);
  return path.join(dir, to.default || to);
}
const pairs = s => s.split(',').map(x => x.trim()).filter(Boolean).map(x => x.split(/\s+as\s+/)).map(([a, b]) => [a, b || a]);
const quoted = s => '`' + s.replace(/[\\`]|\$\{/g, c => '\\' + c) + '`';

export function bundle(entry, { global } = {}) {
  const done = new Map(), gives = new Map(), out = [], open = []; let last;
  const add = file => {
    if (done.has(file)) return done.get(file);
    if (open.includes(file)) throw new Error('a circle of imports: ' + [...open, file].map(f => path.relative(root, f)).join(' -> '));
    open.push(file);
    const id = '$' + done.size + '_' + path.basename(file).replace(/\.\w+$/, '').replace(/\W/g, '_'); done.set(file, null);
    const text = fs.readFileSync(file, 'utf8'), names = new Map(), use = (n, want = []) => {
      const from = add(resolve(n, file)), no = want.find(([a]) => !gives.get(from).has(a)); if (no) throw new Error(`${path.relative(root, file)}: "${n}" exports no "${no[0]}" that can be read here. Give it an export of its own, at the start of a line`); return from;
    }; let body;
    if (file.endsWith('.css')) { body = `const text = ${quoted(text)};\n`; names.set('default', 'text'); }
    else body = text
      .replace(/^import '([^']+)';\n/gm, (_, n) => { use(n); return ''; })
      .replace(/^import \{([^}]*)\} from '([^']+)';/gm, (_, w, n) => `const { ${pairs(w).map(([a, b]) => a === b ? a : `${a}: ${b}`).join(', ')} } = ${use(n, pairs(w))};`)
      .replace(/^import \* as ([\w$]+) from '([^']+)';/gm, (_, w, n) => `const ${w} = ${use(n)};`)
      .replace(/^import ([\w$]+), \{([^}]*)\} from '([^']+)';/gm, (_, w, q, n) => `const { default: ${w}, ${pairs(q).map(([a, b]) => a === b ? a : `${a}: ${b}`).join(', ')} } = ${use(n, pairs(q))};`)
      .replace(/^import ([\w$]+) from '([^']+)';/gm, (_, w, n) => `const { default: ${w} } = ${use(n)};`)
      .replace(/^export \{([^}]*)\} from '([^']+)';\n/gm, (_, w, n) => { const from = use(n, pairs(w)); pairs(w).forEach(([a, b]) => names.set(b, `${from}.${a}`)); return ''; })
      .replace(/^export \{([^}]*)\};\n/gm, (_, w) => { pairs(w).forEach(([a, b]) => names.set(b, a)); return ''; })
      .replace(/^export default /gm, () => { names.set('default', '$default'); return 'const $default = '; })
      .replace(/^export (?=(?:const|let|function|class) ([\w$]+))/gm, (_, n) => { names.set(n, n); return ''; });
    const left = body.match(/^(?:import|export)\b.*/m); if (left && !file.endsWith('.css')) throw new Error(`${file}: can't join "${left[0].slice(0, 80)}"`);
    out.push(`// ${path.relative(root, file)}\nconst ${id} = (() => {\n${body.trimEnd()}\nreturn { ${[...names].map(([k, v]) => k === v ? k : `${k}: ${v}`).join(', ')} };\n})();\n`);
    last = names; open.pop(); done.set(file, id); gives.set(id, names); return id;
  };
  const id = add(entry instanceof URL ? fileURLToPath(entry) : entry), code = out.join('\n');
  if (global === undefined) return `${code}\nconst { ${[...last.keys()].filter(k => k !== 'default').join(', ')} } = ${id};\nexport { ${[...last.keys()].filter(k => k !== 'default').join(', ')} };\n`;
  return `(() => {\n'use strict';\n${code}${global ? `globalThis.${global} = ${id};\n` : ''}})();\n`;
}
// A page with its styles, the letters they name and its script put inside it. Links to other sites stay.
export function page(file) {
  file = fileURLToPath(file); const read = n => { const at = resolve(n, file); return fs.readFileSync(at, 'utf8').replace(/url\(([\w./-]+\.woff2)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(path.dirname(at), f)).toString('base64')})`); };
  const html = fs.readFileSync(file, 'utf8')
    .replace(/<link rel="stylesheet" href="(?!https?:)([^"]+)">/g, (_, n) => `<style>\n${read(n)}</style>`)
    .replace(/<script type="module" src="([^"]+)"><\/script>/g, (_, n) => { const js = bundle(resolve(n, file), { global: '' }); if (/<\/script/i.test(js)) throw new Error(`${n}: "</script" in the code would end it early`); return `<script>\n${js}</script>`; });
  return html;
}
export const write = (url, text) => { const f = fileURLToPath(url); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
