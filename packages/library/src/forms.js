// Every kind of thing has its own body, drawn as a small clay model.
// Ground units; x runs down-right, y runs down-left, z is up. Origin is the middle of the footprint.
import { SV } from './sv.js';
{
const C = .866, S = .5, f = n => +n.toFixed(1);
const P = SV.P = (x, y, z = 0) => [(x - y) * C, (x + y) * S - z];
const pts = a => a.map(p => { const q = P(...p); return f(q[0]) + ',' + f(q[1]); }).join(' ');
const poly = (a, c, more = '') => `<polygon class="${c}" points="${pts(a)}" ${more}/>`;
// box from its low corner
const box = (x, y, z, w, d, h, k = '') => poly([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]], 'l ' + k)
  + poly([[x + w, y + d, z], [x + w, y, z], [x + w, y, z + h], [x + w, y + d, z + h]], 'r ' + k)
  + poly([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]], 't ' + k);
// drawing on faces: L = the lit left face (runs along x), R = right face (runs back along y), T = top. v is down from the top edge.
const onL = (x, y, z, s) => { const [a, b] = P(x, y, z); return `<g transform="matrix(${C} ${S} 0 1 ${f(a)} ${f(b)})">${s}</g>`; };
const onR = (x, y, z, s) => { const [a, b] = P(x, y, z); return `<g transform="matrix(${C} ${-S} 0 1 ${f(a)} ${f(b)})">${s}</g>`; };
const onT = (x, y, z, s) => { const [a, b] = P(x, y, z); return `<g transform="matrix(${C} ${S} ${-C} ${S} ${f(a)} ${f(b)})">${s}</g>`; };
const rc = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" class="${c}"/>`;
const ell = (x, y, z, r, c) => { const [a, b] = P(x, y, z); return `<ellipse cx="${f(a)}" cy="${f(b)}" rx="${f(r * 1.2247)}" ry="${f(r * .7071)}" class="${c}"/>`; };
const cone = (x, y, z, r0, r1, h, c = 'body') => { // r0 below, r1 above
  const [a, b] = P(x, y, z), R0 = r0 * 1.2247, Q0 = r0 * .7071, R1 = r1 * 1.2247;
  return `<path class="${c}" d="M${f(a - R0)} ${f(b)}A${f(R0)} ${f(Q0)} 0 0 0 ${f(a + R0)} ${f(b)}L${f(a + R1)} ${f(b - h)}A${f(R1)} ${f(r1 * .7071)} 0 0 0 ${f(a - R1)} ${f(b - h)}Z"/>` + ell(x, y, z + h, r1, 't');
};
const cyl = (x, y, z, r, h) => cone(x, y, z, r, r, h);
const ball = (x, y, z, r) => { const [a, b] = P(x, y, z); return `<circle cx="${f(a)}" cy="${f(b)}" r="${r}" class="ball"/>`; };
const hex = (r, z, h, k = 6) => {
  const v = [...Array(k)].map((_, i) => [r * Math.cos(2 * Math.PI * (i + .5) / k), r * Math.sin(2 * Math.PI * (i + .5) / k)]);
  let s = '';
  v.forEach((a, i) => { const b = v[(i + 1) % k], nx = (a[0] + b[0]), ny = (a[1] + b[1]); if (nx + ny > 1) s += poly([[...a, z], [...b, z], [...b, z + h], [...a, z + h]], nx > ny ? 'r' : 'l'); });
  return s + poly(v.map(a => [...a, z + h]), 't');
};
const bolt = '<path class="ink" d="M3-14L-9 3H-1L-4 14L9-4H1Z"/>';
const lines = (x, y, w, n, gap = 7) => [...Array(n)].map((_, i) => rc(x, y + i * gap, w * [1, .8, .92, .6][i % 4], 2.6, 'fade', 1)).join('');

