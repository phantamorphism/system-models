// Starts artifacts on this machine with system models as a type, and puts in two documents the first time.
//   npm run artifacts                 from the top of the repository. --port 9000 for another port
//                                     --state <folder> for documents kept somewhere else
//   npm run artifacts -- --put <file> puts a text file into the one that runs already, see put.js. --port if it isn't on 8798
//   npm run artifacts -- --check      runs test/server.mjs against a server of its own instead, and stops
// One process holds it all: the helper that runs Claude Code or Codex for the chat lives in this one, and the server is on a
// leash from here. So however this one ends, nothing stays behind.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { artifacts } from './artifacts.js';
import { documents } from '../../examples/read.js';
import { put } from './put.js';

const at = f => fileURLToPath(new URL(f, import.meta.url)), args = process.argv.slice(2), check = args.includes('--check');
const option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined, port = option('--port') ?? (check ? '8797' : '8798'), base = `http://localhost:${port}`;
if (args.includes('--put')) { await put(option('--put'), { port, start: 'npm run artifacts', vars: at('.dev.vars'), tool: 'artifact_systemmodel_write', client: () => import('artifacts/client') }); process.exit(0); }
const answers = () => fetch(`${base}/view`).then(r => r.ok, () => false);
if (await answers()) { console.error(`Something runs on port ${port} already. Stop that first, or take another port with --port.`); process.exit(1); }
for (const p of ['library', 'examples', 'artifact']) execFileSync(process.execPath, ['build.js'], { cwd: at(`../../${p}`), stdio: 'inherit' });
const dir = artifacts(), from = f => import(pathToFileURL(path.join(dir, f))), { Artifacts } = await from('dist/client.js'), { leashed, startHelper } = await from('dist/helper.js');

// The secret, and whatever else somebody puts there, such as a key for the chat.
const vars = at('.dev.vars'), read = () => fs.existsSync(vars) ? fs.readFileSync(vars, 'utf8') : '', find = () => /^ARTIFACTS_SECRET\s*=\s*"?([^"\s]+)/m.exec(read())?.[1];
if (!find()) fs.writeFileSync(vars, `${read().replace(/[^\n]$/, '$&\n')}ARTIFACTS_SECRET=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
const secret = find(), state = check ? fs.mkdtempSync(path.join(os.tmpdir(), 'system-models-')) : path.resolve(option('--state') ?? at('.wrangler/state'));

// The check talks to a program that plays Claude Code, and to nothing else.
if (check) process.env.PATH = [path.join(dir, 'test/helper/programs'), process.env.PATH].join(path.delimiter);
const helper = await startHelper({ secret }), set = { ARTIFACTS_CHAT_HELPER: helper.address, ...(check && { ARTIFACTS_CHAT: 'claude-code' }) };
// No look-up of where this machine is, and none of wrangler's own pages.
const env = { ...process.env, CLOUDFLARE_CF_FETCH_ENABLED: 'false', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', X_LOCAL_EXPLORER: 'false', X_LOCAL_OBSERVABILITY: 'false' };
const server = leashed(process.execPath, [path.join(dir, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', port, '--persist-to', state, '--show-interactive-dev-session=false', '--log-level', 'warn',
  ...Object.entries(set).flatMap(([k, v]) => ['--var', `${k}:${v}`])], { cwd: at('.'), env });
let result; const stop = code => { result ??= code; server.stdin.end(); };
server.on('exit', async code => { await helper.stop(); if (check) fs.rmSync(state, { recursive: true, force: true }); process.exit(result ?? (code || 1)); });
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => stop(0));
// Stopping npm doesn't reach this process when there is a shell between the two. So when either is gone, this one ends too.
if (process.env.npm_lifecycle_event) {
  const above = [process.ppid];
  try {
    const [, npm, name] = /^\s*(\d+)\s+(.*)/.exec(execFileSync('ps', ['-o', 'ppid=,comm=', '-p', String(process.ppid)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
    if (/(^|[/-])(ba|da|z)?sh\s*$/.test(name)) above.push(Number(npm));
  } catch { /* no ps here, such as on Windows */ }
  const there = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
  setInterval(() => { if (!above.every(there)) stop(0); }, 1000).unref();
}
for (let i = 0; !(await answers()); i++) { if (i > 240) { console.error('The server did not start.'); stop(1); } await new Promise(r => setTimeout(r, 250)); }

const client = new Artifacts({ url: base, secret });
if (check) {
  const { run } = await import('../test/server.mjs');
  stop(await run({ client, base, dir }).then(() => 0, e => { console.error('FAIL', e); return 1; }));
} else {
  const me = { id: 'me', name: os.userInfo().username };
  for (const [name, id] of [['photo-sharing', 'photos'], ['live-chat', 'chat']]) {
    const d = documents.find(x => x.id === id);
    await client.create({ name, type: 'systemmodel', title: d.name, content: `<model>\n<source>\n${d.text}\n</source>\n</model>`, access: { everyone: 'manage' } }).catch(e => { if (e.code !== 'exists') throw e; });
  }
  const { url, headers } = await client.mcp({ agent: 'claude-code', name: 'Claude', for: me });
  const chat = await fetch(`${base}/v1/chat`, { headers: { authorization: `Bearer ${await client.passFor(me, { seconds: 60 })}` } }).then(r => r.json());
  const who = chat.problem ? `The chat can't answer. ${chat.problem}` : chat.name ? `${chat.name} answers in the chat.` : `Nothing answers in the chat yet. Install Claude Code or Codex and sign in, or put a key in ${path.relative(process.cwd(), vars)}, then start this again.`;
  console.log(`\n  Viewer, good for a week:\n  ${await client.link(me, { seconds: 7 * 24 * 3600 })}\n\n  ${who}\n\n  Claude Code, as an agent of ${me.name}, good for 90 days:\n  claude mcp add --scope user --transport http system-models ${url} --header "Authorization: ${headers.Authorization}"\n\n  Stop it with Ctrl-C. Everything is kept in ${path.relative(process.cwd(), state)}.\n`);
}
