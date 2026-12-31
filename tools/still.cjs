// Draws stills without a browser: node still.cjs out.png light|dark < svg-body-builder
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '../packages');
exports.load = () => ({ ...require('../packages/library/src/core.js').SV, systems: require('../packages/examples/read.js').documents });
exports.png = (out, body, vb, width, theme = 'light') => {
  const { Resvg } = require(process.env.RESVG || '@resvg/resvg-js');
  let css = fs.readFileSync(path.join(root, 'library/src/drawing.css'), 'utf8');
  const block = re => Object.fromEntries([...css.match(re)[1].matchAll(/(--\w+):([^;}]+)/g)].map(m => [m[1], m[2]]));
  const v = { ...block(/:root,:host\{([^}]+)\}/), ...(theme === 'dark' ? block(/:root\[data-theme=dark\][^{]*\{([^}]+)\}/) : {}) };
  css = css.replace(/@media[^{]+\{[^{]+\{[^}]+\}\}/, '').replace(/:root[^{]*\{[^}]+\}/g, '');
  const sub = s => s.replace(/var\((--\w+)\)/g, (_, k) => v[k] || 'red');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" font-family="Inter"><style>${sub(css)}</style><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="${v['--ground']}"/>${sub(body)}</svg>`;
  fs.writeFileSync(out, new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { loadSystemFonts: true, defaultFontFamily: 'Inter' } }).render().asPng());
};
