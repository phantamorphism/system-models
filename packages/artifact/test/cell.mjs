// System models as an app for Cell, without Cell: the documents of npm run artifacts come over as they are, and the app shows
// them in its own drawing, through the frame that gets the script inside its page. "npm run cell -- --check" runs it.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { documents } from '../../examples/read.js';

const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x ?? ''); throw new Error(s); } console.log('ok', s); };
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='), c => c.charCodeAt(0));

export async function run({ dir, folder }) {
  const { checkApp } = await import(pathToFileURL(path.join(dir, 'test/e2e/app.mjs')));
  await checkApp({
    app: folder, server: fileURLToPath(new URL('../example', import.meta.url)),
    async fill(client) {
      const access = { everyone: 'manage' }, me = { id: 'me', name: 'Michael' }, a = client.as({ agent: 'one', name: 'One', for: me, session: 'one' }, { share: 'manage', max: 'manage' });
      const good = async (name, input) => { const r = await a.call(name, input); if (!r.ok) ok(false, `${name} works`, r); return r; };
      for (const d of documents.filter(d => ['photos', 'chat', 'payments', 'cloudflare'].includes(d.id))) await client.create({ name: d.id, type: 'systemmodel', title: d.name, content: `<model>\n<source>\n${d.text}\n</source>\n</model>`, access, folder: d.kind === 'library' ? 'Libraries/Ours' : '' });
      // One with a history: changes by two, a draft that is open, one that was merged and one that was deleted, and a step back.
      await good('artifact_create', { artifact: 'shop-floor', type: 'systemmodel', title: 'Shop floor' });
      await good('artifact_systemmodel_write', { artifact: 'shop-floor', text: 'system Shop floor\n\n# é, 雪 and "quotes" </script>\nentity Order\n  id: id\n\nserver Shop\n  process Till\ndatabase Orders\n\nflow Sell every 4s\n  Till -> Orders: Order\n' });
      for (const draft of ['open', 'merged', 'deleted']) { await good('artifact_read', { artifact: 'shop-floor' }); await good('artifact_fork', { artifact: 'shop-floor', draft }); await good('artifact_systemmodel_edit', { artifact: `shop-floor@${draft}`, edits: [{ old: '  process Till\n', new: `  process Till\n  process For ${draft}\n` }] }); }
      await good('artifact_merge', { artifact: 'shop-floor@merged', commit: true });
      await client.delete('shop-floor@deleted');
      await good('artifact_read', { artifact: 'shop-floor' }); await good('artifact_systemmodel_rename', { artifact: 'shop-floor', from: 'Orders', to: 'Order book' });
      await client.as(me, { share: 'manage' }).restore('shop-floor', (await client.changes('shop-floor'))[1].seq);
      // Artifacts' own types are in there too, with a picture, and something that was deleted.
      await client.create({ name: 'notes', type: 'html', title: 'Notes', content: '<article><h1>Notes</h1><p>Here.</p></article>', access });
      const image = await client.addImage('notes', PIXEL); await good('artifact_read', { artifact: 'notes' });
      await good('artifact_edit', { artifact: 'notes', old_string: 'Here.</p>', new_string: `Here.</p>\n<figure><img src="${image}" alt="one pixel"></figure>` });
      await client.create({ name: 'gone', type: 'systemmodel', title: 'Gone', access }); await client.delete('gone');
    },
    async open({ browser, page, until }) {
      const link = await until(() => [...page.window.document.querySelectorAll('a, button')].find(e => /Photo sharing|Shop floor/.test(e.textContent)), 'the list'); link.click();
      const frame = await until(() => browser.pages.find(p => p.url.pathname === '/frame/systemmodel' && p.window.document.querySelector('.system-model')?.shadowRoot), 'the drawing');
      ok(!frame.window.document.querySelector('script[src]') && frame.window.document.querySelector('.system-model').shadowRoot.querySelectorAll('svg').length > 0, 'the app opens with its list, and a document with its drawing');
    },
  });
}
