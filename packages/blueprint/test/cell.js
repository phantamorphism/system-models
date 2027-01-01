// System models on Blueprint as an app for Cell, without Cell: the documents of npm run blueprint come over as they are, and
// the page that shows them gets the views inside it. "npm run cell:blueprint -- --check" runs it. The views measure what
// they draw, so how they look is for a real window.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { documents } from '../../examples/read.js';

export async function run({ dir, folder }) {
  const { checkApp } = await import(pathToFileURL(path.join(dir, 'test/e2e/app.mjs'))), { contentOf } = await import('../dist/core.js');
  await checkApp({
    app: folder, server: fileURLToPath(new URL('../example', import.meta.url)), port: 8816,
    async fill(client) {
      const access = { everyone: 'manage' }, a = client.as({ agent: 'one', name: 'One', for: { id: 'me', name: 'Michael' }, session: 'one' }, { share: 'manage', max: 'manage' });
      const good = async (name, input) => { const r = await a.call(name, input); if (!r.ok) throw new Error(`${name}: ${r.text}`); return r.text; }, edit = (artifact, ...ops) => good('artifact_systemmodel_edit', { artifact, ops });
      for (const id of ['photos', 'chat', 'payments']) { const d = documents.find(x => x.id === id); await client.create({ name: id, type: 'systemmodel', title: d.name, content: contentOf(d.text), access, folder: id === 'payments' ? 'Money' : '' }); }
      const { nodes } = JSON.parse((await good('artifact_read', { artifact: 'chat' })).replace(/\n#! .*/g, '')), [one, two] = nodes;
      await edit('chat', { op: 'updateNode', id: one.id, set: { label: 'Renamed, é 雪' } });
      for (const draft of ['open', 'merged']) { await good('artifact_read', { artifact: 'chat' }); await good('artifact_fork', { artifact: 'chat', draft }); await edit(`chat@${draft}`, { op: 'updateNode', id: two.id, set: { summary: `For ${draft}` } }); }
      await good('artifact_merge', { artifact: 'chat@merged', commit: true });
      await client.create({ name: 'gone', type: 'systemmodel', title: 'Gone', access }); await client.delete('gone');
    },
  });
}
