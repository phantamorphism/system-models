// Any SVG icon, made to fit this world.
//   SV.readSvg(text)   turns an SVG file into plain marks: { marks: [{ fill | line, width, even, d }] }, on a card 100 by 100
//   icon blocks        hold those marks in a document, one to a line
//   carved             the icon becomes clay: cut out, given depth, stood up or laid flat
//   as published       the icon is left exactly as its owner drew it, on a card that stands on our solid
import { SV } from './sv.js';
import './forms.js';
{
const { P, iso } = SV, { f, onL, onT } = iso;
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
const on = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const numbers = s => (s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);

// Path data as absolute M, L, C and Z only. Arcs and quadratics become cubics.
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const readPath = d => {
  const out = []; let x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, last = '';
  const re = /([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi; let r;
  while ((r = re.exec(d))) {
    let c = r[1], C = c.toUpperCase(), rel = c !== C, n = [];
    if (C === 'A') { const s = r[2]; let i = 0; const num = /\s*,?\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/iy, flag = /\s*,?\s*([01])/y; for (;;) { const re2 = n.length % 7 === 3 || n.length % 7 === 4 ? flag : num; re2.lastIndex = i; const q = re2.exec(s); if (!q) break; n.push(+q[1]); i = re2.lastIndex; } } else n = numbers(r[2]);
    if (C === 'Z') { out.push(['Z']); x = sx; y = sy; last = 'Z'; continue; }
    const k = ARGS[C]; if (n.length < k) continue;
    for (let i = 0; i + k <= n.length; i += k) {
      let a = n.slice(i, i + k); const ox = rel ? x : 0, oy = rel ? y : 0;
      if (C === 'M' && i) C = 'L';
      if (C === 'H') { x = a[0] + ox; out.push(['L', x, y]); }
      else if (C === 'V') { y = a[0] + oy; out.push(['L', x, y]); }
      else if (C === 'M' || C === 'L') { x = a[0] + ox; y = a[1] + oy; if (C === 'M') { sx = x; sy = y; } out.push([C, x, y]); }
      else if (C === 'C' || C === 'S') {
        const q = a.map((v, j) => v + (j % 2 ? oy : ox)), c1 = C === 'C' ? q.splice(0, 2) : /[CS]/.test(last) ? [2 * x - px, 2 * y - py] : [x, y];
        out.push(['C', ...c1, ...q]); [px, py, x, y] = q;
      } else if (C === 'Q' || C === 'T') {
        const q = a.map((v, j) => v + (j % 2 ? oy : ox)), c1 = C === 'Q' ? q.splice(0, 2) : /[QT]/.test(last) ? [2 * x - px, 2 * y - py] : [x, y], e = q;
        out.push(['C', x + 2 / 3 * (c1[0] - x), y + 2 / 3 * (c1[1] - y), e[0] + 2 / 3 * (c1[0] - e[0]), e[1] + 2 / 3 * (c1[1] - e[1]), ...e]); [px, py] = c1; [x, y] = e;
      } else if (C === 'A') { const ex = a[5] + ox, ey = a[6] + oy; out.push(...arc(x, y, a[0], a[1], a[2], a[3], a[4], ex, ey)); x = ex; y = ey; }
      last = C;
    }
  }
  return out;
};
const arc = (x1, y1, rx, ry, rot, big, sweep, x2, y2) => {
  rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry || (x1 === x2 && y1 === y2)) return [['L', x2, y2]];
  const t = rot * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, X = c * dx + s * dy, Y = -s * dx + c * dy;
  const over = X * X / (rx * rx) + Y * Y / (ry * ry); if (over > 1) { rx *= Math.sqrt(over); ry *= Math.sqrt(over); }
  const q = Math.max(0, (rx * rx * ry * ry - rx * rx * Y * Y - ry * ry * X * X) / (rx * rx * Y * Y + ry * ry * X * X)), k = (big !== sweep ? 1 : -1) * Math.sqrt(q), CX = k * rx * Y / ry, CY = -k * ry * X / rx;
  const cx = c * CX - s * CY + (x1 + x2) / 2, cy = s * CX + c * CY + (y1 + y2) / 2, a0 = Math.atan2((Y - CY) / ry, (X - CX) / rx); let da = Math.atan2((-Y - CY) / ry, (-X - CX) / rx) - a0;
  if (sweep && da < 0) da += 2 * Math.PI; if (!sweep && da > 0) da -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2) - 1e-6)), h = da / n, l = 4 / 3 * Math.tan(h / 4), out = [], pt = (u, v) => [cx + c * rx * u - s * ry * v, cy + s * rx * u + c * ry * v];
  for (let i = 0; i < n; i++) { const a = a0 + i * h, b = a + h; out.push(['C', ...pt(Math.cos(a) - l * Math.sin(a), Math.sin(a) + l * Math.cos(a)), ...pt(Math.cos(b) + l * Math.sin(b), Math.sin(b) - l * Math.cos(b)), ...pt(Math.cos(b), Math.sin(b))]); }
  return out;
};
const moved = (segs, m) => segs.map(([c, ...a]) => { const o = [c]; for (let i = 0; i < a.length; i += 2) o.push(...on(m, a[i], a[i + 1])); return o; });
const write = segs => segs.map(([c, ...a]) => c + a.map(v => +v.toFixed(2)).join(' ')).join('');