SV.forms = {
  server: ['a physical machine', () => box(-27, -24, 0, 54, 48, 84) + onL(-27, 24, 84, [0, 1, 2, 3, 4].map(i => rc(4, 5 + i * 15.5, 46, 12, 'slot', 1.5) + rc(8, 9.5 + i * 15.5, 20, 3, 'fade') + `<circle cx="43" cy="${11 + i * 15.5}" r="2.2" class="led"/>`).join('')) + onR(27, 24, 84, [0, 1, 2, 3, 4, 5].map(i => rc(10, 12 + i * 11, 28, 2.4, 'dim', 1)).join(''))],
  laptop: ['a computer someone sits at', () => box(-34, -26, 0, 68, 4, 50) + onL(-34, -22, 50, rc(3, 3, 62, 42, 'screen', 2) + lines(9, 10, 34, 3) + rc(9, 33, 18, 7, 'fade', 2)) + box(-34, -22, 0, 68, 46, 5) + onT(-34, -22, 5, [0, 1, 2].map(j => [0, 1, 2, 3, 4, 5, 6, 7].map(i => rc(6 + i * 7.2, 6 + j * 7, 5.6, 5, 'dim', 1)).join('')).join('') + rc(22, 30, 24, 12, 'slot', 2))],
  phone: ['a phone', () => box(-22, -4, 0, 44, 8, 84) + onL(-22, 4, 84, rc(3, 3, 38, 78, 'screen', 5) + rc(15, 6, 14, 3.5, 'ink', 2) + lines(9, 18, 26, 3) + rc(9, 44, 26, 18, 'fade', 3) + rc(15, 70, 14, 3, 'fade', 1.5))],
  board: ['a small device', () => box(-32, -26, 0, 64, 52, 6) + onT(-32, -26, 6, [0, 1, 2, 3, 4, 5, 6, 7].map(i => rc(6 + i * 7, 2, 3, 3, 'ink') + rc(6 + i * 7, 47, 3, 3, 'ink')).join('') + '<path class="wire" d="M8 12H20M8 20H18V26M52 14H44M54 36H44V30"/>') + box(-12, -11, 6, 24, 22, 8, 'dk') + cyl(-24, 14, 6, 3, 40) + ball(-24, 14, 48, 4)],
  sensor: ['something that measures the world', () => cyl(0, 0, 0, 20, 6) + cyl(0, 0, 6, 4.5, 30) + cone(0, 0, 36, 13, 9, 14) + `<path class="wave" d="M17-58Q24-48 17-38M25-64Q36-48 25-32M-17-58Q-24-48-17-38M-25-64Q-36-48-25-32"/>`],
  valve: ['something that acts on the world', () => box(-32, -9, 0, 64, 18, 18) + cyl(0, 0, 18, 7, 16) + ell(0, 0, 36, 21, 'ringd') + ell(0, 0, 39, 21, 'ringt') + ball(0, 0, 39, 5)],
  browser: ['a web browser', () => box(-40, -4, 0, 80, 8, 66) + onL(-40, 4, 66, rc(3, 3, 74, 60, 'screen', 2) + rc(3, 3, 74, 13, 'bar', 2) + '<circle cx="9" cy="9.5" r="2.3" class="ink"/><circle cx="16" cy="9.5" r="2.3" class="ink"/><circle cx="23" cy="9.5" r="2.3" class="ink"/>' + rc(30, 6.5, 42, 6, 'screen', 3) + rc(9, 23, 26, 34, 'fade', 2) + lines(41, 25, 30, 4))],
  tab: ['a browser tab', () => box(-34, -3, 50, 26, 6, 10) + box(-34, -3, 0, 68, 6, 50) + onL(-34, 3, 60, '<circle cx="8" cy="6" r="2.4" class="ink"/>' + rc(13, 4.6, 9, 2.6, 'fade', 1)) + onL(-34, 3, 50, rc(4, 5, 60, 40, 'screen', 2) + rc(9, 11, 50, 13, 'fade', 2) + rc(9, 29, 14, 11, 'fade', 2) + rc(27, 29, 14, 11, 'fade', 2) + rc(45, 29, 14, 11, 'fade', 2))],
  component: ['a piece of the interface', () => box(-32, -22, 0, 64, 44, 4) + box(-26, -3, 4, 52, 6, 36) + onL(-26, 3, 40, rc(4, 4, 44, 28, 'screen', 3) + lines(9, 9, 32, 2, 6) + rc(9, 21, 20, 7, 'ink', 3.5) + '<path class="ink" d="M34 20L34 32L37 29L40 34L42 33L39 28L43 28Z"/>')],
  webworker: ['a worker inside a tab', () => hex(27, 0, 16) + onT(0, 0, 16, bolt)],
  serviceworker: ['a worker between the page and the network', () => hex(27, 0, 12) + hex(27, 18, 12) + onT(0, 0, 30, '<circle r="17" class="slot"/>' + bolt)],
  worker: ['a cloud worker', () => hex(31, 0, 30) + onT(0, 0, 30, `<g transform="scale(1.35)">${bolt}</g>`)],
  cloud: ['somebody else\'s computers', () => cone(0, 0, 0, 30, 30, 6) + ball(-14, 6, 22, 17) + ball(16, -4, 20, 15) + ball(2, -4, 36, 20) + ball(6, 10, 18, 14)],
  process: ['a running process', () => box(-24, -24, 0, 48, 48, 46) + onL(-24, 24, 46, rc(5, 5, 38, 34, 'dark', 3) + '<path class="prompt" d="M11 14L17 19L11 24M20 26H30"/>')],
  cluster: ['a Kubernetes cluster', () => hex(38, 0, 8, 7) + box(-24, -20, 8, 18, 18, 18) + box(4, -20, 8, 18, 18, 18) + box(-10, 4, 8, 18, 18, 18)],
  pod: ['a pod', () => cyl(0, 0, 0, 30, 7) + box(-13, -13, 7, 26, 26, 24) + `<path class="glass" d="M-33-6.500V-26A33 33 0 0 1 33-26V-6.500A33 19 0 0 1-33-6.500Z"/><path class="shine" d="M-24-28A25 25 0 0 1-8-50"/>`],
  container: ['a container', () => box(-40, -18, 0, 80, 36, 40) + onL(-40, 18, 40, [...Array(11)].map((_, i) => rc(4 + i * 6.8, 4, 3, 32, 'dim')).join('')) + onR(40, 18, 40, rc(3, 3, 13.5, 34, 'slot') + rc(19, 3, 13.5, 34, 'slot') + rc(11, 8, 2, 24, 'ink') + rc(22, 8, 2, 24, 'ink'))],
  queue: ['a queue: things wait their turn', () => box(-62, -18, 0, 124, 36, 8) + box(-62, -18, 8, 124, 4, 12) + onT(-62, -14, 8, [0, 1, 2, 3, 4].map(i => rc(5 + i * 23.5, 4, 20, 20, 'slot', 2)).join('')), () => box(-62, 14, 8, 124, 4, 12)],
  topic: ['a topic: one in, everyone subscribed hears it', () => cyl(0, 0, 0, 27, 6) + cone(0, 0, 6, 9, 3, 48) + ball(0, 0, 60, 7) + '<path class="wave" d="M14-72Q22-60 14-48M23-79Q36-60 23-41M-14-72Q-22-60-14-48M-23-79Q-36-60-23-41"/>'],
  database: ['a database', () => cyl(0, 0, 0, 31, 20) + cyl(0, 0, 24, 31, 20) + cyl(0, 0, 48, 31, 20)],
  table: ['a table', () => box(-32, -30, 0, 64, 60, 12) + onT(-32, -30, 12, rc(4, 4, 56, 11, 'ink', 1) + [0, 1, 2].map(j => [0, 1, 2].map(i => rc(4 + i * 19.3, 19 + j * 13, 17.3, 10, 'slot', 1)).join('')).join(''))],
  bucket: ['a blob store', () => cone(0, 0, 0, 20, 30, 50) + ell(0, 0, 50, 26, 'hole') + `<g transform="translate(-14 -80) rotate(-8)">${rc(0, 0, 20, 30, 'paper', 1)}${lines(4, 6, 12, 2, 5)}</g><g transform="translate(5 -76) rotate(9)">${rc(0, 0, 18, 26, 'paper', 1)}${lines(4, 6, 10, 2, 5)}</g>` + (() => { const [a, b] = P(0, 0, 50); return `<path class="body" d="M${f(a - 36.7)} ${b}A36.7 21.2 0 0 0 ${f(a + 36.7)} ${b}L${f(a + 31.8)} ${b}A31.8 18.4 0 0 1 ${f(a - 31.8)} ${b}Z"/>`; })()],
  files: ['a file system', () => box(-25, -24, 0, 50, 48, 74) + onL(-25, 24, 74, [0, 1, 2].map(i => rc(4, 4 + i * 23, 42, 20, 'slot', 2) + rc(16, 9 + i * 23, 18, 4, 'ink', 2)).join(''))],
  actor: ['an actor: it owns state, and only messages reach it', a => cyl(0, 0, 0, 36, 7) + (a?.pips || '') + cone(0, 0, 7, 20, 8, 36) + ell(0, 0, 45, 12, 'l') + ell(0, 0, 48, 12, 't') + ball(0, 0, 62, 15)],
  person: ['a person', () => cyl(0, 0, 0, 22, 5) + '<path class="body" d="M-19-6V-30Q-19-46 0-46Q19-46 19-30V-6Q0 5-19-6Z"/>' + ball(0, 0, 58, 12)],
  route: ['one way in to an API', () => box(-32, -10, 0, 13, 20, 50) + box(19, -10, 0, 13, 20, 50) + box(-32, -10, 50, 64, 20, 14) + onL(-32, 10, 64, rc(8, 5, 48, 4, 'ink', 2))],
  step: ['a step: something goes in, something comes out', () => box(-14, -26, 0, 28, 52, 5) + onR(-5, 0, 40, '<circle r="25" class="hoopb"/>') + onR(5, 0, 40, '<circle r="25" class="hoop"/><circle r="29.500" class="hoope"/><circle r="20.500" class="hoope"/>')],
  camera: ['a camera', () => cone(0, 0, 0, 20, 4, 26) + box(-28, -15, 26, 56, 30, 38) + box(-18, -8, 64, 20, 14, 7) + onL(-28, 15, 64, '<circle cx="29" cy="20" r="15" class="lens"/><circle cx="29" cy="20" r="10" class="ink"/><circle cx="25" cy="16" r="3" class="glint"/><circle cx="50" cy="7" r="2.500" class="led"/>')],
  model: ['a language model', () => cyl(0, 0, 0, 26, 6) + (() => { const T = [0, 0, 84], B = [0, 0, 10], q = [[20, 20, 46], [20, -20, 46], [-20, -20, 46], [-20, 20, 46]]; return poly([q[3], q[0], T], 't') + poly([q[0], q[1], T], 'l') + poly([q[3], q[0], B], 'l') + poly([q[0], q[1], B], 'r'); })()],
  external: ['someone else\'s system', () => box(-24, -24, 0, 48, 48, 92) + onL(-24, 24, 92, [0, 1, 2, 3, 4].map(j => [0, 1, 2].map(i => rc(6 + i * 13, 8 + j * 15, 9, 9, 'dark', 1)).join('')).join('')) + onR(24, 24, 92, [0, 1, 2, 3, 4].map(j => [0, 1, 2].map(i => rc(6 + i * 13, 8 + j * 15, 9, 9, 'dark2', 1)).join('')).join(''))],
  clock: ['a timer', () => box(-20, -12, 0, 40, 24, 6) + onL(-2, -4, 40, '<circle r="32" class="r"/>') + onL(0, 4, 40, '<circle r="32" class="l"/><circle r="26" class="screen"/><path class="hand" d="M0 0V-18M0 0L11 7"/>')],
  module: ['a module: code that belongs together', () => box(-29, -25, 0, 58, 50, 34) + box(-32, -28, 34, 64, 56, 8) + onL(-29, 25, 34, '<path class="brace" d="M20 6Q14 6 14 11Q14 17 9 17Q14 17 14 23Q14 28 20 28M38 6Q44 6 44 11Q44 17 49 17Q44 17 44 23Q44 28 38 28"/>') + onT(-32, -28, 42, rc(16, 18, 32, 20, 'slot', 2))],
  interface: ['an interface: what others may ask for, and nothing of how', a => box(-34, -16, 0, 68, 32, 5) + box(-30, -5, 5, 60, 10, 48) + onL(-30, 5, 53, [...Array(Math.max(1, Math.min(6, a?.asks || 2)))].map((_, i, q) => { const c = q.length > 3 ? 3 : q.length, x = 30 + (i % 3 - (c - 1) / 2) * 17, y = q.length > 3 ? 15 + (i / 3 | 0) * 18 : 24; return `<circle cx="${x}" cy="${y}" r="6.500" class="ink"/>`; }).join(''))],
  class: ['a class: it does the work an interface promises', () => box(-23, -26, 0, 46, 44, 46) + [-15, -3, 9].map(x => box(x, 18, 26, 6, 11, 6)).join('') + onT(-23, -26, 46, rc(8, 8, 30, 28, 'slot', 2))],
  function: ['a function: something goes in, something comes out', () => cyl(0, 0, 0, 22, 5) + cyl(0, 0, 5, 7, 14) + cone(0, 0, 19, 8, 28, 32) + ell(0, 0, 51, 24, 'hole')],
  plinth: ['a type on show', () => cyl(0, 0, 0, 28, 12)],
  block: ['a part', () => box(-26, -26, 0, 52, 52, 40)]
};
SV.kindOf = k => SV.forms[k] ? k : ({ machine: 'server', edge: 'cloud', filter: 'step', api: 'worker', service: 'process', filesystem: 'files', blobstore: 'bucket', device: 'board', user: 'person', timer: 'clock', llm: 'model', room: 'cluster', region: 'cloud' }[k] || 'block');
SV.form = (kind, extra) => { const F = SV.forms[SV.kindOf(kind)]; return F[1](extra) + (extra?.held || '') + (F[2] ? F[2](extra) : ''); };
SV.foot = act => act === 'queue' ? [10, 4] : [6, 6];
// An actor wears its contract: one coloured socket for each type it takes (left) and sends (right).
SV.pips = (ins, outs) => {
  let s = ''; const put = (arr, a0) => arr.slice(0, 5).forEach((h, i, q) => { const a = a0 + (i - (q.length - 1) / 2) * .36, [x, y] = P(29 * Math.cos(a), 29 * Math.sin(a), 7); s += `<ellipse cx="${f(x)}" cy="${f(y)}" rx="4.600" ry="3" class="h${h}"/>`; });
  put(ins, Math.PI * .56); put(outs, -Math.PI * .06); return s;
};
SV.heldCubes = hues => hues.slice(0, 5).map((h, i) => { const x = -57 + (4 - i) * 23.5 + 2; return `<g class="cube c${h}">${box(x, -10, 8, 16, 16, 14)}</g>`; }).reverse().join('');
// Things waiting their turn, in a row at the foot of whoever is busy.
SV.inLine = hues => hues.slice(0, 6).map((h, i) => `<g class="cube c${h}">${box(-44 + i * 13, 38, 0, 10, 10, 9)}</g>`).join('');
SV.exhibit = (m, type) => `${SV.form('plinth')}<g transform="translate(0 -26) scale(1.35)">${SV.glyph(m, type, 1)}</g>`;
SV.slab = (r, z, h, c) => box(r.x, r.y, z, r.w, r.h, h, c);
SV.iso = { poly, box, onT, onL, onR, cone, f, ell };

