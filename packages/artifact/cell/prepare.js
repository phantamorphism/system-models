// Builds what app.json at the top of the repository runs, so that Cell can open this folder. Again after every update.
//   npm run cell                      from the top of the repository. ARTIFACTS=<path> for a checkout of yours
//   npm run cell -- --documents       then also copies the documents of "npm run artifacts" into the app, see bring-over.mjs
//                                     in artifacts. --state <folder> if they are somewhere else, --replace to put aside
//                                     what the app has
//   npm run cell -- --check           runs test/cell.mjs instead
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { artifacts } from '../example/artifacts.js';

const at = f => fileURLToPath(new URL(f, import.meta.url)), args = process.argv.slice(2), folder = at('../../..');
for (const p of ['library', 'examples', 'artifact']) execFileSync(process.execPath, ['build.js'], { cwd: at(`../../${p}`), stdio: 'inherit' });
const dir = artifacts(['dist/desktop.js', 'node_modules/chat-component/helper/helper.mjs']);
if (args.includes('--check')) { await (await import('../test/cell.mjs')).run({ dir, folder }); process.exit(0); }
if (args.includes('--documents')) {
  const { status } = spawnSync(process.execPath, ['--no-warnings', path.join(dir, 'scripts/bring-over.mjs'), args.includes('--state') ? args[args.indexOf('--state') + 1] : at('../example/.wrangler/state'), folder, ...args.filter(a => a === '--replace')], { stdio: 'inherit' });
  if (status) process.exit(status);
}
console.log(`\n  Ready. Open it with:  cell ${folder.replace(/\/$/, '')}\n  If it is open in Cell already, press Restart in its settings there.\n`);
