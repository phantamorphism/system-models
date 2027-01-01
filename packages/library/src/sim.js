// Runs the flows. It knows nothing of levels: the same Photo 12 is on its way whichever level you look at.
// It also acts out what parts are like: things fail, are tried again, turn up twice, wait in line or are read too early.
// Nothing goes missing because there is much of it. What finds a flow busy waits, and when more than a few wait the flow runs
// several times at once. HOLD only keeps a page that is open for days from filling up, and what it leaves out is told.
const CALM = 6, AT_ONCE = 6, LINE = 8, HOLD = 500;
import { SV } from './sv.js';
SV.Sim = class {
  constructor(m, { built = false, step = built ? 0 : null } = {}) { // step: as it is at that point of the plan, without what isn't built yet or is gone by then. Whatever waits for that never happens. built: as it is today
    this.m = m; this.off = step === null ? () => false : l => !!SV.awayLine(m, l, step); this.flows = step === null ? m.flows : m.flows.filter(f => !SV.awayFlow(m, f, step)); this.t = 0; this.q = []; this.tokens = []; this.count = {}; this.uid = 0; this.hits = []; this.waiting = {}; this.got = {}; this.last = {};
    this.stale = {}; this.line = {}; this.busy = {}; this.fresh = {}; this.sent = {}; this.came = {}; this.tale = {};
    this.flows.forEach((f, i) => { f.runs = 0; f.busy = 0; f.wait = []; f.seen = 0; if (f.every) this.later(.1 + i * .9, () => this.tick(f)); });
  }
  later(d, fn) { const e = { at: this.t + d, fn }; let i = this.q.length; while (i && this.q[i - 1].at > e.at) i--; this.q.splice(i, 0, e); }
  tick(f) { if (f.steps.length) this.start(f, {}); this.later(f.every, () => this.tick(f)); }
  start(f, ents, old) { const run = { f, ents, old: new Set(old || []), n: f.runs++, open: 1 }; f.busy++; f.steps.forEach((s, i) => { if (s.pred === null) this.send(run, i); }); this.close(run); }
  close(run) { if (--run.open) return; const f = run.f; f.busy--; if (f.when) this.next(f); }
  next(f) { while (f.wait.length && f.busy < (f.wait.length > CALM ? AT_ONCE : 1)) this.start(f, ...f.wait.shift()); }
  // Who holds a trait for what arrives here: this part, or something around it that the line crosses into.
  host(to, from, trait) { const out = SV.up(this.m, from); return SV.up(this.m, to).find(n => !out.includes(n) && this.nat(n)[trait]) || to; }
  nat(n) { return this.m.nodes.get(n).nat || {}; }
  hue(link) { return this.m.types.get(link.type).hue; }
  tell(n, what) { const t = this.tale[n] = this.tale[n] || {}; t[what] = (t[what] || 0) + 1; }
  hit(node, hue, said) { this.hits.push({ node, t: this.t, hue, said }); if (this.hits.length > 80) this.hits.splice(0, 40); }
  thing(run, s) {
    const t = this.m.types.get(s.type), key = t.entity || t.name; let x = run.ents[key];
    if (!x || s.fresh) x = run.ents[key] = { id: this.count[key] = (this.count[key] || 0) + 1, key, marks: [], fired: new Set() };
    for (const k of s.marks) if (!x.marks.includes(k)) x.marks = [...x.marks, k];
    return x;
  }
  leave(from, x) { const q = this.waiting[from], j = q ? q.findIndex(w => w.x === x) : -1; if (j >= 0) { q.splice(j, 1); this.hit(from, null); } }
  fly(link, x, more, land) { this.tokens.push({ uid: ++this.uid, link, type: link.type, id: x.id, marks: x.marks, t0: this.t, dur: link.kind === 'stream' ? 1.5 : 1.7, ...more, land }); }
  send(run, i) {
    const s = run.f.steps[i], ways = s.links.filter(l => !this.off(l)); if (!ways.length) return;
    const link = ways[Math.floor(run.n / 6) % ways.length], from = this.nat(link.from), read = link.kind === 'read'; run.open++;
    const go = () => {
      const x = this.thing(run, s), late = read && this.fresh[link.from + '|' + x.key] > this.t, info = { flow: run.f.name, step: i }; this.leave(link.from, x);
      if (late) { this.tell(link.from, 'old'); run.old.add(x.key); } else if (read) { if (this.stale[link.from + '|' + x.key]) run.old.add(x.key); else run.old.delete(x.key); }
      info.old = run.old.has(x.key); if (!read && this.nat(link.to).lag) this.fresh[link.to + '|' + x.key] = this.t + 60;
      this.fly(link, x, info, () => read ? this.land(run, i, link, x) : this.arrive(run, i, link, x));
      // A sender that promises "at least once" now and then sends the same thing again.
      const n = this.sent[link.key] = (this.sent[link.key] || 0) + 1;
      if (!read && from.delivers === 'at least once' && n % 6 === 3) this.later(1.1, () => this.fly(link, x, { ...info, again: true }, () => this.twice(run, i, link)));
    };
    if (read) this.tokens.push({ uid: ++this.uid, link, flow: run.f.name, step: i, ask: true, type: link.type, t0: this.t, dur: .9, land: () => { this.hit(link.from, -1); go(); } }); else go();
  }
  twice(run, i, link) { // the same thing, a second time. Unless that is safe, everything after it happens again too
    const safe = SV.up(this.m, link.to).some(n => this.nat(n).repeat); this.hit(link.to, safe ? -1 : this.hue(link), safe ? 'Seen it' : 'Twice'); this.tell(link.to, safe ? 'seen' : 'twice');
    if (!safe) run.f.steps.forEach((s, j) => { if (s.pred !== i || s.kind === 'read') return; const l = s.links.find(l => !this.off(l)); if (!l) return; this.fly(l, this.thing(run, s), { flow: run.f.name, step: j, again: true }, () => { this.hit(l.to, this.hue(l), 'Twice'); this.tell(l.to, 'twice'); }); });
  }
  arrive(run, i, link, x) { // waits its turn, if whoever takes it works on a few at a time
    const to = this.host(link.to, link.from, 'works'), n = this.nat(to); if (!n.works) return this.take(run, i, link, x, 1);
    const most = n.works * (n.copies || 1), line = this.line[to] = this.line[to] || [], who = this.which(run, x, n.each, to), busy = this.busy; // one for each order has its own turn for each of them
    const work = () => { busy[who] = (busy[who] || 0) + 1; this.later(1.1, () => { if (!--busy[who]) delete busy[who]; const j = line.findIndex(w => w.who === who), [next] = j < 0 ? [] : line.splice(j, 1); this.hit(to, null); if (next) next.work(); }); this.take(run, i, link, x, 1); };
    if ((busy[who] || 0) < most) return work();
    if (line.length < HOLD) { line.push({ who, work, hue: this.hue(link) }); this.hit(to, null); this.tell(to, 'waited'); } else { this.tell(to, 'skipped'); this.close(run); }
  }
  which(run, x, each, to) { if (!each) return to; const key = this.m.types.get(each)?.entity || each, id = x.key === key ? x.id : run.ents[key]?.id; return id === undefined ? to : `${to}|${id}`; }
  take(run, i, link, x, go) { // or drops it, and what happens then depends on who sent it
    const to = this.host(link.to, link.from, 'fails'), n = this.nat(to), from = this.nat(link.from), stubborn = from.keeps && from.retries === undefined; if (go === 1) this.came[to] = (this.came[to] || 0) + 1;
    const nth = n.fails ? this.came[to] / n.fails : .5, bad = go > 1 || Number.isInteger(nth), hopeless = !stubborn && Number.isInteger(nth) && nth % 2 === 0;
    if (!bad || go > 1 && !(link.bad && link.bad.has(x))) { if (go > 1) this.tell(to, 'recovered'); return this.land(run, i, link, x); }
    if (go === 1 && hopeless) (link.bad = link.bad || new WeakSet()).add(x);
    this.hit(to, 'x', 'Failed'); this.tell(to, 'failed');
    const most = Math.min(4, from.retries ?? (from.keeps ? 4 : 0));
    if (go <= most) return this.later(.9, () => this.fly(link, x, { flow: run.f.name, step: i, again: true }, () => this.take(run, i, link, x, go + 1)));
    const dead = from.dead && this.m.links.find(l => l.dead && !this.off(l) && l.from === link.from && l.type === link.type);
    if (dead) { this.tell(link.from, 'dead'); this.fly(dead, x, { flow: run.f.name, dead: true }, () => { this.got[dead.to] = (this.got[dead.to] || 0) + 1; this.last[dead.to] = { type: link.type, id: x.id, key: x.key }; this.hit(dead.to, this.hue(link)); this.hold(dead, x); this.fire(run, dead, x); }); }
    else { this.tell(to, 'lost'); this.hit(to, 'x', 'Lost'); }
    this.close(run);
  }
  hold(link, x) { if (this.m.nodes.get(link.to).act !== 'queue') return; const q = this.waiting[link.to] = this.waiting[link.to] || []; q.push({ x, hue: this.hue(link) }); if (q.length > 5) q.shift(); }
  land(run, i, link, x) {
    const n = this.m.nodes.get(link.to), kind = n.act; this.hit(link.to, this.hue(link));
    this.got[link.to] = (this.got[link.to] || 0) + 1; this.last[link.to] = { type: link.type, id: x.id, key: x.key };
    const k = link.to + '|' + x.key; this.hold(link, x); if (n.nat && n.nat.lag && link.kind !== 'read') this.fresh[k] = this.t + n.nat.lag;
    if (link.kind !== 'read') { this.stale[k] = run.old.has(x.key); if (this.stale[k]) this.tell(link.to, 'stale'); }
    this.fire(run, link, x);
    this.later(kind === 'step' ? .12 : .4, () => { run.f.steps.forEach((s, j) => { if (s.pred === i) this.send(run, j); }); this.close(run); });
  }
  fire(run, link, x) { // starts whatever waits for this to arrive
    const kind = this.m.nodes.get(link.to).act;
    for (const f of this.flows) if (f !== run.f && f.when && f.steps.length && f.when.node === link.to && f.when.type === link.type && !x.fired.has(f)) {
      x.fired.add(f); if (f.seen++ % f.when.nth) continue; const ents = { ...run.ents };
      if (f.when.after) this.later(f.when.after, () => { this.hit(link.to, -1, 'Wakes'); this.start(f, ents, run.old); });
      else if (f.busy) { if (f.wait.length < HOLD) { f.wait.push([ents, run.old]); this.next(f); } else this.tell(link.to, 'skipped'); } else { f.busy++; this.later(kind === 'queue' ? 1.4 : .35, () => { f.busy--; this.start(f, ents, run.old); this.next(f); }); }
    }
  }
  step(dt) {
    this.t += dt; let again = true;
    while (again) {
      again = false; while (this.q.length && this.q[0].at <= this.t) { this.q.shift().fn(); again = true; }
      const over = this.tokens.filter(k => k.t0 + k.dur <= this.t); if (over.length) { this.tokens = this.tokens.filter(k => !over.includes(k)); over.forEach(k => k.land()); }
    }
  }
  held(name) { return (this.waiting[name] || []).map(w => w.hue); }
  queued(name) { return (this.line[name] || []).slice(0, LINE).map(w => w.hue); }
  left() { const out = {}; for (const f of this.flows) if (f.when && f.wait.length) out[f.when.node] = (out[f.when.node] || 0) + f.wait.length; for (const n in this.line) if (this.line[n].length) out[n] = (out[n] || 0) + this.line[n].length; return out; } // what still waits for its turn, by where it waits
};
