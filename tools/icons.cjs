// Turns icons from a pack into lines of a document.
//   node tools/icons.cjs NAME=SOURCE ... [--from "Pack, version, licence"] [--as published]
// SOURCE is an .svg file, a React icon module (.js), or PACK.json#icon for an Iconify set.
const fs = require('fs'), path = require('path'), vm = require('vm');
const w = { window: {}, console }; w.window = w; vm.createContext(w);
for (const f of ['forms', 'icons']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8'), w, f);
const SV = w.SV, kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
const react = src => { // reads createElement("path", { ... }, children) without running the file
  const h = (tag, props, ...kids) => { if (typeof tag !== 'string') return kids.flat(9).join(''); const p = Object.entries(props || {}).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => ` ${/^(viewBox|gradientUnits)$/.test(k) ? k : kebab(k)}="${String(v).replace(/"/g, '&quot;')}"`).join(''); return `<${tag}${p}>${kids.flat(9).filter(x => typeof x === 'string').join('')}</${tag}>`; };
  const i = src.search(/(?:React|_react\.default|_react)\.createElement\(\s*["']svg["']/); if (i < 0) return ''; let d = 0, j = src.indexOf('(', i); const a = j; for (; j < src.length; j++) { if (src[j] === '"' || src[j] === "'") { const q = src[j]; while (src[++j] !== q) if (src[j] === '\\') j++; continue; } if (src[j] === '(') d++; if (src[j] === ')' && !--d) break; }
  const call = src.slice(a, j + 1).replace(/(?:React|_react\.default|_react)\.createElement/g, 'h').replace(/_extends\(/g, 'Object.assign(');
  const box = vm.createContext(Object.create(null)); box.h = h; box.props = {}; box.Object = { assign: (...x) => Object.assign({}, ...x) };
  try { return vm.runInContext('h' + call, box, { timeout: 500 }); } catch (e) { return ''; }
};
exports.svg = src => {
  const [file, icon] = src.split('#');
  if (icon) { const j = JSON.parse(fs.readFileSync(file, 'utf8')); let x = j.icons[icon]; if (!x && j.aliases && j.aliases[icon]) x = j.icons[j.aliases[icon].parent]; if (!x) throw new Error('no icon ' + icon + ' in ' + file); return `<svg viewBox="${x.left || 0} ${x.top || 0} ${x.width || j.width || 16} ${x.height || j.height || 16}">${x.body}</svg>`; }
  const t = fs.readFileSync(file, 'utf8'); return /\.js$/.test(file) ? react(t) : t;
};
exports.text = (name, src, from, as) => { const r = SV.readSvg(exports.svg(src)); if (r.error) throw new Error(`${name}: ${r.error}`); if (r.lost) console.error(`${name}: some of it could not be read`); return SV.iconText(name, r.marks, from).replace('\n', as === 'published' ? '\n  as: published\n' : '\n'); };
if (require.main === module) { const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a.splice(i, 2)[1]; }, from = opt('from'), as = opt('as'); console.log(a.map(x => { const i = x.indexOf('='); return exports.text(x.slice(0, i), x.slice(i + 1), from, as); }).join('\n')); }