// ---- reading an SVG file, without a browser and without keeping anything but shapes ----
const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080', orange: '#ffa500', yellow: '#ffff00', purple: '#800080', currentcolor: '#17161a' };
const colour = c => {
  if (!c) return null; c = c.trim().toLowerCase(); if (c === 'none' || c === 'transparent') return 'none';
  let r; if ((r = c.match(/^#([0-9a-f])([0-9a-f])([0-9a-f])[0-9a-f]?$/))) return '#' + r[1] + r[1] + r[2] + r[2] + r[3] + r[3];
  if ((r = c.match(/^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/))) return '#' + r[1];
  if ((r = c.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/))) return '#' + r.slice(1, 4).map(v => Math.min(255, +v).toString(16).padStart(2, '0')).join('');
  return NAMED[c] || null;
};
const matrix = s => {
  let m = [1, 0, 0, 1, 0, 0];
  for (const r of (s || '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const a = numbers(r[2]), t = (a[0] || 0) * Math.PI / 180;
    if (r[1] === 'matrix' && a.length === 6) m = mul(m, a);
    if (r[1] === 'translate') m = mul(m, [1, 0, 0, 1, a[0] || 0, a[1] || 0]);
    if (r[1] === 'scale') m = mul(m, [a[0], 0, 0, a.length > 1 ? a[1] : a[0], 0, 0]);
    if (r[1] === 'rotate') { const c = Math.cos(t), s2 = Math.sin(t), [x, y] = [a[1] || 0, a[2] || 0]; m = mul(m, mul([1, 0, 0, 1, x, y], mul([c, s2, -s2, c, 0, 0], [1, 0, 0, 1, -x, -y]))); }
    if (r[1] === 'skewX') m = mul(m, [1, 0, Math.tan(t), 1, 0, 0]);
    if (r[1] === 'skewY') m = mul(m, [1, Math.tan(t), 0, 1, 0, 0]);
  }
  return m;
};
const SHAPES = {
  path: a => a.d || '', polygon: a => { const n = numbers(a.points || ''); return n.length > 3 ? 'M' + n.join(' ') + 'Z' : ''; }, polyline: a => { const n = numbers(a.points || ''); return n.length > 3 ? 'M' + n.join(' ') : ''; },
  line: a => `M${+a.x1 || 0} ${+a.y1 || 0}L${+a.x2 || 0} ${+a.y2 || 0}`,
  circle: a => { const r = +a.r || 0, x = +a.cx || 0, y = +a.cy || 0; return r ? `M${x - r} ${y}A${r} ${r} 0 1 1 ${x + r} ${y}A${r} ${r} 0 1 1 ${x - r} ${y}Z` : ''; },
  ellipse: a => { const r = parseFloat(a.rx) || 0, q = parseFloat(a.ry) || 0, x = +a.cx || 0, y = +a.cy || 0; return r && q ? `M${x - r} ${y}A${r} ${q} 0 1 1 ${x + r} ${y}A${r} ${q} 0 1 1 ${x - r} ${y}Z` : ''; },
  rect: a => { const x = +a.x || 0, y = +a.y || 0, w = parseFloat(a.width) || 0, h = parseFloat(a.height) || 0, r = Math.min(+a.rx || +a.ry || 0, w / 2), q = Math.min(+a.ry || +a.rx || 0, h / 2); if (!w || !h) return ''; return r ? `M${x + r} ${y}H${x + w - r}A${r} ${q} 0 0 1 ${x + w} ${y + q}V${y + h - q}A${r} ${q} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${q} 0 0 1 ${x} ${y + h - q}V${y + q}A${r} ${q} 0 0 1 ${x + r} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`; }
};
const KEEP = ['fill', 'stroke', 'stroke-width', 'fill-rule', 'display', 'opacity', 'fill-opacity', 'color'];
SV.readSvg = text => { // { marks } or { error }
  if (!/<svg[\s>]/i.test(text)) return { error: 'that isn\'t an SVG file' };
  if (text.length > 400000) return { error: 'that SVG is too big for an icon' };
  const css = {}; for (const s of text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) for (const r of s[1].replace(/<!\[CDATA\[|\]\]>|\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const sel of r[1].split(',')) { const k = sel.trim(); if (/^[.#]?[\w-]+$/.test(k)) css[k] = { ...css[k], ...decl(r[2]) }; }
  const body = text.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<\?[\s\S]*?\?>|<title[\s\S]*?<\/title>|<desc[\s\S]*?<\/desc>|<metadata[\s\S]*?<\/metadata>/gi, '');
  const stack = [{ s: {}, m: [1, 0, 0, 1, 0, 0] }], raw = []; let view = null, hide = 0, lost = false;
  for (const r of body.matchAll(/<(\/?)([\w:-]+)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g)) {
    const tag = r[2].toLowerCase(), closed = r[4] === '/';
    if (/^(defs|clippath|mask|symbol|filter|pattern|lineargradient|radialgradient|script|foreignobject|text)$/.test(tag)) { if (tag === 'text' && !r[1]) lost = true; if (r[1]) hide = Math.max(0, hide - 1); else if (!closed) hide++; continue; }
    if (r[1]) { if ((tag === 'g' || tag === 'svg' || tag === 'a') && stack.length > 1) stack.pop(); continue; }
    if (hide) continue;
    const a = {}; for (const q of r[3].matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) a[q[1]] = q[3] ?? q[4];
    const top = stack[stack.length - 1], own = { ...css[tag] }; for (const c of (a.class || '').split(/\s+/)) Object.assign(own, css['.' + c]); if (a.id) Object.assign(own, css['#' + a.id]);
    const s = { ...top.s }; for (const k of KEEP) if (a[k] !== undefined) s[k] = a[k]; Object.assign(s, own, decl(a.style || '')); const m = a.transform ? mul(top.m, matrix(a.transform)) : top.m;
    if (tag === 'svg' && !view) { const v = numbers(a.viewBox || ''); view = v.length === 4 ? v : [0, 0, parseFloat(a.width) || 24, parseFloat(a.height) || 24]; }
    if (tag === 'g' || tag === 'svg' || tag === 'a') { if (!closed) stack.push({ s, m }); continue; }
    if (tag === 'use' || tag === 'image') { lost = true; continue; }
    if (!SHAPES[tag] || s.display === 'none' || +s.opacity === 0) continue;
    const segs = moved(readPath(SHAPES[tag](a)), m); if (segs.length < 2) continue;
    const pick = v => colour(/^currentcolor$/i.test(v || '') ? s.color || v : v), fill = s.fill === undefined ? '#000000' : pick(s.fill) || (lost = true, '#808080'), stroke = pick(s.stroke), scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
    if (fill !== 'none' && tag !== 'line' && +s['fill-opacity'] !== 0) raw.push({ fill, even: s['fill-rule'] === 'evenodd', segs });
    if (stroke && stroke !== 'none') raw.push({ line: stroke, width: (parseFloat(s['stroke-width']) || 1) * scale, segs });
  }
  if (!raw.length) return { error: 'there are no shapes in that SVG that I can use' };
  const big = Math.max(view[2], view[3]) || 24, k = 100 / big, fit = [k, 0, 0, k, (100 - view[2] * k) / 2 - view[0] * k, (100 - view[3] * k) / 2 - view[1] * k];
  return { lost, marks: raw.map(q => ({ ...q, width: q.width && +(q.width * k).toFixed(2), segs: undefined, d: write(moved(q.segs, fit)) })) };
};
const decl = s => Object.fromEntries(s.split(';').map(x => x.split(':').map(y => y.trim())).filter(x => x.length === 2 && KEEP.includes(x[0])));
// The same icon as lines of a document.
SV.iconText = (name, marks, from) => `icon ${name}\n` + (from ? `  from: ${from}\n` : '') + marks.map(q => q.line ? `  line ${q.line} ${q.width} ${q.d}` : `  ${q.even ? 'cut' : 'fill'} ${q.fill} ${q.d}`).join('\n') + '\n';
SV.iconLine = (icon, line) => {
  let r; if ((r = line.match(/^(from|as|about)\s*:\s*(.+)$/))) { if (r[1] === 'as') { if (!/^(published|carved)$/.test(r[2])) return 'write "as: carved" or "as: published"'; icon.published = r[2] === 'published'; } else icon[r[1]] = r[2]; return; }
  if ((r = line.match(/^(fill|cut)\s+(#[0-9a-f]{6}|ink)\s+([MLCZ][-MLCZ\d.\s]*)$/i))) { icon.marks.push({ fill: r[2] === 'ink' ? '#17161a' : r[2], even: r[1] === 'cut', d: r[3] }); return; }
  if ((r = line.match(/^line\s+(#[0-9a-f]{6}|ink)\s+([\d.]+)\s+([MLCZ][-MLCZ\d.\s]*)$/i))) { icon.marks.push({ line: r[1] === 'ink' ? '#17161a' : r[1], width: +r[2], d: r[3] }); return; }
  return 'an icon line looks like "fill #326ce5 M0 0L10 0L10 10Z". Drop an SVG file on the page and it writes them for you';
};

// ---- clay ----
const flat = d => { // straightened outlines: [{ pts, closed }]
  const subs = []; let cur = null, x = 0, y = 0;
  for (const [c, ...a] of readPath(d)) {
    if (c === 'M') { subs.push(cur = { pts: [[a[0], a[1]]], closed: false }); } else if (!cur) continue;
    else if (c === 'L') cur.pts.push([a[0], a[1]]);
    else if (c === 'Z') { cur.closed = true; [x, y] = cur.pts[0]; const q = cur.pts[0]; cur = null; subs.push(cur = { pts: [q], closed: false }); continue; }
    else { const len = Math.hypot(a[0] - x, a[1] - y) + Math.hypot(a[2] - a[0], a[3] - a[1]) + Math.hypot(a[4] - a[2], a[5] - a[3]), n = Math.max(2, Math.min(10, Math.ceil(len / 7))); for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; cur.pts.push([u * u * u * x + 3 * u * u * t * a[0] + 3 * u * t * t * a[2] + t * t * t * a[4], u * u * u * y + 3 * u * u * t * a[1] + 3 * u * t * t * a[3] + t * t * t * a[5]]); } }
    [x, y] = a.slice(-2);
  }
  return subs.map(s => ({ ...s, pts: s.pts.filter((p, i, q) => !i || Math.hypot(p[0] - q[i - 1][0], p[1] - q[i - 1][1]) > .15) })).filter(s => s.pts.length > 1);
};
const area = p => { let s = 0; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s / 2; };
const winds = (subs, x, y) => { let w = 0, n = 0; for (const s of subs) s.pts.forEach((a, i) => { const b = s.pts[(i + 1) % s.pts.length]; if ((a[1] <= y) !== (b[1] <= y) && x < a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])) { n++; w += b[1] > a[1] ? 1 : -1; } }); return [w, n]; };
const light = c => { const n = parseInt(c.slice(1), 16); return (.3 * (n >> 16) + .59 * (n >> 8 & 255) + .11 * (n & 255)) / 255; };
// The walls an outline grows: { a, b, n } with n pointing out of the solid.
const walls = q => {
  const out = [], subs = q.flat;
  if (q.fill) {
    const inside = (x, y) => { const [w, n] = winds(subs, x, y); return q.even ? n % 2 === 1 : w !== 0; };
    for (const s of subs) s.pts.forEach((a, i) => { const b = s.pts[(i + 1) % s.pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .05) return; let n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, p = inside(mx + n[0] * .12, my + n[1] * .12), o = inside(mx - n[0] * .12, my - n[1] * .12); if (p === o) return; if (p) n = [-n[0], -n[1]]; out.push({ a, b, n }); });
  } else {
    const h = q.width / 2, poly = v => { const s = Math.sign(area(v)); v.forEach((a, i) => { const b = v[(i + 1) % v.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; out.push({ a, b, n: [(b[1] - a[1]) / l * s, -(b[0] - a[0]) / l * s] }); }); };
    for (const s of subs) { const p = s.closed ? [...s.pts, s.pts[0]] : s.pts;
      p.forEach((a, i) => { const b = p[i + 1]; if (b) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [-(b[1] - a[1]) / l * h, (b[0] - a[0]) / l * h]; const v = [[a[0] + u[0], a[1] + u[1]], [b[0] + u[0], b[1] + u[1]], [b[0] - u[0], b[1] - u[1]], [a[0] - u[0], a[1] - u[1]]]; for (const [m, n, k] of [[v[0], v[1], 1], [v[2], v[3], -1]]) out.push({ a: m, b: n, n: [u[0] / h * k, u[1] / h * k] }); } poly([...Array(8)].map((_, j) => [a[0] + h * Math.cos(j * Math.PI / 4 + .39), a[1] + h * Math.sin(j * Math.PI / 4 + .39)])); }); }
  }
  return out;
};
const cover = (q, fl) => { let n = 0; for (let i = 1; i < 100; i += 3.5) for (let j = 1; j < 100; j += 3.5) { const [w, c] = winds(fl, i + .13, j + .17); if (q.even ? c % 2 : w) n++; } return n * 12.25; };
const study = icon => { // which marks are the ground, which stand on it, and how each is toned
  if (icon.done) return icon.done;
  const ms = icon.marks.map(q => { const fl = flat(q.d), xs = fl.flatMap(s => s.pts.map(p => p[0])), ys = fl.flatMap(s => s.pts.map(p => p[1])); const pad = q.line ? q.width / 2 : 0; return { ...q, flat: fl, box: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad], size: q.fill ? cover(q, fl) : 0 }; }).filter(q => q.flat.length);
  const all = ms.reduce((b, q) => [Math.min(b[0], q.box[0]), Math.min(b[1], q.box[1]), Math.max(b[2], q.box[2]), Math.max(b[3], q.box[3])], [1e9, 1e9, -1e9, -1e9]), W = all[2] - all[0], H = all[3] - all[1];
  const wide = q => (q.box[2] - q.box[0]) > W * .88 && (q.box[3] - q.box[1]) > H * .88, base = ms.length > 1 ? ms.find(q => q.fill && wide(q) && q.size > W * H * .5) : null;
  let top = ms.filter(q => q !== base && !(base && wide(q) && q.size < W * H * .3)); if (base && !top.length) top = [];
  const tones = [...new Set(top.map(q => q.fill || q.line))].sort((a, b) => top.filter(q => (q.fill || q.line) === b).reduce((s, q) => s + q.size, 0) - top.filter(q => (q.fill || q.line) === a).reduce((s, q) => s + q.size, 0));
  top.forEach(q => { const c = q.fill || q.line; q.tone = base ? Math.abs(light(c) - light(base.fill)) > .16 ? 'ink' : 'slot' : (tones.length === 1 ? ['ink'] : ['face', 'ink', 'slot', 'dark2'])[Math.min(3, tones.indexOf(c))]; });
  if (base) base.tone = 'face';
  return icon.done = { base, top, all, W, H };
};
// SIZE is the longer side, DEPTH how thick. Stood up it faces us; lying it is raised from whatever is under it.
SV.carve = (icon, size, depth, lies, at) => {
  const key = [size, depth, lies, ...at].join(); icon.cut = icon.cut || {}; if (icon.cut[key]) return icon.cut[key];
  const { base, top, all, W, H } = study(icon), k = size / Math.max(W, H), ox = (all[0] + all[2]) / 2, oy = (all[1] + all[3]) / 2, [X, Y, Z] = at;
  const spot = lies ? (p, h) => P(X + (p[0] - ox) * k, Y + (p[1] - oy) * k, Z + h) : (p, h) => P(X + (p[0] - ox) * k, Y - depth / 2 + h, Z + (all[3] - p[1]) * k);
  const near = lies ? n => n[0] + n[1] : n => n[0] - n[1] * .816, side = lies ? n => n[0] > n[1] ? 'r' : 'l' : n => -n[1] > n[0] ? 't' : 'r';
  const solid = (q, h0, h1) => {
    const ws = walls(q).filter(w => near(w.n) > .02).map(w => ({ ...w, k: (w.a[0] + w.b[0]) / 2 * (lies ? 1 : 1) + (lies ? 1 : -.816) * (w.a[1] + w.b[1]) / 2, c: side(w.n) })).sort((a, b) => a.k - b.k);
    let s = '', run = '', c = ''; const dark = base && q !== base && q.tone === 'ink';
    const put = () => { if (run) s += `<path class="${c}${dark ? ' ik' : ''}" d="${run}"/>`; run = ''; };
    for (const w of ws) { if (w.c !== c) { put(); c = w.c; } run += 'M' + [spot(w.a, h0), spot(w.b, h0), spot(w.b, h1), spot(w.a, h1)].map(p => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z'; } put();
    const o = spot([0, 0], h1), u = spot([1, 0], h1), v = spot([0, 1], h1), face = q.tone === 'face' ? lies ? 't' : 'l' : q.tone;
    return s + `<path transform="matrix(${[u[0] - o[0], u[1] - o[1], v[0] - o[0], v[1] - o[1], o[0], o[1]].map(n => +n.toFixed(3)).join(' ')})" class="${q.line ? 'cl ' : ''}cf ${face}"${q.even ? ' fill-rule="evenodd"' : ''}${q.line ? ` style="stroke-width:${q.width}"` : ''} d="${q.d}"/>`;
  };
  let s = ''; if (base) { s += solid(base, 0, depth); top.forEach(q => { s += solid(q, depth, depth + Math.min(3, depth * .4)); }); } else top.forEach((q, i) => { s += solid(q, 0, depth + i * .01); });
  return icon.cut[key] = s;
};
// Left exactly as it was drawn: same colours, same proportions, facing us, on a card with a little thickness.
SV.card = (icon, size, at) => {
  const [x, y] = P(...at), k = size / 100, full = icon.marks[0] && icon.marks[0].fill && /^M0 0L100 0L100 100L0 100/.test(icon.marks[0].d), pad = full ? 0 : size * .12, S = size + pad * 2, r = S * .1, L = x - S / 2, T = y - S;
  const edge = [5, 4, 3, 2, 1].map(i => `<rect x="${f(L + i)}" y="${f(T - i * .55)}" width="${f(S)}" height="${f(S)}" rx="${full ? 1 : f(r)}" class="r"/>`).join('');
  return edge + `<rect x="${f(L)}" y="${f(T)}" width="${f(S)}" height="${f(S)}" rx="${full ? 1 : f(r)}" class="asis"/><g class="pub" transform="translate(${f(L + pad)} ${f(T + pad)}) scale(${k})">${SV.marks(icon)}</g>`;
};
SV.marks = icon => icon.marks.map(q => q.line ? `<path d="${q.d}" fill="none" stroke="${q.line}" stroke-width="${q.width}" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${q.d}" fill="${q.fill}"${q.even ? ' fill-rule="evenodd"' : ''}/>`).join('');
// An icon as the look of an entity: flat, in the entity's own colour.
SV.iconLook = icon => { const { base, top } = study(icon); return `<g transform="translate(5) scale(.28)">${(base ? [base, ...top] : top).map((q, i) => `<path d="${q.d}" class="${q.line ? 'll ' : ''}${base && i ? 'paper2' : q.tone === 'face' || q === base ? 'fill' : 'deep'}"${q.even ? ' fill-rule="evenodd"' : ''}${q.line ? ` style="stroke-width:${q.width}"` : ''}/>`).join('')}</g>`; };
}
