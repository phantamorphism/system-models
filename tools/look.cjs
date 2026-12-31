// Checks one document and draws it: node tools/look.cjs systems/chat.after.txt /tmp/out [light|dark] [--flow "Buy"] [--before systems/chat.before.txt]
// Other documents are read from systems/ as they stand, so nothing needs building.
const fs = require('fs'), path = require('path'), T = require('../test/still.cjs'), SV = T.load();
const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i < 0 ? null : a.splice(i, 2)[1]; }, flow = opt('flow'), was = opt('before'), [file, dir = '/tmp/look', theme = 'light'] = a;
const all = new Map(), S = path.join(__dirname, '../systems'); for (const f of fs.readdirSync(S)) if (/\.txt$/.test(f) && !/\.before\.txt$/.test(f)) { const text = fs.readFileSync(path.join(S, f), 'utf8'), n = SV.docName(text); all.set(n.name, { kind: n.kind, text }); }
const text = fs.readFileSync(file, 'utf8'); { const n = SV.docName(text); all.set(n.name, { kind: n.kind, text }); }
const m = was ? SV.diff(fs.readFileSync(was, 'utf8'), text, all, all) : SV.parse(text, { docs: all });
console.log(m.errors.length ? 'TO FIX\n' + m.errors.map(e => `  line ${e.line}: ${e.msg}`).join('\n') : 'reads cleanly'); if (m.notices.length) console.log('WORTH A LOOK\n' + m.notices.map(n => '  ' + n.msg).join('\n'));
if (was) console.log('CHANGES\n' + m.changes.map(c => `  ${c.s}: ${c.text}. ${c.sub}`).join('\n'));
const sim = new SV.Sim(m); for (let i = 0; i < 90 * 30; i++) sim.step(1 / 30); if (Object.keys(sim.tale).length) console.log('IN 90 SECONDS', JSON.stringify(sim.tale));
const quiet = [...new Set(m.links.filter(l => !l.dead && l.status !== 'removed').map(l => l.to))].filter(n => !sim.got[n]); if (quiet.length) console.log('NEVER REACHED', quiet.join(', '));
fs.mkdirSync(dir, { recursive: true });
const draw = (view, name) => { const s = SV.scene(m, view, !!was); if (was) SV.countChanges(s); const held = i => i.node.act === 'queue' ? SV.heldCubes(sim.held(i.name)) : i.node.nat && i.node.nat.works ? SV.inLine(sim.queued(i.name)) : '';
  const out = path.join(dir, name.replace(/[^\w]+/g, '-') + '.png'); T.png(out, SV.DEFS + SV.drawGround(s) + [...s.items.values()].sort((x, y) => x.d - y.d).map(i => SV.drawItem(s, i, held(i))).join('') + `<g class="labels">${SV.drawLabels(s, { x: 0, y: 0, k: 1 })}</g>`, s.box, 1400, theme); console.log('drew', out); };
if (flow) draw({ at: null, flow }, 'flow ' + flow); else { draw({ at: null, flow: null }, 'top'); for (const n of m.nodes.values()) if (n.children.length && m.kind !== 'library') draw({ at: n.name, flow: null }, n.name); }
