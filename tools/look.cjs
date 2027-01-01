// Checks one document and draws it: node tools/look.cjs packages/examples/systems/chat.after.txt /tmp/out [light|dark] [--flow "Buy"] [--before packages/examples/systems/chat.before.txt] [--built] [--does "Orders due"]
// --step "Web shop" draws it as it is after that step of its plan (or a number, or today), and --step each draws the top once for every step. --built is --step today. --hide leaves out what isn't there then.
// Other documents are found in the folder of the one it draws first, and then in packages/examples as they stand, so nothing needs building.
const fs = require('fs'), path = require('path'), T = require('./still.cjs'), { beside } = require('./beside.cjs'), SV = T.load();
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a.splice(i, 2)[1]; }, flow = opt('flow'), does = opt('does'), was = opt('before'), flag = k => a.includes(k) && !!a.splice(a.indexOf(k), 1), built = flag('--built'), hide = flag('--hide'), to = opt('step'), [file, dir = '/tmp/look', theme = 'light'] = a;
const near = beside(SV, file), text = fs.readFileSync(file, 'utf8'), shelf = require('../packages/examples/read.js').shelf();
const all = new Map([...shelf, ...near.docs]), earlier = was && new Map([...shelf, ...beside(SV, was, 'before').docs]);
for (const t of near.twice) if (text.includes(t.name)) console.log(`${t.used} and ${t.left} are both called ${t.name}. This reads ${t.used}`);
const m = was ? SV.diff(fs.readFileSync(was, 'utf8'), text, earlier, all) : SV.parse(text, { docs: all });
console.log(m.errors.length ? 'TO FIX\n' + m.errors.map(e => `  line ${e.line}: ${e.msg}`).join('\n') : 'reads cleanly'); if (m.notices.length) console.log('WORTH A LOOK\n' + m.notices.map(n => '  ' + n.msg).join('\n'));
if (was) console.log('CHANGES\n' + m.changes.map(c => `  ${c.s}: ${c.text}. ${c.sub}`).join('\n'));
const points = SV.points(m), each = to === 'each', at = each ? null : to === null ? built ? 0 : null : SV.point(m, /^\d+$/.test(to) ? +to : to);
if (to !== null && !each && at === null) { console.log(`no step called ${to}. There is ${(points.length ? points : ['Today']).join(', ')}`); process.exit(1); }
const run = step => { const sim = new SV.Sim(m, { step }); for (let i = 0; i < 90 * 30; i++) sim.step(1 / 30); return sim; };
const tell = (sim, step, head = '') => {
  if (Object.keys(sim.tale).length) console.log(head + 'IN 90 SECONDS', JSON.stringify(sim.tale));
  const quiet = [...new Set(m.links.filter(l => !l.dead && l.status !== 'removed' && (step === null || !SV.awayLine(m, l, step))).map(l => l.to))].filter(n => !sim.got[n]); if (quiet.length) console.log(head + 'NEVER REACHED', quiet.join(', '));
};
fs.mkdirSync(dir, { recursive: true });
const draw = (view, name, sim, step) => { const s = view.does ? SV.designScene(m, view.does) : SV.scene(hide ? SV.asOf(m, step) : m, view, !!was, step); if (was && !view.does) SV.countChanges(s); const held = i => i.node.act === 'queue' ? SV.heldCubes(sim.held(i.name)) : i.node.nat && i.node.nat.works ? SV.inLine(sim.queued(i.name)) : '';
  const out = path.join(dir, name.replace(/[^\w]+/g, '-') + '.png'); T.png(out, SV.DEFS + SV.drawGround(s) + [...s.items.values()].sort((x, y) => x.d - y.d).map(i => SV.drawItem(s, i, held(i))).join('') + `<g class="labels">${SV.drawLabels(s, { x: 0, y: 0, k: 1 })}</g>`, s.box, 1400, theme); console.log('drew', out); };
const entities = () => { if (!SV.entities(m).some(t => t.fields.length)) return; const s = SV.dataScene(m, !!was, at), out = path.join(dir, 'data-model.png'); T.png(out, SV.DEFS + SV.drawData(s), s.box, Math.min(2400, Math.round(s.box[2] * 1.5)), theme); console.log('drew', out); };
if (each) for (const [i, name] of (points.length ? points : ['Today']).entries()) { const { comes, goes } = SV.moves(m, i), sim = run(i); console.log([name.toUpperCase(), comes.length && `new: ${comes.join(', ')}`, goes.length && `gone: ${goes.join(', ')}`].filter(Boolean).join('. ')); tell(sim, i, '  '); draw({ at: null, flow: null }, `${i} ${name}`, sim, i); }
else {
  const sim = run(at), go = (view, name) => draw(view, name, sim, at), there = hide ? SV.asOf(m, at) : m; tell(sim, at);
  if (does) go({ at: null, flow: null, does }, 'does ' + does); else if (flow) go({ at: null, flow }, 'flow ' + flow); else { go({ at: null, flow: null }, 'top'); entities(); for (const n of there.nodes.values()) if (n.children.length && m.kind !== 'library') go({ at: n.name, flow: null }, n.name); }
}
