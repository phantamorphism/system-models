// Starts artifacts on this machine with system models as a type, and puts in two documents the first time.
//   npm run artifacts                 from the top of the repository. --port 9000 for another port
//   npm run artifacts -- --check      runs test/server.mjs against a server of its own instead, and stops
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artifacts } from './artifacts.js';
import { documents } from '../../examples/read.js';

const at = f => fileURLToPath(new URL(f, import.meta.url)), args = process.argv.slice(2), check = args.includes('--check');
const port = args.includes('--port') ? args[args.indexOf('--port') + 1] : check ? '8797' : '8798', base = `http://localhost:${port}`;
for (const p of ['library', 'examples', 'artifact']) execFileSync(process.execPath, ['build.js'], { cwd: at(`../../${p}`), stdio: 'inherit' });
const dir = artifacts(), { Artifacts } = await import(new URL(`file://${path.join(dir, 'dist/client.js')}`));

const vars = at('.dev.vars'); if (!fs.existsSync(vars)) fs.writeFileSync(vars, `ARTIFACTS_SECRET=${randomBytes(32).toString('hex')}\n`, { mode: 0o600 });
const secret = fs.readFileSync(vars, 'utf8').match(/^ARTIFACTS_SECRET=(.+)$/m)[1], state = check ? fs.mkdtempSync(path.join(os.tmpdir(), 'system-models-')) : at('.wrangler/state');
const env = { ...process.env, CLOUDFLARE_CF_FETCH_ENABLED: 'false', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' };
const server = spawn(process.execPath, [path.join(dir, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--port', port, '--persist-to', state, '--show-interactive-dev-session=false', '--log-level', 'warn'], { cwd: at('.'), env, stdio: 'inherit' });
const stop = code => { server.removeAllListeners('exit'); server.on('exit', () => { if (check) fs.rmSync(state, { recursive: true, force: true }); process.exit(code); }); server.kill('SIGTERM'); };
server.on('exit', code => process.exit(code ?? 1)); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => stop(0));
for (let i = 0; !(await fetch(`${base}/view`).then(r => r.ok, () => false)); i++) { if (i > 240) { console.error('The server did not start.'); stop(1); } await new Promise(r => setTimeout(r, 250)); }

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
  console.log(`\n  Viewer, good for a week:\n  ${await client.link(me, { seconds: 7 * 24 * 3600 })}\n\n  Claude Code, as an agent of ${me.name}, good for 90 days:\n  claude mcp add --scope user --transport http system-models ${url} --header "Authorization: ${headers.Authorization}"\n\n  Stop it with Ctrl-C. Everything is kept in packages/artifact/example/.wrangler.\n`);
}
