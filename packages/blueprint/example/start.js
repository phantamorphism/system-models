// Starts artifacts on this machine with System models on top of Blueprint, and puts in some of the examples the first time.
//   npm run blueprint                 from the top of the repository. --port 9000 for another port
//                                     --state <folder> for documents kept somewhere else
//   npm run blueprint -- --put <file> puts a text file into the one that runs already, see put.js in packages/artifact/example.
//                                     --port if it isn't on 8812
//   npm run blueprint -- --check      runs test/server.js against a server of its own instead, and stops
// BLUEPRINT=<path> says where Blueprint is, see blueprint.js.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { put } from '../../artifact/example/put.js';
import { documents } from '../../examples/read.js';
import { blueprint } from './blueprint.js';

const at = f => fileURLToPath(new URL(f, import.meta.url)), args = process.argv.slice(2), check = args.includes('--check'), option = name => args.includes(name) ? args[args.indexOf(name) + 1] : undefined;
if (args.includes('--put')) { await put(option('--put'), { port: option('--port') ?? '8812', start: 'npm run blueprint', vars: at('.dev.vars'), tool: 'artifact_systemmodel_describe', client: () => import('artifacts/client') }); process.exit(0); }
const { serve, artifacts } = await blueprint();
for (const p of ['library', 'examples', 'blueprint']) execFileSync(process.execPath, ['build.js'], { cwd: at(`../../${p}`), stdio: 'inherit' });
const { contentOf } = await import('../dist/core.js');
await serve({
  folder: at('.'), artifacts, name: 'system-models', port: option('--port') ?? (check ? '8814' : '8812'), state: option('--state'),
  documents: [['photos', 'photo-sharing'], ['tickets', 'ticket-sales'], ['replicas', 'shop'], ['chat', 'live-chat']].map(([id, name]) => { const d = documents.find(x => x.id === id); return { name, type: 'systemmodel', title: d.name, content: contentOf(d.text) }; }),
  check: check ? (await import('../test/server.js')).run : undefined,
});
