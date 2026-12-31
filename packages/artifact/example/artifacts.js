// Where artifacts comes from. It isn't on npm, and a package of that name there is somebody else's, so it is taken from
// its repository, at the commit named here, into .artifacts/. ARTIFACTS=<path> uses a checkout of yours instead.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const COMMIT = 'ff756af15c5999504732bc384e88f5dfb2d07853', FROM = 'https://github.com/phantamorphism/artifacts.git';
const here = fileURLToPath(new URL('..', import.meta.url)), windows = process.platform === 'win32';

export function artifacts() {
  const own = process.env.ARTIFACTS, dir = own ? path.resolve(own) : path.join(here, '.artifacts', COMMIT.slice(0, 12));
  const run = (what, ...args) => execFileSync(what, args, { cwd: dir, stdio: ['ignore', 'ignore', 'inherit'], shell: windows && what === 'npm' });
  if (!own && !fs.existsSync(path.join(dir, 'dist/worker.js'))) {
    console.log(`Getting artifacts ${COMMIT.slice(0, 7)} and what it needs. Only the first time.`);
    fs.mkdirSync(dir, { recursive: true });
    run('git', 'init', '-q'); run('git', 'fetch', '-q', '--depth', '1', FROM, COMMIT); run('git', 'checkout', '-q', 'FETCH_HEAD');
    run('npm', 'ci', '--no-audit', '--no-fund'); run('node', 'scripts/build.mjs');
  }
  for (const f of ['dist/worker.js', 'node_modules/wrangler/bin/wrangler.js']) if (!fs.existsSync(path.join(dir, f))) throw new Error(`${dir} has no ${f}. Run "npm ci" and "npm run build" there.`);
  // So that "artifacts/type" and "artifacts/worker" are found from here, as if it was installed.
  const link = path.join(here, 'node_modules/artifacts'); fs.mkdirSync(path.dirname(link), { recursive: true });
  if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link); fs.symlinkSync(dir, link, windows ? 'junction' : 'dir');
  return dir;
}
