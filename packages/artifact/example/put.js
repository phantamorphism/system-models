// Puts one text file into a server that runs already: "npm run artifacts -- --put shop.txt", and the same for "npm run blueprint".
// The document is called what the file is called. If there is one of that name, it gets the new text, as a change like any other,
// so its history stays and an earlier version can be brought back. Nothing is built here, because a server that runs would take
// that for a change.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** start: the command that starts the server. vars: where its secret is. tool: what writes a whole text. client: gives the client of artifacts. */
export async function put(file, { port, start, vars, tool, client }) {
  const stop = why => { console.error(why); process.exit(1); }, base = `http://localhost:${port}`;
  if (!file || file.startsWith('--')) stop('Name the file to put in, such as --put shop.txt');
  const at = path.resolve(process.env.INIT_CWD ?? '.', file); // where the command was typed. npm itself goes to the top of the repository
  if (!fs.statSync(at, { throwIfNoEntry: false })?.isFile()) stop(`There is no file ${at}`);
  const text = fs.readFileSync(at, 'utf8').replace(/^\uFEFF/, ''), name = path.parse(at).name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 80).replace(/^-|-$/g, '');
  if (!text.trim()) stop(`${at} is empty.`);
  if (!name) stop('A document is called what its file is called, so that needs a letter from a to z or a digit in it.');
  if (!await fetch(`${base}/view`).then(r => r.ok, () => false)) stop(`Nothing that takes documents runs on port ${port}. Start it with "${start}", or say with --port where it is.`);
  const secret = fs.existsSync(vars) && /^ARTIFACTS_SECRET\s*=\s*"?([^"\s]+)/m.exec(fs.readFileSync(vars, 'utf8'))?.[1], other = `What runs on port ${port} wasn't started from here with "${start}", so this can't put anything in it.`;
  if (!secret) stop(other);
  const { Artifacts } = await client().catch(() => stop(`artifacts isn't there any more. Stop the server and start it again with "${start}".`)), all = new Artifacts({ url: base, secret }), me = { id: 'me', name: os.userInfo().username }, mine = all.as(me);
  const had = await all.get(name).catch(e => stop(e.status === 401 ? other : e.message));
  if (had && had.type !== 'systemmodel') stop(`There is a document called ${name} already, and it is no system model. Give the file another name.`);
  if (had?.deleted) stop(`A document called ${name} was deleted, and can still be brought back. Do that first, or give the file another name.`);
  if (!had) await all.create({ name, type: 'systemmodel', title: path.parse(at).name.slice(0, 190), access: { everyone: 'manage' } }).catch(e => stop(e.message));
  const { ok, code, text: said } = await mine.call(tool, { artifact: name, text });
  if (!ok && code !== 'no_change') { if (!had) await all.delete(name, { forever: true }); stop(`${had ? 'Nothing was changed' : 'Nothing was put in'}. ${said}`); }
  console.log(`\n  ${code === 'no_change' ? `${name} has this text already.` : `${name} ${had ? 'has the new text' : 'is there'}. ${said.replace(/\n/g, '\n  ')}`}\n\n  Good for a week:\n  ${await all.link(me, { document: name, seconds: 7 * 24 * 3600 })}\n`);
}
