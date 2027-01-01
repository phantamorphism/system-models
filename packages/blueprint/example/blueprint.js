// Where Blueprint comes from. It is private, so nothing of it is in this repository: BLUEPRINT=<path> says where a checkout
// is. Without it, the folder "blueprint" beside this repository is tried. Without that, the version that "follows" in
// package.json here names is taken from its repository into .blueprint/, with the sign-in that Git on this computer has.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url)), beside = path.resolve(here, '../../..', 'blueprint');
const [, REPO, VERSION] = JSON.parse(fs.readFileSync(path.join(here, 'package.json'), 'utf8')).follows.blueprint.match(/^github:(.+)#(v[\d.]+)$/), FROM = `https://github.com/${REPO}.git`;
const has = dir => fs.existsSync(path.join(dir, 'packages/artifact/src/type.ts'));

function get() {
  const dir = path.join(here, '.blueprint', VERSION), git = (...args) => execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  if (!has(dir)) {
    console.log(`Getting Blueprint ${VERSION} and what it needs. Only the first time.`);
    fs.mkdirSync(dir, { recursive: true });
    try { git('init', '-q'); git('fetch', '-q', '--depth', '1', FROM, `refs/tags/${VERSION}`); git('checkout', '-q', 'FETCH_HEAD'); } catch {
      stop(`Blueprint ${VERSION} can't be had from ${FROM}. It is private, so Git has to be signed in to GitHub as someone who can read it. It is once "git ls-remote ${FROM}" works in a terminal. BLUEPRINT=<path> takes a checkout instead.`);
    }
  }
  bun(['install', '--frozen-lockfile'], dir); // also when it is there, since one that was cut off leaves half of it
  return dir;
}

// In plain words, without where in the code it was: Cell shows the last lines to whoever installs it.
function stop(why) { console.error(`\n${why}`); process.exit(1); }

function bun(args, cwd) {
  try { execFileSync('bun', args, { cwd, stdio: 'inherit' }); } catch (e) { stop(e.code === 'ENOENT' ? 'Blueprint is built with Bun, and there is none on this computer, or not in PATH. https://bun.sh has it.' : `"bun ${args.join(' ')}" failed in ${cwd}.`); }
}

/** Builds Blueprint's type, gets artifacts the way Blueprint does, and makes both known here. Gives what starts a server. `also`: more files that artifacts has to have. */
export async function blueprint(also = []) {
  const own = process.env.BLUEPRINT && path.resolve(process.env.BLUEPRINT), root = own ?? (has(beside) ? beside : get()), dir = path.join(root, 'packages/artifact');
  if (!has(root)) stop(`There is no Blueprint with a document type in ${root}. Set BLUEPRINT to an up-to-date checkout of it, or leave it out.`);
  if (!fs.existsSync(path.join(root, 'node_modules'))) stop(`Blueprint in ${root} is not installed yet. Run "bun install" there.`);
  bun(['build.ts'], dir);
  const from = f => import(pathToFileURL(path.join(dir, 'example', f)).href), { artifacts } = await from('artifacts.ts'), { serve } = await from('serve.ts'), documents = artifacts(also);
  const missing = also.find(f => !fs.existsSync(path.join(documents, f))); if (missing) stop(`${documents} has no ${missing}. Blueprint in ${root}, or the artifacts that ARTIFACTS names, is too old for this.`);
  // So that "blueprint-artifact/type", "artifacts/type" and "artifacts/worker" are found from here, as if they were installed.
  for (const [name, to] of [['blueprint-artifact', dir], ['artifacts', documents]]) {
    const link = path.join(here, 'node_modules', name); fs.mkdirSync(path.dirname(link), { recursive: true });
    if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link); fs.symlinkSync(to, link, 'dir');
  }
  return { serve, artifacts: documents };
}
