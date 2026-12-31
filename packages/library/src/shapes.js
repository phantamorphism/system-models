// Shapes and icons defined in a system's own text.
// A shape is stacked from solids, with marks drawn on their faces. An icon ("look") is marks on a 38 by 28 card.
import { SV } from './sv.js';
import './forms.js';
{
const { P } = SV, { poly, box, onT, onL, onR, cone, ell, f } = SV.iso, esc = s => SV.esc(s);
const SOLIDS = { box: 3, roof: 3, cylinder: 2, cone: 3, ball: 1, prism: 3, glass: 2 };
const HELP = { box: 'box WIDTH DEPTH HEIGHT', roof: 'roof WIDTH DEPTH HEIGHT', cylinder: 'cylinder RADIUS HEIGHT', cone: 'cone BOTTOM TOP HEIGHT', ball: 'ball RADIUS', prism: 'prism SIDES RADIUS HEIGHT', glass: 'glass RADIUS HEIGHT',
  rect: 'rect X Y WIDTH HEIGHT', circle: 'circle X Y RADIUS', line: 'line X Y X Y', path: 'path M0 0L10 10', text: 'text X Y SIZE WORDS' };
const FACE = { ink: 'ink', dark: 'dark', screen: 'screen', slot: 'slot', fade: 'fade', light: 'glint' }, CARD = { colour: 'fill', color: 'fill', white: 'paper2', deep: 'deep', ink: 'ink' };
const nums = (a, n) => a.length >= n && a.slice(0, n).every(x => /^-?\d*\.?\d+$/.test(x) && Math.abs(x) <= 200) ? a.slice(0, n).map(Number) : null;

// One mark, on a face or on a card. Returns { svg } or { error }.
const mark = (words, card) => {
  const [what, ...rest] = words, a = [...rest], S = card ? CARD : FACE; let style = null;
  if (what !== 'text' && S[a[a.length - 1]]) style = a.pop();
  const fill = S[style || (card ? 'colour' : 'ink')], stroke = card ? { white: 'line', ink: 'ml' }[style] || 'line2' : style === 'light' || style === 'screen' ? 'ml light' : 'ml';
  const bad = { error: `write it as "${HELP[what]}"` }; let n;
  if (what === 'rect') return (n = nums(a, 4)) && a.length === 4 && n[2] > 0 && n[3] > 0 ? { svg: `<rect x="${n[0]}" y="${n[1]}" width="${n[2]}" height="${n[3]}" rx="1.5" class="${fill}"/>` } : bad;
  if (what === 'circle') return (n = nums(a, 3)) && a.length === 3 && n[2] > 0 ? { svg: `<circle cx="${n[0]}" cy="${n[1]}" r="${n[2]}" class="${fill}"/>` } : bad;
  if (what === 'line') return a.length >= 4 && a.length % 2 === 0 && (n = nums(a, a.length)) ? { svg: `<polyline points="${n.join(' ')}" class="${stroke}"/>` } : bad;
  if (what === 'path') { const d = a.join(' '); return /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d) ? { svg: `<path d="${d}" class="${fill}"/>` } : bad; }
  if (what === 'text') return (n = nums(a, 3)) && n[2] > 0 && a.length > 3 ? { svg: `<text x="${n[0]}" y="${n[1]}" font-size="${n[2]}" text-anchor="middle" class="${card ? 'num' : 'word'}">${esc(a.slice(3).join(' '))}</text>` } : bad;
  return { error: `can't draw "${what}" here. Try rect, circle, line, path or text` };
};

SV.shapeLine = (shape, line) => { // returns an error, or nothing
  const w = line.split(/\s+/), k = w[0];
  const q = line.match(/^(about|like|tag|in|is)\s*:\s*(.+)$/), nt = line.match(SV.NATURE);
  if (nt) return SV.natureLine(shape, nt[1], nt[2]);
  if (q) { shape[q[1]] = q[1] === 'in' ? q[2].split(',').map(x => x.trim()) : q[2]; return q[1] === 'like' && q[2] === shape.name && !SV.forms[q[2]] ? `${q[2]} can't be like itself` : undefined; }
  if (shape.parts.length > 60) return 'a shape can have up to 60 solids';
  if (k === 'icon') { // icon NAME SIZE [DEPTH] [lies] [at X Y Z]
    const r = line.match(/^icon ([a-z]\w*) (\d+)(?: (\d+))?( lies)?(?: at (-?[\d.]+) (-?[\d.]+) (-?[\d.]+))?$/); if (!r || !+r[2] || +r[2] > 100 || +r[3] > 60) return 'write it as "icon NAME SIZE DEPTH", with "lies" to lay it flat and "at X Y Z" to place it';
    const s = +r[2], d = r[3] === undefined ? 12 : +r[3], at = r[5] === undefined ? [0, 0, shape.top || 0] : [+r[5], +r[6], +r[7]], tall = r[4] ? d : s, h = r[4] ? s / 2 : d / 2;
    shape.parts.push({ k: 'icon', icon: r[1], n: [s, d], lies: !!r[4], at, marks: [], lo: [at[0] - s / 2, at[1] - h, at[2]], hi: [at[0] + s / 2, at[1] + h, at[2] + tall] }); shape.top = at[2] + tall; return;
  }
  if (SOLIDS[k]) {
    const cut = w.indexOf('at'), size = w.slice(1, cut < 0 ? w.length : cut), n = size.length === SOLIDS[k] && nums(size, SOLIDS[k]);
    if (!n || n.some(x => x < 0) || !Math.max(...n)) return `write it as "${HELP[k]}", with "at X Y Z" if it doesn't stand on the last one`;
    if (k === 'prism' && (n[0] < 3 || n[0] > 12)) return 'a prism has 3 to 12 sides';
    let at = [0, 0, shape.top || 0];
    if (cut >= 0) { const p = w.slice(cut + 1); at = p.length === 3 && nums(p, 3); if (!at) return 'write the place as "at X Y Z"'; }
    const flat = k === 'box' || k === 'roof', rad = k === 'prism' ? n[1] : k === 'cone' ? Math.max(n[0], n[1]) : n[0], hx = flat ? n[0] / 2 : rad, hy = flat ? n[1] / 2 : rad, tall = k === 'ball' ? n[0] * 2 : n[n.length - 1];
    shape.parts.push({ k, n, at, marks: [], lo: [at[0] - hx, at[1] - hy, at[2]], hi: [at[0] + hx, at[1] + hy, at[2] + tall] }); shape.top = at[2] + tall; return;
  }
  if (/^(left|right|top)$/.test(k)) {
    const p = shape.parts[shape.parts.length - 1]; if (!p) return `"${k}" draws on a solid, so put a box first`;
    if (k !== 'top' && p.k !== 'box') return `only a box has a ${k} face`;
    if (['ball', 'glass', 'roof', 'icon'].includes(p.k)) return `a ${p.k} has no face to draw on`;
    const r = mark(w.slice(1), false); if (r.error) return r.error; p.marks.push([k, r.svg]); return;
  }
  return `can't build "${k}". Try ${Object.keys(SOLIDS).join(', ')}, icon, or left, right, top to draw on a face`;
};
SV.lookLine = (look, line) => { const r = mark(line.split(/\s+/), true); if (r.error) return r.error; look.marks.push(r.svg); };

