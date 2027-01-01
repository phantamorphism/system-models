// --put, as somebody types it: a file into the server that runs, again when it has changed, and what is refused. Both servers have it.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x ?? ''); throw new Error(s); } console.log('ok', s); };
const TEXT = 'system Corner shop\n\nentity Order\n  id: id\n\nserver Shop\n  process Till\ndatabase Orders\n\nflow Sell every 4s\n  Till -> Orders: Order\n';

/** unread: what becomes of a text with a line that can't be read, "stored" or "refused" */
export async function puts({ client, base, start, unread }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'system-models-put-')), write = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  const put = (file, port = new URL(base).port) => new Promise(r => execFile(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(new URL(start, import.meta.url)), '--put', file, '--port', port], { env: { ...process.env, INIT_CWD: dir } }, (e, out, err) => r({ code: e ? e.code : 0, said: out + err })));
  const all = async name => (await client.content(name))?.markup ?? null, count = async name => (await client.changes(name)).length;
  try {
    write('Corner Shop.txt', TEXT); let r = await put('Corner Shop.txt');
    ok(r.code === 0 && /corner-shop is there/.test(r.said) && r.said.includes('#doc=corner-shop&') && /Till/.test(await all('corner-shop')) && (await client.get('corner-shop')).title === 'Corner shop', 'one command puts a file into the server that runs', r);
    const before = await count('corner-shop'); r = await put('Corner Shop.txt'); ok(r.code === 0 && /has this text already/.test(r.said) && await count('corner-shop') === before, 'the same file again changes nothing', r);
    write('Corner Shop.txt', TEXT.replaceAll('Orders', 'Order book')); r = await put('Corner Shop.txt'); ok(r.code === 0 && /has the new text/.test(r.said) && /Order book/.test(await all('corner-shop')) && await count('corner-shop') === before + 1, 'and with other words in it, it is one change to the same document', r);
    write('half.txt', `${TEXT}What?\n`); r = await put('half.txt'); ok(/line 12 "What\?"/.test(r.said) && (r.code === 0) === (unread === 'stored') && !!(await client.get('half')) === (unread === 'stored'), `a line that can't be read is told, and the file is ${unread}`, r);
    if (unread === 'refused') ok(!(await client.list({ deleted: true })).some(d => d.name === 'half'), 'and leaves nothing behind');
    await client.create({ name: 'notes', type: 'html', title: 'Notes' }); write('notes.txt', TEXT); write('empty.txt', '\n'); await client.delete('corner-shop');
    for (const [file, why, port] of [['notes.txt', /no system model/], ['Corner Shop.txt', /was deleted/], ['empty.txt', /is empty/], ['nothing.txt', /no file/], ['notes.txt', /Start it with "npm run/, '9']]) { r = await put(file, port); if (r.code !== 1 || !why.test(r.said)) ok(false, `${file} is refused`, r); }
    ok(true, 'a name that something else has, a deleted document, no file, and no server are each said in words');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
