// Builds what app.json in packages/blueprint runs, so that Cell can open that folder. Again after every update, of
// Blueprint too.
//   npm run cell:blueprint                         from the top of the repository. BLUEPRINT=<path> and ARTIFACTS=<path> for
//                                                  checkouts of yours
//   npm run cell:blueprint -- --documents          then also copies the documents of "npm run blueprint" into the app.
//                                                  --state <folder> if they are somewhere else, --replace to put aside
//                                                  what the app has
//   npm run cell:blueprint -- --check              runs test/cell.js instead
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { blueprint } from '../example/blueprint.js';

const at = f => fileURLToPath(new URL(f, import.meta.url)), args = process.argv.slice(2), folder = at('..');
const { artifacts: dir } = await blueprint(['dist/desktop.js', 'node_modules/chat-component/helper/helper.mjs']);
for (const p of ['library', 'examples', 'blueprint']) execFileSync(process.execPath, ['build.js'], { cwd: at(`../../${p}`), stdio: 'inherit' });
if (args.includes('--check')) { await (await import('../test/cell.js')).run({ dir, folder }); process.exit(0); }
if (args.includes('--documents')) {
  const { status } = spawnSync(process.execPath, ['--no-warnings', path.join(dir, 'scripts/bring-over.mjs'), args.includes('--state') ? args[args.indexOf('--state') + 1] : at('../example/.wrangler/state'), folder, ...args.filter(a => a === '--replace')], { stdio: 'inherit' });
  if (status) process.exit(status);
}
console.log(`\n  Ready. Open it with:  cell ${folder.replace(/\/$/, '')}\n  If it is open in Cell already, press Restart in its settings there.\n`);