const solid = p => {
  const { k, n } = p, [x, y, z] = p.at; let s = '';
  if (k === 'icon') return !p.art ? '' : p.art.published ? SV.card(p.art, n[0], p.at) : SV.carve(p.art, n[0], n[1], p.lies, p.at);
  if (k === 'box') s = box(x - n[0] / 2, y - n[1] / 2, z, n[0], n[1], n[2]);
  if (k === 'cylinder') s = cone(x, y, z, n[0], n[0], n[1]);
  if (k === 'cone') s = cone(x, y, z, n[0], n[1], n[2]);
  if (k === 'ball') { const [a, b] = P(x, y, z + n[0]); s = `<circle cx="${f(a)}" cy="${f(b)}" r="${n[0]}" class="ball"/>`; }
  if (k === 'glass') { const [a, b] = P(x, y, z), r = n[0] * 1.2247, h = Math.min(n[1], r); s = `<path class="glass" d="M${f(a - r)} ${f(b)}V${f(b - n[1] + h)}A${f(r)} ${f(h)} 0 0 1 ${f(a + r)} ${f(b - n[1] + h)}V${f(b)}A${f(r)} ${f(r * .577)} 0 0 1 ${f(a - r)} ${f(b)}Z"/>`; }
  if (k === 'roof') { // the ridge runs back, so the gable shows on the left face
    const [x0, y0] = p.lo, [x1, y1] = p.hi, t = z + n[2];
    if (n[2] < n[0] / 2) s += poly([[x0, y1, z], [x0, y0, z], [x, y0, t], [x, y1, t]], 't');
    s += poly([[x1, y1, z], [x1, y0, z], [x, y0, t], [x, y1, t]], 'r') + poly([[x0, y1, z], [x1, y1, z], [x, y1, t]], 'l');
  }
  if (k === 'prism') {
    const v = [...Array(n[0])].map((_, i) => { const a = 2 * Math.PI * (i + .5) / n[0]; return [n[1] * Math.cos(a), n[1] * Math.sin(a)]; }), t = z + n[2];
    v.forEach((a, i) => { const b = v[(i + 1) % n[0]], nx = a[0] + b[0], ny = a[1] + b[1]; if (nx + ny > .01) s += poly([[x + a[0], y + a[1], z], [x + b[0], y + b[1], z], [x + b[0], y + b[1], t], [x + a[0], y + a[1], t]], nx > ny ? 'r' : 'l'); });
    s += poly(v.map(a => [x + a[0], y + a[1], t]), 't');
  }
  const face = k => p.marks.filter(m => m[0] === k).map(m => m[1]).join(''), [L, R, T] = ['left', 'right', 'top'].map(face), top = p.hi[2];
  if (L) s += onL(p.lo[0], p.hi[1], top, L);
  if (R) s += onR(p.hi[0], p.hi[1], top, R);
  if (T) s += p.k === 'box' ? onT(p.lo[0], p.lo[1], top, T) : onT(x, y, top, T);
  return s;
};
// Draws far pieces first, whatever order they were written in, and shrinks anything too big for its plot.
SV.drawShape = (shape, pips = '') => {
  const ps = shape.parts, behind = (a, b) => a !== b && [0, 1, 2].some(i => a.hi[i] <= b.lo[i] + .01) && ![0, 1, 2].some(i => b.hi[i] <= a.lo[i] + .01), left = [...ps], out = [];
  while (left.length) { const i = Math.max(0, left.findIndex(p => !left.some(q => behind(q, p)))); out.push(left.splice(i, 1)[0]); }
  const reach = Math.max(1, ...ps.flatMap(p => [-p.lo[0], -p.lo[1], p.hi[0], p.hi[1]])), tall = Math.max(1, ...ps.map(p => p.hi[2])), s = Math.min(1, 40 / reach, 100 / tall);
  return `<g transform="scale(${s.toFixed(3)})">${out.map((p, i) => solid(p) + (i === 0 ? pips : '')).join('')}</g>`;
};
}