// What moves. An entity shows as itself; a message or event carries it.
const run = (n) => { const x = 7 + n % 6 * 5, s = n % 2 ? 1 : -1; return `<circle cx="${x + 1}" cy="6.500" r="2.600" class="skin"/><path class="limb" d="M${x} 10L${x - 1} 17M${x} 17L${x - 4 * s} 23M${x} 17L${x + 4} ${s > 0 ? 21 : 23}M${x} 11L${x + 5} 14"/><rect x="${x - 2.5}" y="10" width="5.500" height="5.500" class="bib"/>`; };
const looks = {
  picture: (n, k) => `<rect width="38" height="28" rx="3" class="fill"/><rect x="2.500" y="2.500" width="33" height="23" rx="1.500" class="sky"/><path d="M2.500 19H35.500V25.500H2.500Z" class="track"/>${run(n)}` + (k.includes('ink') ? '<path class="pen" d="M4 9Q12 3 20 7T34 5"/>' : '') + (k.includes('box') ? `<rect x="${3 + n % 6 * 5}" y="8.500" width="9" height="8.500" class="find"/>` : '') + (k.includes('text') ? '<rect x="2.500" y="20" width="33" height="5.500" class="cap"/><rect x="5" y="22" width="16" height="1.600" fill="#fff"/>' : ''),
  ticket: n => `<path class="fill" d="M3 3H35V11A3 3 0 0 0 35 17V25H3V17A3 3 0 0 0 3 11Z"/><text x="19" y="18.500" text-anchor="middle" class="num">${n}</text>`,
  coin: () => '<circle cx="19" cy="15.500" r="12" class="deep"/><circle cx="19" cy="13.500" r="12" class="fill"/><circle cx="19" cy="13.500" r="8" class="line"/><path class="line" d="M19 9V18"/>',
  page: () => '<path class="paper2" d="M8 1H24L31 8V27H8Z"/><path class="line2" d="M8 1H24L31 8V27H8ZM24 1V8H31M13 13H26M13 17.500H26M13 22H21"/>',
  terminal: () => '<rect x="2" y="2" width="34" height="24" rx="4" class="fill"/><path class="line" d="M8 9L13 14L8 19M17 20H26"/>',
  bubble: () => '<path class="fill" d="M6 2H32Q36 2 36 6V17Q36 21 32 21H18L10 28V21H6Q2 21 2 17V6Q2 2 6 2Z"/><path class="line" d="M9 9H29M9 14.500H22"/>',
  tag: n => `<path class="fill" d="M2 14L11 3H36V25H11Z"/><circle cx="11" cy="14" r="2.500" fill="#fff"/><text x="25" y="18.500" text-anchor="middle" class="num">${n}</text>`,
  drop: () => '<path class="fill" d="M19 1Q30 13 30 18A11 10 0 0 1 8 18Q8 13 19 1Z"/><path class="line" d="M13.500 18Q14 23 19 23.500"/>',
  key: () => '<circle cx="11" cy="14" r="8" class="fill"/><circle cx="11" cy="14" r="3" fill="#fff"/><path class="bar2" d="M19 14H35M29 14V20M34 14V19"/>',
  person: () => '<circle cx="19" cy="9" r="7" class="fill"/><path class="fill" d="M5 28Q5 17 19 17Q33 17 33 28Z"/>',
  bolt: () => '<path class="fill" d="M22 0L7 16H17L14 28L31 11H20Z"/>',
  box: () => '<path class="fill" d="M19 1L33 8V21L19 28L5 21V8Z"/><path class="line" d="M5 8L19 15L33 8M19 15V28"/>'
};
SV.looks = Object.keys(looks);
SV.glyph = (model, type, id = 1, marks = []) => {
  const t = model.types.get(type), e = t.entity && model.types.get(t.entity), src = t.sort !== 'entity' && t.look ? t : e || t, lk = src.look || 'box', mine = src.drawn || model.looks && model.looks.get(lk), look = mine ? () => mine.marks.join('') : looks[lk] || looks.box;
  const inner = look(id, marks), h = 'g g' + t.hue;
  if (t.sort === 'entity') return `<g class="${h}" transform="translate(-19 -28)">${inner}</g>`;
  const shape = t.sort === 'event'
    ? '<path class="wrap" d="M-25-41H25V-7H-25L-17-24Z"/>'
    : '<rect x="-24" y="-41" width="48" height="36" rx="5" class="wrap"/><path class="flap" d="M-22-39L0-31L22-39"/>';
  return `<g class="${h}">${shape}<g transform="translate(${t.sort === 'event' ? -10 : -13} -30) scale(.7)">${inner}</g></g>`;
};
}
