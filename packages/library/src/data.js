// The data model: a card for each entity with its fields, and a line from each field that names another entity.
// Nothing in the description says where a card goes. Cards stand in columns, and lines run only between them.
import { SV } from './sv.js';
{
const W = [210, 300], HEAD = 46, SUB = 15, ROW = 24, FOOT = 10, GAP = 34, LANE = 11, SIDE = 58, HEADLINE = 34, EDGE = 16;
const esc = SV.esc, sum = a => a.reduce((x, y) => x + y, 0), f = n => +n.toFixed(1);

SV.entities = (m, showGone = true) => [...m.types.values()].filter(t => t.sort === 'entity' && (showGone || t.status !== 'removed'));
// What a field says: which entities it names, and how many of them. "A | B" is one of the two, so either may be missing.
const names = (m, type) => { const all = type.split('|').map(s => s.trim()), many = /\[\]/.test(type), maybe = /\?/.test(type) || all.length > 1; return all.map(s => m.types.get(s.replace(/[\[\]?()\s]/g, ''))).filter(t => t && t.sort === 'entity').map(t => ({ to: t.name, far: many ? 'many' : maybe ? 'maybe' : 'one' })); };
// The fields of an entity as they are shown. In a comparison, what is gone stands under what is there.
const rowsOf = t => [...t.fields.map(x => ({ ...x, status: t.status === 'changed' && (t.added || []).includes(x.name) ? 'added' : null })), ...(t.status === 'changed' ? t.removed || [] : []).map(x => ({ ...x, status: 'removed' }))];
// A field doesn't say how many share what it names, so its own end is any number. Where the other entity names this one
// back, that is for its own line to say, and the end stays unmarked.
SV.relations = (m, showGone = true, step = null) => {
  const all = SV.entities(m, showGone).flatMap(t => rowsOf(t).flatMap((x, row) => names(m, x.type).map(n => ({ from: t.name, to: n.to, field: x.name, row, far: n.far, planned: !!(SV.awayType(m, t.name, step, x) || SV.awayType(m, n.to, step)), status: t.status === 'added' || t.status === 'removed' ? t.status : x.status })))).filter(r => showGone || m.types.get(r.to).status !== 'removed');
  const back = new Set(all.filter(r => r.status !== 'removed').map(r => r.from + '|' + r.to));
  return all.map(r => ({ ...r, near: r.from !== r.to && back.has(r.to + '|' + r.from) ? null : 'many' }));
};

// ---- where the cards stand ----
// Columns that are about as wide as they are high, with what is related close together. It starts from the order of the
// text and makes the best single move until none helps, so the same text always gives the same picture.
let known = { key: null, cols: null }; // while somebody types, the cards mostly stay what they were
function columns(cards, rels, w) {
  const key = JSON.stringify([w, cards.map(c => [c.name, c.h, c.head]), rels.map(r => [r.from, r.to, r.row])]);
  if (known.key !== key) known = { key, cols: arrange(cards, rels, w).map(q => q.map(c => cards.indexOf(c))) };
  return known.cols.map(q => q.map(i => cards[i]));
}
function arrange(cards, rels, w, most = Infinity) {
  const n = cards.length, h = cards.map(c => c.h + GAP), at = new Map(cards.map((c, i) => [c.name, i])), step = w + SIDE + 20;
  const E = rels.filter(r => r.from !== r.to).map(r => [at.get(r.from), at.get(r.to), HEAD + r.row * ROW + ROW / 2]), few = E.length <= 40;
  const cost = cols => {
    const col = [], top = []; let tall = 0; cols.forEach((c, k) => { let y = 0; for (const i of c) { col[i] = k; top[i] = y; y += h[i]; } tall = Math.max(tall, y); });
    let s = Math.max(cols.length * step / 1.5, tall) * (2 + E.length * .22);
    const ends = E.map(([a, b, y]) => { const d = Math.abs(col[a] - col[b]), p = top[a] + y, q = top[b] + 22; s += d ? (d - 1) * (step + 160) + Math.abs(p - q) * .8 : 120 + Math.abs(p - q); return col[a] <= col[b] ? [col[a], col[b], p, q, b] : [col[b], col[a], q, p, b]; });
    if (few) for (let i = 0; i < ends.length; i++) for (let j = 0; j < i; j++) { const x = ends[i], y = ends[j]; if (x[0] === y[0] && x[1] === y[1] && x[4] !== y[4] && (x[2] - y[2]) * (x[3] - y[3]) < 0) s += 60; }
    return s;
  };
  const ideal = Math.sqrt(sum(h) * 1.5 / step), tries = [...new Set((n > 40 ? [1] : [0, 1, 2]).map(d => Math.max(1, Math.min(n, most, Math.floor(ideal) + d))))];
  let best = null;
  for (const c of tries) {
    let cols = Array.from({ length: c }, () => []), y = Array(c).fill(0); cards.forEach((_, i) => { const k = y.indexOf(Math.min(...y)); cols[k].push(i); y[k] += h[i]; });
    let now = cost(cols);
    for (let round = 0; round < (n > 40 ? 3 : 60); round++) {
      let move = null, any = false;
      for (let i = 0; i < n; i++) {
        const without = cols.map(q => q.filter(x => x !== i));
        for (let k = 0; k < c; k++) for (let j = 0; j <= without[k].length; j++) { const next = without.map((q, x) => x === k ? [...q.slice(0, j), i, ...q.slice(j)] : q), s = cost(next); if (s < now - .5 && (!move || s < move.s)) move = { s, next }; }
        if (n <= 40) for (let o = 0; o < i; o++) { const next = cols.map(q => q.map(x => x === i ? o : x === o ? i : x)), s = cost(next); if (s < now - .5 && (!move || s < move.s)) move = { s, next }; }
        if (n > 40 && move) { cols = move.next; now = move.s; move = null; any = true; } // with this many, every card takes its own best place in turn
      }
      if (any) continue; if (!move) break; cols = move.next; now = move.s;
    }
    if (!best || now < best.s) best = { s: now, cols: cols.filter(q => q.length) };
  }
  return best ? best.cols.map(q => q.map(i => cards[i])) : [];
}

// With groups, each has a frame of its own. Frames stand under each other in a few stacks, as wide as one to three columns of
// cards, and the cards in a frame are arranged like a data model of their own.
let framed = { key: null, plan: null };
function frames(cards, rels, groups, w) {
  const key = JSON.stringify([w, cards.map(c => [c.name, c.h, c.head]), rels.map(r => [r.from, r.to, r.row]), groups.map(g => [g.name, g.cards.length])]), at = new Map(cards.map((c, i) => [c, i]));
  if (framed.key !== key) framed = { key, plan: stacks(groups, rels, w).map(s => ({ wide: s.wide, groups: s.groups.map(g => ({ g: groups.indexOf(g), cols: g.cols.map(q => q.map(c => at.get(c))) })) })) };
  const cols = [], out = [];
  for (const s of framed.plan) {
    const from = cols.length, mine = Array.from({ length: s.wide }, () => []), stack = { from, to: from + s.wide - 1, groups: [] };
    for (const { g, cols: q } of s.groups) { const frame = { name: groups[g].name, cols: mine.map((_, k) => (q[k] || []).map(i => cards[i])) }; frame.cols.forEach((c, k) => mine[k].push(...c)); stack.groups.push(frame); }
    cols.push(...mine); out.push(stack);
  }
  return { cols, stacks: out };
}
function stacks(groups, rels, w) {
  const step = w + SIDE + 20, home = new Map(groups.flatMap(g => g.cards.map(c => [c.name, g]))), out = rels.filter(r => home.get(r.from) !== home.get(r.to)); let best = null;
  const inside = new Map([1, 2, 3].map(c => [c, groups.map(g => { const cols = arrange(g.cards, rels.filter(r => home.get(r.from) === g && home.get(r.to) === g), w, c); return { cols, h: HEADLINE + 40 + Math.max(...cols.map(q => sum(q.map(x => x.h + GAP)))) }; })]));
  for (const [c, size] of inside) for (let n = 1; n <= Math.min(groups.length, 6); n++) {
    const cost = list => { // list: for each stack, which groups stand in it
      const at = new Map(); let tall = 0, wide = 0; list.forEach((q, k) => { let y = 0; for (const i of q) { at.set(groups[i], [k, y + size[i].h / 2]); y += size[i].h; } tall = Math.max(tall, y); wide += Math.max(0, ...q.map(i => size[i].cols.length)) * step + 36; });
      return Math.max(wide / 1.5, tall) * (2 + out.length * .12) + Math.sqrt(wide * tall) * .5 + sum(out.map(r => { const [a, p] = at.get(home.get(r.from)), [b, q] = at.get(home.get(r.to)); return Math.abs(a - b) * step * c * .5 + Math.abs(p - q) * .4; }));
    };
    let list = Array.from({ length: n }, () => []); const y = Array(n).fill(0); groups.forEach((_, i) => { const k = y.indexOf(Math.min(...y)); list[k].push(i); y[k] += size[i].h; });
    let now = cost(list);
    for (let round = 0; round < 40; round++) { // the best single move until none helps, as for the cards
      let move = null; for (let i = 0; i < groups.length; i++) { const without = list.map(q => q.filter(x => x !== i)); for (let k = 0; k < n; k++) for (let j = 0; j <= without[k].length; j++) { const next = without.map((q, x) => x === k ? [...q.slice(0, j), i, ...q.slice(j)] : q), s = cost(next); if (s < now - .5 && (!move || s < move.s)) move = { s, next }; } }
      if (!move) break; list = move.next; now = move.s;
    }
    if (!best || now < best.s) best = { s: now, list: list.filter(q => q.length), size };
  }
  return best.list.map(q => ({ wide: Math.max(...q.map(i => best.size[i].cols.length)), groups: q.map(i => Object.assign(groups[i], { cols: best.size[i].cols })) }));
}

// ---- how the lines run ----
// A line leaves from its field, runs up or down between two columns, and ends at the head of the card it names. Lines that
// end the same way at the same card come together before it. To pass a column, a line goes between two of its cards.
function route(cols, lines, stacks = null) {
  const place = new Map(cols.flatMap((c, k) => c.map((card, i) => [card.name, { card, k, i }]))), n = cols.length;
  const free = gapOf => cols.forEach((c, k) => { let y = gapOf(k, 0) - GAP; c.forEach((card, i) => { card.y = y; y += card.h + gapOf(k, i + 1); }); });
  const held = gapOf => stacks.forEach(s => { // each frame starts where the one above it ends, whatever column its cards stand in
    const seen = s.groups[0].cols.map(() => 0); let y = 0;
    for (const g of s.groups) {
      g.y = y; let low = y + HEADLINE; g.cols.forEach((c, x) => { const k = s.from + x; let at = y + HEADLINE - 20; c.forEach(card => { card.y = at + gapOf(k, seen[x]); at = card.y + card.h; seen[x]++; }); if (c.length) low = Math.max(low, at + EDGE + (seen[x] === cols[k].length ? gapOf(k, seen[x]) - GAP : 0)); });
      g.h = low - y; y = low + EDGE + 8;
    }
  });
  const stack = (gapOf = () => GAP) => (stacks ? held : free)(gapOf);
  stack(); const wide = new Map(), rowY = l => l.a.card.y + l.a.card.head + l.row * ROW + ROW / 2;
  for (const l of lines) {
    l.a = place.get(l.from); l.b = place.get(l.to); const { k: i } = l.a, { k: j } = l.b;
    l.out = i < j ? 1 : i > j ? -1 : i === 0 && n > 1 ? -1 : 1; l.in = i < j ? -1 : i > j ? 1 : l.out; // which side of its card: 1 is the right
    l.first = i + (l.out > 0 ? 1 : 0); l.last = j + (l.in > 0 ? 1 : 0); l.net = `${l.to}|${l.far}|${l.in}|${l.status === 'removed'}`; l.over = [];
    const from = l.a.card.y + l.a.card.head, to = l.b.card.y + 22;
    for (let g = l.first; g !== l.last; g += l.out) { // the column between this way down and the next
      const k = l.out > 0 ? g : g - 1, want = from + (to - from) * Math.abs(g + l.out / 2 - l.first) / (Math.abs(l.last - l.first) || 1);
      const ys = [...cols[k].map(c => c.y - GAP / 2), cols[k].at(-1).y + cols[k].at(-1).h + GAP / 2], q = ys.map((y, x) => [Math.abs(y - want), x]).sort((a, b) => a[0] - b[0])[0][1];
      const key = k + '|' + q; if (!wide.has(key)) wide.set(key, []); if (!wide.get(key).includes(l.net)) wide.get(key).push(l.net); l.over.push({ k, q, key });
    }
  }
  stack((k, q) => Math.max(GAP, 24 + LANE * (wide.get(k + '|' + q) || []).length));
  for (const l of lines) for (const o of l.over) { const c = cols[o.k], list = wide.get(o.key), gap = o.q < c.length ? c[o.q].y : c.at(-1).y + c.at(-1).h + 24 + LANE * list.length; o.y = gap - 12 - LANE * (list.length - 1 - list.indexOf(l.net)) - LANE / 2; }
  // the ends at a head stand under each other, in the order the lines come in
  const ends = new Map(); for (const l of lines) { const key = l.to + '|' + l.in; if (!ends.has(key)) ends.set(key, new Map()); const e = ends.get(key); if (!e.has(l.net)) e.set(l.net, []); e.get(l.net).push(l.over.length ? l.over.at(-1).y : rowY(l)); }
  const port = new Map(); for (const e of ends.values()) { const order = [...e].sort((a, b) => sum(a[1]) / a[1].length - sum(b[1]) / b[1].length), gap = Math.min(14, 28 / Math.max(1, order.length - 1)); order.forEach(([net], i) => port.set(net, 23 + (i - (order.length - 1) / 2) * gap)); }
  // the ways up and down in each space between columns: one for each group of lines, ordered so that few cross
  const ways = Array.from({ length: n + 1 }, () => new Map());
  for (const l of lines) {
    l.start = rowY(l); l.end = l.b.card.y + port.get(l.net); let y = l.start, side = -l.out; l.legs = [];
    for (let s = 0, g = l.first; ; s++, g += l.out) { const last = s === l.over.length, to = last ? l.end : l.over[s].y, leave = last ? -l.in : l.out; if (!ways[g].has(l.net)) ways[g].set(l.net, { from: Infinity, to: -Infinity, ends: [] }); const w = ways[g].get(l.net); w.from = Math.min(w.from, y, to); w.to = Math.max(w.to, y, to); w.ends.push([side, y], [leave, to]); l.legs.push({ g, y, to }); y = to; side = -l.out; if (last) break; }
  }
  const tracks = ways.map(w => {
    const list = [...w.values()], within = (ends, side, b) => ends.filter(([d, y]) => d === side && y > b.from - 4 && y < b.to + 4).length; list.forEach((x, i) => { x.i = i; });
    // what it costs to have a on the left of b: where they cross, and where one would run over the other
    const pair = list.map(a => list.map(b => a === b ? 0 : within(a.ends, 1, b) + within(b.ends, -1, a) + 4 * a.ends.filter(([d, y]) => d > 0 && b.ends.some(([e, z]) => e < 0 && Math.abs(y - z) < 6)).length));
    const crossings = o => { let s = 0; for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) s += pair[o[i].i][o[j].i]; return s; };
    let now = crossings(list); for (let go = true; go && now;) { go = false; for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) { [list[i], list[j]] = [list[j], list[i]]; const s = crossings(list); if (s < now) { now = s; go = true; } else [list[i], list[j]] = [list[j], list[i]]; } }
    list.forEach((x, i) => { x.i = i; }); return list.length;
  });
  const w = cols[0][0].w; let x = 0; const xs = [], starts = tracks.map((t, g) => { const outer = g === 0 || g === n, room = (t ? (outer ? 34 : SIDE) + LANE * (t - 1) : outer ? 0 : 36) + (!outer && stacks && stacks.some(s => s.from === g) ? 2 * EDGE : 0), at = x + (g === 0 ? 8 : g === n ? 26 : room / 2 - LANE * (t - 1) / 2); x += room; if (g < n) { xs.push(x); x += w; } return at; });
  cols.forEach((c, k) => c.forEach(card => { card.x = xs[k]; }));
  for (const s of stacks || []) for (const g of s.groups) { g.x = xs[s.from] - EDGE; g.w = xs[s.to] + w - xs[s.from] + 2 * EDGE; }
  for (const l of lines) {
    const side = (card, d) => card.x + (d > 0 ? card.w : 0), p = [[side(l.a.card, l.out), l.start]];
    for (const s of l.legs) { const at = starts[s.g] + ways[s.g].get(l.net).i * LANE; p.push([at, s.y], [at, s.to]); }
    p.push([side(l.b.card, l.in), l.end]); l.pts = p.filter((q, i) => !i || Math.abs(q[0] - p[i - 1][0]) + Math.abs(q[1] - p[i - 1][1]) > .5);
  }
}

