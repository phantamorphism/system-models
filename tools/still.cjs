// Draws stills without a browser: node still.cjs out.png light|dark < svg-body-builder
const fs = require('fs'), path = require('path'), vm = require('vm');
const { Resvg } = require(process.env.RESVG || '@resvg/resvg-js');
const root = path.join(__dirname, '..');
exports.load = () => { const w = { window: {}, console }; w.window = w; vm.createContext(w); for (const f of ['model', 'forms', 'icons', 'nature', 'shapes', 'imports', 'code', 'route', 'scene', 'sim', 'systems']) { const p = path.join(root, 'js', f + '.js'); if (fs.existsSync(p)) vm.runInContext(fs.readFileSync(p, 'utf8'), w, f); } return w.SV; };
exports.png = (out, body, vb, width, theme = 'light') => {
  let css = fs.readFileSync(path.join(root, 'drawing.css'), 'utf8');
  const block = re => Object.fromEntries([...css.match(re)[1].matchAll(/(--\w+):([^;}]+)/g)].map(m => [m[1], m[2]]));
  const v = { ...block(/:root\{([^}]+)\}/), ...(theme === 'dark' ? block(/:root\[data-theme=dark\]\{([^}]+)\}/) : {}) };
  css = css.replace(/@media[^{]+\{[^{]+\{[^}]+\}\}/, '').replace(/:root[^{]*\{[^}]+\}/g, '');
  const sub = s => s.replace(/var\((--\w+)\)/g, (_, k) => v[k] || 'red');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" font-family="Inter"><style>${sub(css)}</style><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${v['--ground']}"/>${sub(body)}</svg>`;
  fs.writeFileSync(out, new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true, defaultFontFamily: 'Inter' } }).render().asPng());
};
