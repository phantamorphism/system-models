// npm run artifacts, started and ended as people and programs do it: who answers in the chat, and that nothing stays behind.
// A program that plays Claude Code stands in for the real one. Run "npm run artifacts -- --check" first: it gets artifacts.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../..', import.meta.url)), dir = fs.realpathSync(path.join(root, 'packages/artifact/node_modules/artifacts')), base = port => `http://localhost:${port}`;
const { Artifacts } = await import(pathToFileURL(path.join(dir, 'dist/client.js'))), programs = path.join(dir, 'test/helper/programs');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x ?? ''); process.exitCode = 1; } else console.log('ok', s); };
const until = async (f, what) => { for (let i = 0; i < 400; i++) { const r = await f(); if (r) return r; await new Promise(r => setTimeout(r, 100)); } throw new Error(`waited 40 seconds for ${what}`); };
const all = () => execFileSync('ps', ['-axww', '-o', 'pid=,ppid=,args='], { encoding: 'utf8' }).split('\n').map(l => /^\s*(\d+)\s+(\d+)\s+(.*)/.exec(l)).filter(Boolean).map(m => ({ pid: +m[1], parent: +m[2], args: m[3] }));
/** A process with everything under it. */
const under = pid => { const list = all(), found = []; for (const next = [pid]; next.length;) { const p = next.pop(); found.push(...list.filter(x => x.pid === p)); next.push(...list.filter(x => x.parent === p).map(x => x.pid)); } return found; };
const listening = port => fetch(`${base(port)}/view`).then(() => true, () => false);

async function start(port, state, env) {
  const child = spawn('npm', ['run', 'artifacts', '--', '--port', String(port), '--state', state], { cwd: root, env: { ...process.env, ...env }, detached: true }); let out = '';
  for (const s of [child.stdout, child.stderr]) s.on('data', t => { out += t; });
  await until(() => /Stop it with/.test(out) || child.exitCode !== null, 'the start'); if (child.exitCode !== null) throw new Error(out);
  const secret = /^ARTIFACTS_SECRET=(.+)$/m.exec(fs.readFileSync(path.join(root, 'packages/artifact/example/.dev.vars'), 'utf8'))[1], client = new Artifacts({ url: base(port), secret });
  return { child, out, client, node: () => under(child.pid).find(p => /example\/start\.js/.test(p.args) && !/^(\/bin\/)?sh /.test(p.args)).pid };
}
const ends = {
  'Ctrl-C': s => process.kill(-s.child.pid, 'SIGINT'),
  'a signal to the process itself': s => process.kill(s.node(), 'SIGTERM'),
  'a signal to npm alone': s => process.kill(s.child.pid, 'SIGTERM'),
  'the terminal closing': s => process.kill(-s.child.pid, 'SIGHUP'),
  'a kill that it can\'t catch': s => process.kill(s.node(), 'SIGKILL'),
  'the same for npm': s => process.kill(s.child.pid, 'SIGKILL'),
};
const PATH = [programs, process.env.PATH].join(path.delimiter);
// One after the other, because each start builds the packages, and a server that runs would take that for a change.
for (const [how, end] of Object.entries(ends)) {
  const port = 8787, state = fs.mkdtempSync(path.join(os.tmpdir(), 'system-models-start-')), s = await start(port, state, { PATH });
  if (!/Claude Code answers in the chat\./.test(s.out)) ok(false, 'it says who answers', s.out);
  // Somebody is still talking to it, and the program has one of its own running.
  const pass = await s.client.passFor({ id: 'me', name: 'Me' }, { seconds: 600 }), note = path.join(state, 'child'), stop = new AbortController();
  const talk = fetch(`${base(port)}/v1/chat`, { method: 'POST', signal: stop.signal, headers: { authorization: `Bearer ${pass}`, 'content-type': 'application/json' }, body: JSON.stringify({ conversation: 'c', text: JSON.stringify({ wait: true, child: note }), before: [], document: null, selection: null }) }).then(r => r.text()).catch(() => {});
  await until(() => fs.existsSync(note) && fs.readFileSync(note, 'utf8'), 'the program'); const was = under(s.child.pid), sleeper = Number(fs.readFileSync(note, 'utf8'));
  if (!was.some(p => /programs\/claude/.test(p.args)) || !was.some(p => /workerd/.test(p.args)) || !was.some(p => p.pid === sleeper)) ok(false, 'everything runs under npm', was);
  end(s); let left; const gone = await until(() => { const now = all(); left = was.filter(p => now.some(n => n.pid === p.pid && n.args === p.args)); return !left.length; }, 'the end').then(() => true, () => false);
  ok(gone && !await listening(port), `${how} ends all ${was.length} processes, with somebody still talking to the chat`, left); stop.abort(); await talk; fs.rmSync(state, { recursive: true, force: true });
}

// ---- Without either program ----
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'system-models-home-')), bin = path.join(home, 'bin'); fs.mkdirSync(bin);
for (const name of ['node', 'npm', 'git', 'sh', 'ps']) { const at = process.env.PATH.split(path.delimiter).map(d => path.join(d, name)).find(f => fs.existsSync(f)); if (at) fs.symlinkSync(at, path.join(bin, name)); }
if (['/opt/homebrew/bin', '/usr/local/bin'].some(d => ['claude', 'codex'].some(c => fs.existsSync(path.join(d, c))))) console.log('skipped: starting without Claude Code and Codex, because this machine has one where it is always found');
else {
  const s = await start(8787, path.join(home, 'state'), { PATH: bin, HOME: home });
  ok(/Nothing answers in the chat yet\./.test(s.out), 'without Claude Code and Codex it starts, and says that nothing answers', s.out);
  const { markup } = await s.client.content('photo-sharing'); ok(markup.includes('Photo files'), 'and its documents are there');
  process.kill(-s.child.pid, 'SIGINT'); await until(async () => !await listening(8787), 'the end');
}
fs.rmSync(home, { recursive: true, force: true });