// A level as SV.scene gives one, so that whatever draws and moves that can draw and move this. It has no parts and no roads.
SV.dataScene = (m, showGone = true, step = null) => { // step: a point of the plan, see plan.js
  const S = { step, view: { at: null, flow: null, data: true }, model: m, items: new Map(), slabs: [], roads: [], laneOf: new Map(), repOf: new Map(), cards: [], lines: [] };
  const size = t => Math.max(SV.wide(t.name, 18) + 74, ...rowsOf(t).map(x => SV.wide(x.name, 15) + Math.min(x.type.length, 24) * 7.25 + 47));
  const all = SV.entities(m, showGone), w = Math.ceil(Math.min(W[1], Math.max(W[0], ...all.map(size))));
  S.cards = all.map(t => { const rows = rowsOf(t), head = HEAD + (t.origin ? SUB : 0); return { name: t.name, type: t, rows, w, head, h: head + rows.length * ROW + FOOT, x: 0, y: 0 }; });
  S.lines = SV.relations(m, showGone, step);
  const groups = SV.typeGroups(m, all, 'Other entities'), card = new Map(S.cards.map(c => [c.name, c])); S.frames = [];
  if (groups.some(g => g.own)) { const r = frames(S.cards, S.lines, groups.map(g => ({ name: g.name, cards: g.types.map(t => card.get(t.name)) })), w); route(r.cols, S.lines, r.stacks); S.frames = r.stacks.flatMap(s => s.groups); }
  else if (S.cards.length) route(columns(S.cards, S.lines, w), S.lines);
  const xs = [...S.frames.flatMap(g => [g.x, g.x + g.w]), ...S.cards.flatMap(c => [c.x, c.x + c.w]), ...S.lines.flatMap(l => l.pts.map(p => p[0]))], ys = [...S.frames.flatMap(g => [g.y, g.y + g.h]), ...S.cards.flatMap(c => [c.y, c.y + c.h]), ...S.lines.flatMap(l => l.pts.map(p => p[1]))];
  S.box = xs.length ? [Math.min(...xs) - 16, Math.min(...ys) - 16, Math.max(...xs) - Math.min(...xs) + 32, Math.max(...ys) - Math.min(...ys) + 32] : [0, 0, 300, 200];
  return S;
};

