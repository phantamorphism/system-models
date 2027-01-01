// Checks tools/read-code.cjs on a few made-up source files. Needs TYPESCRIPT and RESVG, or both packages installed.
const fs = require('fs'), os = require('os'), path = require('path');
const { readCode } = require('../read-code.cjs'), SV = require('../still.cjs').load();
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : x); process.exitCode = 1; throw new Error(s); } console.log('ok', s); };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'read-code-'));
const put = (name, files) => { const d = path.join(root, name); for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), t); } return d; };
const model = r => SV.parse('system T\n' + r.text), tie = (m, a, b, kind = 'uses') => m.ties.some(t => t.kind === kind && t.from === a && t.to === b);
try {
  const shop = {
    'booking/index.ts': `export { placeBooking } from './place';\nexport type { BookingStore } from './store';\n`,
    'booking/types.ts': `export interface Booking { id: string; seat: number; paidAt?: Date }\nexport interface BuyOptions { booking: Booking; onDone?: () => void }\n`,
    'booking/store.ts': `import type { Booking } from './types';\nexport interface BookingStore {\n  save(b: Booking): Promise<void>;\n  find(id: string): Promise<Booking | null>;\n}\n`,
    'booking/place.ts': `import type { Booking, BuyOptions } from './types';\nimport type { BookingStore } from './store';\nimport { SoldOut } from '../errors';\n/** Sells one seat. Then more words. */\nexport async function placeBooking(o: BuyOptions, store: BookingStore): Promise<Booking> { return keep(o.booking, store); }\nasync function keep(b: Booking, s: BookingStore) { if (!b) throw new SoldOut(); await s.save(b); return b; }\n`,
    'errors.ts': `export class SoldOut extends Error {}\n`,
    'adapters/pg.ts': `import type { Booking } from '../booking/types';\nimport type { BookingStore } from '../booking';\nimport { query } from '../sql';\nexport class PgStore implements BookingStore {\n  #seen = new Map<string, Booking>();\n  async save(b: Booking) { await query('insert', [b.id]); }\n  async find(id: string) { return null; }\n}\n`,
    'adapters/memory.ts': `import type { Booking } from '../booking/types';\nimport type { BookingStore } from '../booking';\nexport function memoryStore(): BookingStore { return { async save(b: Booking) {}, async find(id: string) { return null; } }; }\n`,
    'sql.ts': `import pg from 'pg';\nimport { pad } from './text';\nexport function query(s: string, a: unknown[]) { return pg.query(pad(s), a); }\n`,
    'text.ts': `export const pad = (s: string) => s.padEnd(9);\n`,
    'server.ts': `import { placeBooking } from './booking';\nimport { PgStore } from './adapters/pg';\nimport { memoryStore } from './adapters/memory';\nimport fs from 'node:fs';\nfs.writeFileSync(${JSON.stringify(path.join(root, 'ran'))}, 'x');\nconst store = process.env.DB ? new PgStore() : memoryStore();\nexport default { async fetch(r: Request) { return placeBooking(await r.json(), store); } };\n`,
    'server.test.ts': `import './server';\nexport class OnlyInTests {}\n`,
  };
  const a = put('a', shop), r = readCode(a, { host: 'worker Shop API' }), m = model(r), said = r.notes.join('\n');
  ok(!m.errors.length, 'what it prints reads cleanly', m.errors.map(e => e.msg).join('\n') + '\n' + r.text);
  ok(!fs.existsSync(path.join(root, 'ran')), 'and nothing in the project was run');
  ok(m.nodes.get('BookingStore').kind === 'interface' && m.nodes.get('BookingStore').methods.map(q => q.name + ': ' + q.sig).join('; ') === 'save: Booking; find: id -> Booking?', 'an interface shows what it asks for', r.text);
  ok(!m.nodes.has('BuyOptions') && m.types.has('BuyOptions') && m.types.get('Booking').fields.some(f => f.name === 'paidAt' && f.type === 'Date?'), 'options with a callback are a type, not an interface');
  ok(tie(m, 'PgStore', 'BookingStore', 'keeps') && tie(m, 'memoryStore', 'BookingStore', 'keeps'), 'a class and a function that builds one both keep it');
  ok(m.nodes.get('PgStore').state.join() === 'seen', 'a class shows what it holds');
  ok(!m.nodes.has('keep') && tie(m, 'placeBooking', 'BookingStore'), 'a private helper is left out, and what it uses is not');
  ok(m.nodes.get('placeBooking').note === 'Sells one seat' && m.nodes.get('placeBooking').takes.join() === 'BuyOptions' && m.nodes.get('placeBooking').gives.join() === 'Booking', 'a function says what it takes and gives');
  ok(m.nodes.get('booking').exposes.sort().join() === 'BookingStore,placeBooking', 'a folder exposes what its index does');
  ok(m.nodes.get('sql.ts').kind === 'module' && !m.nodes.get('sql.ts').children.length && tie(m, 'PgStore', 'sql.ts'), 'a file of helpers that reaches a package is one closed block');
  ok(!m.nodes.has('text.ts') && /pad/.test(said) && !m.nodes.has('SoldOut') && /SoldOut/.test(said), 'helpers that touch nothing and kinds of error are left out, and it says so', said);
  ok(tie(m, 'server handlers', 'placeBooking') && !/OnlyInTests/.test(r.text), 'a default export that answers requests is an entry, and tests are not read');
  ok(!m.notices.length || m.notices.every(n => !/reaches past/.test(n.msg)), 'using a folder through its index reaches past nothing', m.notices.map(n => n.msg).join('\n'));

  const f = readCode(a, { host: 'worker Shop API', files: 'src' }), mf = model(f), file = n => mf.nodes.get(n).file, line = (rel, w) => shop[rel].split('\n').findIndex(x => x.includes(w)) + 1;
  ok(!mf.errors.length && file('PgStore') === `src/adapters/pg.ts:${line('adapters/pg.ts', 'class PgStore')}` && file('BookingStore').startsWith('src/booking/') && mf.nodes.get('BookingStore').methods.length === 2, 'with --files every part says where it is', f.text);
  ok([...mf.nodes.values()].every(n => n.file || n.name === 'Shop API') && f.text.split('\n').filter(x => !/^ +file: src\//.test(x)).join('\n') === r.text, 'and the rest is as it was', f.text);
  const web = model(readCode(a, { host: 'worker Shop API', files: 'https://example.com/shop/src' })); ok(SV.placeOf(web, 'PgStore').url === `https://example.com/shop/src/adapters/pg.ts#L${line('adapters/pg.ts', 'class PgStore')}`, 'after an address they lead there', SV.placeOf(web, 'PgStore'));

  const b = put('b', { ...shop, 'refunds.ts': `import { PgStore } from './adapters/pg';\nimport type { Booking } from './booking/types';\nexport async function refund(b: Booking) { await new PgStore().save(b); }\n`, 'server.ts': shop['server.ts'].replace("import fs", "import { refund } from './refunds';\nimport fs").replace('return placeBooking', 'if (r.method === "DELETE") return refund(await r.json()); return placeBooking') });
  const o = { host: 'worker Shop API' }, d = SV.diff('system T\n' + readCode(a, { ...o, with: b }).text, 'system T\n' + readCode(b, { ...o, with: a }).text);
  ok(!d.errors.length && d.fresh.some(n => /refund uses PgStore directly, past BookingStore/.test(n.msg)), 'a change that goes round the interface is worth a look', d.fresh.map(n => n.msg).join('\n'));
  ok(!d.changes.some(c => c.s === 'removed' || (c.node && !['refunds.ts', 'refund'].includes(c.node))), 'and nothing else is reported as changed', d.changes.map(c => c.s + ' ' + c.text));

  const big = {}; for (let i = 0; i < 90; i++) big[`area${i % 9}/part${i}.ts`] = `import { Part${(i * 7 + 1) % 90} } from '../area${((i * 7 + 1) % 90) % 9}/part${(i * 7 + 1) % 90}';\nexport interface Asks${i} { go(n: number): void }\nexport class Part${i} implements Asks${i} { go(n: number) { new Part${(i * 7 + 1) % 90}().go(n); } }\nexport function help${i}() { return new Part${i}(); }\n`;
  const c = put('c', big), rb = readCode(c), mb = model(rb), host = mb.nodes.get('Program'), kids = n => mb.nodes.get(n).children, level = n => kids(n).reduce((s, k) => s + (kids(k).length || 1), 0);
  ok(!mb.errors.length && [...mb.nodes.keys()].filter(n => kids(n).length).every(n => level(n) <= 25), 'a large project never puts more than 25 parts on a level', [...mb.nodes.keys()].map(n => n + ' ' + level(n)).join('\n'));
  ok(host.children.length === 9 && /folded/.test(rb.notes.join()), 'it keeps every area, and says what it folded', host.children.join());
  ok(!/area[1-9]/.test(readCode(c, { only: 'area0/**' }).text), '--only reads what it is told to');
  console.log('all good');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
