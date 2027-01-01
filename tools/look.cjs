// Checks one document and draws it: node tools/look.cjs packages/examples/systems/chat.after.txt /tmp/out [light|dark] [--flow "Buy"] [--before packages/examples/systems/chat.before.txt] [--built] [--does "Orders due"]
// Other documents are found in the folder of the one it draws first, and then in packages/examples as they stand, so nothing needs building.
const fs = require('fs'), path = require('path'), T = require('./still.cjs'), { beside } = require('./beside.cjs'), SV = T.load();
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a.splice(i, 2)[1]; }, flow = opt('flow'), does = opt('does'), was = opt('before'), built = a.includes('--built') && !!a.splice(a.indexOf('--built'), 1), [file, dir = '/tmp/look', theme = 'light'] = a;
const near = beside(SV, file), text = fs.readFileSync(file, 'utf8'), shelf = require('../packages/examples/read.js').shelf();
const all = new Map([...shelf, ...near.docs]), earlier = was && new Map([...shelf, ...beside(SV, was, 'before').docs]);
for (const t of near.twice) if (text.includes(t.name)) console.log(`${t.used} and ${t.left} are both called ${t.name}. This reads ${t.used}`);
const m = was ? SV.diff(fs.readFileSync(was, 'utf8'), text, earlier, all) : SV.parse(text, { docs: all });
console.log(m.errors.length ? 'TO FIX\n' + m.errors.map(e => `  line ${e.line}: ${e.msg}`).join('\n') : 'reads cleanly'); if (m.notices.length) console.log('WORTH A LOOK\n' + m.notices.map(n => '  ' + n.msg).join('\n'));
if (was) console.log('CHANGES\n' + m.changes.map(c => `  ${c.s}: ${c.text}. ${c.sub}`).join('\n'));
const sim = new SV.Sim(m, { built }); for (let i = 0; i < 90 * 30; i++) sim.step(1 / 30); if (Object.keys(sim.tale).length) console.log('IN 90 SECONDS', JSON.stringify(sim.tale));
const quiet = [...new Set(m.links.filter(l => !l.dead && l.status !== 'removed').map(l => l.to))].filter(n => !sim.got[n]); if (quiet.length) console.log('NEVER REACHED', quiet.join(', '));
fs.mkdirSync(dir, { recursive: true });
const draw = (view, name) => { const s = view.does ? SV.designScene(m, view.does) : SV.scene(m, view, !!was); if (was && !view.does) SV.countChanges(s); const held = i => i.node.act === 'queue' ? SV.heldCubes(sim.held(i.name)) : i.node.nat && i.node.nat.works ? SV.inLine(sim.queued(i.name)) : '';
  const out = path.join(dir, name.replace(/[^\w]+/g, '-') + '.png'); T.png(out, SV.DEFS + SV.drawGround(s) + [...s.items.values()].sort((x, y) => x.d - y.d).map(i => SV.drawItem(s, i, held(i))).join('') + `<g class="labels">${SV.drawLabels(s, { x: 0, y: 0, k: 1 })}</g>`, s.box, 1400, theme); console.log('drew', out); };
const entities = () => { if (!SV.entities(m).some(t => t.fields.length)) return; const s = SV.dataScene(m, !!was), out = path.join(dir, 'data-model.png'); T.png(out, SV.DEFS + SV.drawData(s), s.box, Math.min(2400, Math.round(s.box[2] * 1.5)), theme); console.log('drew', out); };
if (does) draw({ at: null, flow: null, does }, 'does ' + does); else if (flow) draw({ at: null, flow }, 'flow ' + flow); else { draw({ at: null, flow: null }, 'top'); entities(); for (const n of m.nodes.values()) if (n.children.length && m.kind !== 'library') draw({ at: n.name, flow: null }, n.name); }