// ---- drawing ----
const bend = p => { let d = `M${f(p[0][0])} ${f(p[0][1])}`; for (let i = 1; i < p.length - 1; i++) { const [a, b, c] = [p[i - 1], p[i], p[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), r = Math.min(8, la / 2, lc / 2), q = (o, l) => `${f(b[0] + (o[0] - b[0]) / l * r)} ${f(b[1] + (o[1] - b[1]) / l * r)}`; d += `L${q(a, la)}Q${f(b[0])} ${f(b[1])} ${q(c, lc)}`; } return d + `L${f(p.at(-1)[0])} ${f(p.at(-1)[1])}`; };
// How many, at the edge of a card: a bar is one, a ring and a bar none or one, three toes any number.
const MARKS = { one: d => `<path d="M${9 * d}-6V6"/>`, maybe: d => `<path d="M${7 * d}-6V6"/><circle cx="${14 * d}" r="4"/>`, many: d => `<path d="M${13 * d} 0L0-6.500M${13 * d} 0L0 6.500"/>` };
SV.dataMark = (kind, d = 1) => MARKS[kind](d);
const cut = (type, room) => { // as many of its values as fit, and the whole of it when pointed at
  if (type.length <= room) return type; const all = type.split('|').map(s => s.trim()); let s = '';
  if (all.length > 1) for (const v of all) { const next = s + (s ? ' | ' : '') + v; if (next.length + 4 > room) break; s = next; } return s ? s + ' | …' : type.slice(0, Math.max(1, room - 1)) + '…';
};
const fit = (t, size, room) => { if (SV.wide(t, size) <= room) return t; while (t.length > 1 && SV.wide(t + '…', size) > room) t = t.slice(0, -1); return t + '…'; };
const drawLine = (S, l, i) => { const [a, b] = [l.pts[0], l.pts.at(-1)]; return `<g class="rel p${S.model.types.get(l.to).hue}${l.status === 'removed' ? ' gone' : ''}${l.planned ? ' planned' : ''}" data-rel="${i}"><path d="${bend(l.pts)}"/>${l.near ? `<g transform="translate(${f(a[0])} ${f(a[1])})">${MARKS[l.near](l.out)}</g>` : ''}<g transform="translate(${f(b[0])} ${f(b[1])})">${MARKS[l.far](l.in)}</g></g>`; };
const drawCard = (S, c) => {
  const t = c.type, links = new Set(S.lines.filter(l => l.from === c.name).map(l => l.row));
  return `<g class="card${t.status === 'added' || t.status === 'removed' ? ' ' + t.status : ''}${SV.awayType(S.model, c.name, S.step) ? ' planned' : ''}" data-type="${esc(c.name)}" transform="translate(${f(c.x)} ${f(c.y)})"><rect class="sheet" width="${c.w}" height="${c.h}" rx="10"/><rect class="h${t.hue}" y="10" width="5" height="${c.h - 20}"/>`
    + `<g transform="translate(${c.w - 29} 33) scale(.62)">${SV.glyph(S.model, c.name, 1)}</g><text class="title" x="18" y="28">${esc(fit(c.name, 17, c.w - 74))}</text>${t.origin ? `<text class="from" x="18" y="${28 + SUB}">${esc(fit('from ' + t.origin, 12.5, c.w - 74))}</text>` : ''}`
    + c.rows.map((x, i) => {
      const later = x.planned && SV.awayType(S.model, null, S.step, x), y = c.head + i * ROW, name = fit(x.name, 14, c.w * .55), type = cut(x.type, Math.floor((c.w - 46 - SV.wide(name, 15)) / 7.25));
      return `<g class="field${x.status ? ' ' + x.status : ''}${links.has(i) ? ' ref' : ''}${later ? ' planned' : ''}">${type !== x.type || name !== x.name || later ? `<title>${esc(`${x.name}: ${x.type}${later ? `. Not built yet${x.planned === true ? '' : `: ${x.planned}`}` : ''}`)}</title>` : ''}${x.status === 'added' ? `<rect class="new" x="10" y="${y + 1}" width="${c.w - 18}" height="${ROW - 2}" rx="5"/>` : ''}<text x="18" y="${y + 17}">${esc(name)}</text><text class="is" x="${c.w - 14}" y="${y + 17}" text-anchor="end">${esc(type)}</text></g>`;
    }).join('') + '</g>';
};
const drawFrame = g => `<g class="frame"><rect x="${f(g.x)}" y="${f(g.y)}" width="${f(g.w)}" height="${f(g.h)}" rx="16"/><text x="${f(g.x + EDGE)}" y="${f(g.y + 24)}">${esc(fit(g.name, 16, g.w - 2 * EDGE))}</text></g>`;
SV.drawData = S => `${S.frames.length ? `<g>${S.frames.map(drawFrame).join('')}</g>` : ''}<g>${S.lines.map((l, i) => drawLine(S, l, i)).join('')}</g><g>${S.cards.map(c => drawCard(S, c)).join('')}</g>`;
}
