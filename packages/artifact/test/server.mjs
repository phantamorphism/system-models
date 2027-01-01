// The type in the real server: agents over its tools, drafts and merges, and the viewer through both frames with their
// content policies, in the simulated browser that artifacts has for its own tests. `npm run artifacts -- --check` runs it.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { documents } from '../../examples/read.js';
import { puts } from './put.mjs';

const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : typeof x === 'string' ? x : JSON.stringify(x, null, 1)); throw new Error(s); } console.log('ok', s); };

export async function run({ client, base, dir }) {
  const { Browser, until } = await import(pathToFileURL(path.join(dir, 'test/e2e/browser.mjs'))), { buttonsOf, nameOf, tellIn } = await import(pathToFileURL(path.join(dir, 'test/page.mjs')));
  const mia = { id: 'mia', name: 'Mia' }, as = (agent, name) => client.as({ agent, name, for: mia, session: agent }, { share: 'edit', max: 'manage' });
  const [a, b] = [as('one', 'One'), as('two', 'Two')], tool = async (who, name, input) => who.call(name, input);
  const good = async (who, name, input) => { const r = await tool(who, name, input); if (!r.ok) ok(false, `${name} works`, r); return r; };
  const text = async name => (await good(b, 'artifact_read', { artifact: name })).text;
  const edit = (artifact, old, now) => ({ artifact, edits: [{ old, new: now }] });

  // ---- Every example, in and out ----
  for (const d of documents) {
    await good(a, 'artifact_create', { artifact: d.id, type: 'systemmodel', title: d.name, content: `<model>\n<source>\n${d.text}\n</source>\n</model>` });
    if (await text(d.id) !== d.text.trimEnd() + '\n' && !(await text(d.id)).includes('\n#! ')) ok(false, `${d.name} comes back exactly`);
    await good(a, 'artifact_systemmodel_write', { artifact: d.id, text: d.text + '\n\n' }); await good(a, 'artifact_systemmodel_write', { artifact: d.id, text: d.text });
    const got = await text(d.id); if (got.slice(0, d.text.length) !== d.text || !/^(#! .*\n)*$/.test(got.slice(d.text.length))) ok(false, `${d.name} comes back exactly`);
    const { markup } = await client.content(d.id); await client.create({ name: `${d.id}-copy`, type: 'systemmodel', title: 'Copy', content: markup, access: { everyone: 'edit' } });
    if (await text(`${d.id}-copy`) !== got) ok(false, `${d.name} comes back exactly from its markup`);
  }
  ok(true, `all ${documents.length} examples and libraries come back exactly: created, written, and from their stored markup`);

  await puts({ client, base, start: '../example/start.js', unread: 'stored' });

  // ---- Two agents at once ----
  await good(a, 'artifact_create', { artifact: 'shop-floor', type: 'systemmodel', title: 'Shop floor' });
  ok(await text('shop-floor') === 'system Shop floor\n', 'without content it starts with its name');
  ok((await good(a, 'artifact_guide', { type: 'systemmodel' })).text.includes('artifact_systemmodel_rename'), 'the guide is there');
  const TEXT = 'system Shop floor\n\nentity Order\n  id: id\n\nserver Shop\n  process Till\n    state: open orders\ndatabase Orders\n\nflow Sell every 4s\n  Till -> Orders: Order\n';
  let r = await good(a, 'artifact_systemmodel_write', { artifact: 'shop-floor', text: TEXT }); ok(/Every line can be read/.test(r.text) && await text('shop-floor') === TEXT, 'one call writes a whole system', r);
  await good(a, 'artifact_systemmodel_edit', edit('shop-floor', '    state: open orders\n', '    state: open orders, day total\n'));
  r = await good(b, 'artifact_systemmodel_edit', edit('shop-floor', 'database Orders\n', 'database Orders\n  copies: 2\n')); ok(/One/.test(r.note), 'another agent works beside it, and hears of the change', r);
  r = await tool(a, 'artifact_systemmodel_edit', edit('shop-floor', '  copies: 2\n', '  copies: 3\n')); ok(!r.ok && r.code === 'not_read', 'a line that an agent hasn\'t read is not changed', r);
  r = await good(b, 'artifact_systemmodel_rename', { artifact: 'shop-floor', from: 'Orders', to: 'Order book' }); ok(/in 2 lines/.test(r.text) && (await text('shop-floor')).includes('Till -> Order book: Order'), 'a new name reaches every place', r);
  const words = 'library Shop words\nentity Receipt as page\n  order: id\n'; r = await good(b, 'artifact_systemmodel_bring', { artifact: 'shop-floor', text: words }); ok(/A copy of Shop words is in here now/.test(r.text) && (await text('shop-floor')).endsWith('\nwith library Shop words\n  entity Receipt as page\n    order: id\n'), 'a copy of another document goes in', r);
  await good(b, 'artifact_systemmodel_edit', edit('shop-floor', (await text('shop-floor')).slice((await text('shop-floor')).indexOf('\nwith library')), ''));
  r = await tool(b, 'artifact_edit', { artifact: 'shop-floor', old_string: 'Till', new_string: 'Desk' }); ok(!r.ok && /artifact_systemmodel_edit/.test(r.text), 'the general text tool says which one to use', r);
  r = await good(b, 'artifact_grep', { artifact: 'shop-floor', pattern: 'day total' }); ok(r.text.includes('    state: open orders, day total'), 'a search finds lines', r);

  // ---- Drafts ----
  await good(a, 'artifact_read', { artifact: 'shop-floor' }); await good(a, 'artifact_fork', { artifact: 'shop-floor', draft: 'queue' });
  await good(a, 'artifact_systemmodel_edit', { artifact: 'shop-floor@queue', edits: [{ old: 'server Shop\n', new: 'queue Waiting\nserver Shop\n' }, { old: '  Till -> Order book: Order\n', new: '  Till -> Waiting: Order\n' }, { old: '', new: 'flow Store when Waiting gets Order\n  Waiting -> Order book: Order\n' }] });
  await good(b, 'artifact_systemmodel_edit', { artifact: 'shop-floor', edits: [{ old: '  id: id\n', new: '  id: id\n  total: money\n' }, { old: '    state: open orders, day total\n', new: '    state: open orders, day total\n  process Printer\n' }] });
  r = await good(a, 'artifact_merge', { artifact: 'shop-floor@queue', commit: true });
  ok(await text('shop-floor') === 'system Shop floor\n\nentity Order\n  id: id\n  total: money\n\nqueue Waiting\nserver Shop\n  process Till\n    state: open orders, day total\n  process Printer\ndatabase Order book\n  copies: 2\n\nflow Sell every 4s\n  Till -> Waiting: Order\nflow Store when Waiting gets Order\n  Waiting -> Order book: Order\n', 'a draft and main merge line by line', await text('shop-floor'));
  await good(a, 'artifact_read', { artifact: 'shop-floor' }); await good(a, 'artifact_fork', { artifact: 'shop-floor', draft: 'other' });
  await good(a, 'artifact_systemmodel_edit', edit('shop-floor@other', 'copies: 2', 'copies: 5')); await good(b, 'artifact_systemmodel_edit', edit('shop-floor', 'copies: 2', 'copies: 3'));
  r = await tool(a, 'artifact_merge', { artifact: 'shop-floor@other', commit: true }); ok(!r.ok && r.code === 'conflicts' && /main: +copies: 3\n +draft: +copies: 5/.test(r.text), 'the same line changed on both sides is a question', r);
  const key = /Conflict (\S+)/.exec(r.text)[1]; await good(a, 'artifact_merge', { artifact: 'shop-floor@other', commit: true, answers: { [key]: { value: 'copies: 4' } } }); ok((await text('shop-floor')).includes('  copies: 4\n'), 'that an answer settles');
  await good(a, 'artifact_read', { artifact: 'shop-floor' }); await good(a, 'artifact_fork', { artifact: 'shop-floor', draft: 'gone' });
  await good(a, 'artifact_systemmodel_edit', edit('shop-floor@gone', 'server Shop\n  process Till\n    state: open orders, day total\n  process Printer\n', '')); await good(b, 'artifact_systemmodel_edit', edit('shop-floor', '  process Printer\n', '  process Printer\n    copies: 2\n'));
  r = await tool(a, 'artifact_merge', { artifact: 'shop-floor@gone' }); ok(/Conflict \S+\.deleted/.test(r.text), 'a part deleted on one side and changed on the other is one too', r);
  const { changes } = client, log = await changes('shop-floor'); await client.restore('shop-floor', log.find(c => c.tool === 'artifact_systemmodel_write').seq); ok(await text('shop-floor') === TEXT, 'an earlier version comes back exactly');

  // ---- In the browser ----
  const named = (page, name) => buttonsOf(page.window.document).find(b => nameOf(b) === name && !b.hidden);
  const open = async (who, name, max) => {
    const browser = new Browser(), page = await browser.open(await client.link(who, { document: name, seconds: 600, ...(max && { max }) })), frame = () => browser.pages.filter(p => p.url.pathname.startsWith('/frame/')).at(-1);
    const { window } = frame() ? frame() : await until(frame, 'the frame'), $ = s => window.document.querySelector(s), root = () => $('.system-model')?.shadowRoot;
    return { browser, page, window, $, root };
  };
  const m = await open(mia, 'photos'); await until(() => m.root()?.querySelector('[data-node="Photo files"]'), 'the drawing');
  ok(!m.$('#viewer .drawing').hidden && m.root().querySelector('#panel h1').textContent === 'Photo sharing', 'the model is drawn in the document\'s own frame');
  ok(!m.browser.blocked.length && !m.browser.errors.length, 'under its content policy, with nothing blocked and no errors', [m.browser.blocked, m.browser.errors]);
  await good(b, 'artifact_read', { artifact: 'photos' }); await good(b, 'artifact_systemmodel_edit', edit('photos', '  bucket Photo files\n', '  bucket Photo files\n  bucket Thumbs\n'));
  await until(() => m.root().querySelector('.lit') || m.root().querySelector('[data-lit]'), 'the change to light up'); ok(m.$('textarea').value.includes('  bucket Thumbs\n'), 'an agent\'s change arrives and lights up');
  m.$('textarea').value = m.$('textarea').value.replace('bucket Thumbs', 'bucket Thumbnails'); m.$('textarea').oninput(); m.$('textarea').onblur();
  await until(async () => (await text('photos')).includes('  bucket Thumbnails\n'), 'the words to arrive'); const last = (await changes('photos')).at(-1); ok(last.name === 'Mia' && last.ops.length === 1, 'what a person types is one change, in their name', last);
  const reader = await open({ id: 'leo', name: 'Leo' }, 'photos', 'view'); await until(() => reader.$('textarea'), 'the viewer'); ok(reader.$('textarea').readOnly, 'somebody who may only look can\'t type');

  // ---- The chat beside it, with a program that plays Claude Code ----
  const chat = await open(mia, 'photos'), outer = chat.page.window.document, press = name => named(chat.page, name);
  const say = plan => tellIn(outer.querySelector('#panel textarea'), JSON.stringify(plan));
  await until(() => chat.root()?.querySelector('[data-node="Photo files"]') && outer.querySelector('.ui-ask'), 'the bar that opens the chat').then(() => outer.querySelector('.ui-ask').click()); await until(() => outer.querySelector('#panel textarea'), 'the chat');
  say({ calls: [['artifact_guide', { type: 'systemmodel' }], ['artifact_read', { artifact: 'photos' }], ['artifact_systemmodel_edit', edit('photos', 'database Postgres\n', 'server Resizer\ndatabase Postgres\n')]] });
  await until(() => chat.root().querySelector('[data-node="Resizer"]'), 'what the chat changed'); await until(() => press('Send') && press('Undo'), 'its end');
  const said = (await changes('photos')).at(-1); ok(said.name === 'Claude Code' && said.for === 'Mia' && !/failed: /.test(outer.querySelector('#panel').textContent), 'the chat changes the model that is open, and it is drawn at once', said);
  press('Undo').click(); await until(() => !chat.root().querySelector('[data-node="Resizer"]'), 'the undo'); ok(!chat.browser.blocked.length && !chat.browser.errors.length, 'and Undo takes it back', [chat.browser.blocked, chat.browser.errors]); chat.browser.close();

  // ---- What a draft would change, beside main ----
  await good(a, 'artifact_read', { artifact: 'photos' }); await good(a, 'artifact_fork', { artifact: 'photos', draft: 'lean' });
  await good(a, 'artifact_systemmodel_edit', { artifact: 'photos@lean', edits: [
    { old: '  bucket Thumbnails\n', new: '' }, { old: 'database Postgres\n', new: 'server Archive\ndatabase Postgres\n' }, { old: '  topic Photo events\n', new: '  topic Photo events\n    keeps: 7 days\n' }] });
  await good(b, 'artifact_read', { artifact: 'photos' }); await good(b, 'artifact_systemmodel_edit', edit('photos', 'database Postgres\n', 'server Since\ndatabase Postgres\n')); // main goes on without the draft
  const d = await open(mia, 'photos@lean'), marks = s => [...d.root().querySelectorAll(`#layers > :last-child .item.${s}`)].map(e => e.dataset.node).sort().join(), button = () => named(d.page, 'Changes');
  await until(() => d.root()?.querySelector('[data-node="Archive"]') && button(), 'the draft'); ok(!marks('added') && !d.root().querySelector('[data-node="Since"]'), 'a draft is drawn as it is');
  d.window.document.querySelector('textarea').value += '# not sent yet\n'; button().click();
  await until(() => marks('removed'), 'the comparison'); ok(marks('added') === 'Archive' && marks('removed') === 'Thumbnails' && marks('changed') === 'Photo events', 'Changes marks what the draft adds, takes away and alters', ['added', 'removed', 'changed'].map(marks));
  ok(d.root().querySelector('[data-node="Since"]') && !marks('removed').includes('Since') && !marks('added').includes('Since'), 'and what main has got since is not taken for a change of the draft');
  ok(d.$('textarea').readOnly && d.$('textarea').value.includes('server Since') && !d.$('textarea').value.includes('not sent'), 'the text is what a merge would give');
  await good(b, 'artifact_systemmodel_edit', edit('photos', 'server Since\n', 'server Since\n  copies: 2\n')); await until(() => d.$('textarea').value.includes('  copies: 2'), 'a change to main'); ok(marks('added') === 'Archive', 'a change to main while they compare arrives');
  await good(a, 'artifact_systemmodel_edit', edit('photos@lean', 'server Archive\n', 'server Archive\nserver Vault\n')); await until(() => marks('added') === 'Archive,Vault', 'a change to the draft'); ok(true, 'and one to the draft');
  button().click(); await until(() => !marks('removed') && !d.root().querySelector('[data-node="Since"]'), 'the draft alone'); ok(d.$('textarea').value.includes('server Vault') && d.$('textarea').value.includes('# not sent yet') && !d.$('textarea').readOnly, 'afterwards the draft is back, with what was typed and not sent');
  ok(!d.browser.blocked.length && !d.browser.errors.length, 'with nothing blocked and no errors', [d.browser.blocked, d.browser.errors]); d.browser.close();

  const { html } = await client.content('photos'); ok(html.includes('bucket Thumbnails') && !html.includes('<script'), 'and there is a plain view');
  m.browser.close(); reader.browser.close();
  console.log('all good');
}
