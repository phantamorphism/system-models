// Where Blueprint comes from. It is private, so nothing of it is in this repository: BLUEPRINT=<path> says where a checkout
// is. Without it, the folder "blueprint" beside this repository is tried.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url)), beside = path.resolve(here, '../../..');

/** Builds Blueprint's type, gets artifacts the way Blueprint does, and makes both known here. Gives what starts a server. `also`: more files that artifacts has to have. */
export async function blueprint(also = []) {
  const own = process.env.BLUEPRINT, tried = own ? [path.resolve(own)] : [path.join(beside, 'blueprint')], dir = tried.map(d => path.join(d, 'packages/artifact')).find(d => fs.existsSync(path.join(d, 'src/type.ts')));
  if (!dir) throw new Error(`There is no Blueprint with a document type in ${tried.join(' or ')}. Set BLUEPRINT to an up-to-date checkout of it.`);
  if (!fs.existsSync(path.join(dir, '../../node_modules'))) throw new Error(`Blueprint in ${path.resolve(dir, '../..')} is not installed yet. Run "bun install" there.`);
  execFileSync('bun', ['build.ts'], { cwd: dir, stdio: 'inherit' });
  const from = f => import(pathToFileURL(path.join(dir, 'example', f)).href), { artifacts } = await from('artifacts.ts'), { serve } = await from('serve.ts'), documents = artifacts(also);
  const missing = also.find(f => !fs.existsSync(path.join(documents, f))); if (missing) throw new Error(`${documents} has no ${missing}. Blueprint in ${path.resolve(dir, '../..')}, or the artifacts that ARTIFACTS names, is too old for this.`);
  // So that "blueprint-artifact/type", "artifacts/type" and "artifacts/worker" are found from here, as if they were installed.
  for (const [name, to] of [['blueprint-artifact', dir], ['artifacts', documents]]) {
    const link = path.join(here, 'node_modules', name); fs.mkdirSync(path.dirname(link), { recursive: true });
    if (fs.lstatSync(link, { throwIfNoEntry: false })) fs.unlinkSync(link); fs.symlinkSync(to, link, 'dir');
  }
  return { serve, artifacts: documents };
}
