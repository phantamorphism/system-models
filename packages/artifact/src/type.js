// The document type: what a system model is made of here, what can be done to it, what an agent reads and hears, and
// what the viewer gets. artifacts knows nothing of it. `kit` is what "artifacts/type" exports, handed in so that this
// can be tested without that package. `assets` is made by build.js.
import { check as checkText, compare, nameOf } from 'system-models/parse';
import { block, read, rows, said, tidy, write, endOf, unitOf } from './lines.js';
import { replace } from './edits.js';
import { rename } from './names.js';
import { match, settle, shape, treeOf } from './shape.js';

const MAX_LINES = 5000, MAX_LINE = 8000, SHOW = 12;
const cut = (s, n) => s.length > n ? s.slice(0, n) + '…' : s, some = (n, what) => `${n} ${what}${n === 1 ? '' : 's'}`;

export const typeWith = ({ command, defineType, EditError, escape, only }, { script, platforms, guide }) => {
  const textOf = doc => write(treeOf(doc)), look = text => checkText(text, { documents: platforms });
  /** The problems of a text with the line each is about, so that nobody has to count. */
  const told = (text, problems) => { const lines = text.split('\n'); return problems.map(p => `line ${p.line} ${JSON.stringify(cut((lines[p.line - 1] || '').trim(), 70))}: ${p.message}`); };
  const few = (list, first) => list.length ? [first, ...list.slice(0, SHOW).map(x => `- ${x}`), ...(list.length > SHOW ? [`- and ${list.length - SHOW} more`] : [])].join('\n') : null;

  /** Puts a new text in the place of the old one, line by line, and says what the parser makes of it. */
  const become = (edit, text, was = textOf(edit.doc)) => {
    const tree = treeOf(edit.doc), next = read(text); if (!next.items.length) throw new EditError('bad_input', 'a description needs at least its first line, such as "system Photo sharing"');
    match(tree, next.root); shape(edit, next.root);
    return compared(was, text);
  };
  const compared = (was, text) => {
    const [a, b] = [look(was), look(text)], had = a.problems.map(p => p.message), fresh = [], left = [];
    for (const p of b.problems) { const i = had.indexOf(p.message); if (i < 0) fresh.push(p); else { had.splice(i, 1); left.push(p); } }
    const seen = new Set(a.notices.map(n => n.message));
    return [
      few(told(text, fresh), `${some(fresh.length, 'new problem')}. It is stored as you wrote it, and drawn as far as it can be read:`),
      few(told(text, left), 'Still to fix from before:'),
      !b.problems.length && 'Every line can be read.',
      few(b.notices.filter(n => !seen.has(n.message)).map(n => n.message), 'Not wrong, but worth a look:'),
    ].filter(Boolean);
  };
  // What `read` puts under a text that has problems. Not part of the description, so it is dropped where it comes back.
  const remarks = text => { const { problems } = look(text); return problems.length ? [`${some(problems.length, 'line')} to fix. These remarks are not in the document:`, ...told(text, problems).slice(0, SHOW), ...(problems.length > SHOW ? [`and ${problems.length - SHOW} more`] : [])].map(l => `#! ${l}\n`).join('') : ''; };
  /** A text with a copy of another document in it, in the place of the copy that it had or at its end: { text, had }. */
  const carrying = (text, other) => {
    const { root, items } = read(text), step = unitOf(root), { kind, name } = nameOf(other), lines = other.trimEnd().split('\n'), first = lines.findIndex(l => said(l) === `${kind} ${name}`);
    const inside = lines.filter((_, i) => i !== first).map(l => l.trim() ? step + l : ''), put = [`with ${lines[first]}`, ...inside].join('\n'), old = root.kids.find(x => /^with\s/.test(x.text) && said(x.text).replace(/\s+/g, ' ') === `with ${kind} ${name}`);
    if (!old) return { text: `${text.trimEnd()}\n\n${put}\n`, had: null };
    const next = root.kids[root.kids.indexOf(old) + 1], all = text.split('\n'), to = next ? next.line - 1 : all.length; let end = to; while (end > old.line && !all[end - 1].trim()) end--;
    const was = all.slice(old.line - 1, end), base = (items.find(x => x.parent === old && x.real) || { at: '' }).at;
    return { text: [...all.slice(0, old.line - 1), put, ...all.slice(end)].join('\n'), had: [was[0].replace(/^with\s+/, ''), ...was.slice(1).map(l => l.startsWith(base) ? l.slice(base.length) : l.trimStart())].join('\n') + '\n' };
  };
  const plain = text => tidy(text).replace(/(^|\n)(#! .*(\n|$))+$/, '$1');

  const string = { type: 'string' };
  return defineType({
    name: 'systemmodel', label: 'System model', about: 'A system as a drawing one can step into: its parts, the types they exchange and the flows between them, from plain text.',
    icon: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.500 8-4.500M12 12v9', guide,
    // A line that holds others can't have text of its own in artifacts, so what it says is an attribute.
    schema: { root: 'model', elements: {
      model: { children: ['line', 'source'], attribute: only({ unit: /^(\d{1,3}|\s+)$/, end: /^(\d{1,3}|\s+)$/ }) },
      line: { children: ['line'], attribute: only({ text: null, gap: /^(\d{1,3}|\s+)$/, indent: /^(\d{1,3}|\s+)$/, lead: /^(\d{1,3}|\s+)$/ }) },
      source: { text: 'raw' }, // a whole description, only to create one with. It is taken apart into lines at once
    } },
    start: title => `<model>\n<source>\nsystem ${said(title.replace(/\s+/g, ' ').replace(/ #/g, ' ').replace(/<\//g, '')) || 'Untitled'}\n</source>\n</model>`,
    title: doc => { for (const id of doc.nodes.get(doc.root).children) { const r = said(doc.nodes.get(id).props.text ?? '').match(/^(?:system|library)\s+(.+)$/); if (r) return cut(r[1], 190); } return 'Untitled'; },

    follow(before, edit) {
      const sources = edit.doc.nodes.get(edit.doc.root).children.map(id => edit.node(id)).filter(n => n.kind === 'source');
      if (sources.length) {
        const text = sources.map(n => plain((n.props['#text'] ?? '') + '\n')).join(''); sources.forEach(n => edit.remove(n.id));
        const tree = treeOf(edit.doc), next = read(tree.kids.length ? write({ ...tree, end: undefined }) + text : text); if (tree.end !== undefined) next.root.end = tree.end; match(tree, next.root); shape(edit, next.root);
      }
      // A person may have emptied a line, or a merge left one with a line break in it.
      for (const n of [...edit.doc.nodes.values()]) if (n.kind === 'line') { const t = n.props.text ?? ''; if (/[\r\n]/.test(t) || t !== t.trimStart()) edit.set(n.id, 'text', t.replace(/\s*[\r\n]+\s*/g, ' ').trimStart()); }
      for (const n of [...edit.doc.nodes.values()]) if (n.kind === 'line' && edit.node(n.id) && !edit.node(n.id).props.text) { if (edit.node(n.id).children.length) throw new EditError('bad_input', 'this line holds others, so it can\'t be empty. Take those out first'); edit.remove(n.id); }
      settle(edit);
    },
    check(doc) {
      if (doc.nodes.size > MAX_LINES + 1) return `a description can have at most ${MAX_LINES} lines`;
      for (const n of doc.nodes.values()) { if (n.kind === 'source') return 'a <source> is only for creating a document'; if ((n.props.text ?? '').length > MAX_LINE) return `a line can have at most ${MAX_LINE} characters`; }
      return doc.nodes.size > 1 ? null : 'a description needs at least its first line, such as "system Photo sharing"';
    },

    read: (doc, id) => { const tree = treeOf(doc); if (id === doc.root) { const text = write(tree), more = remarks(text); return more ? text + (text.endsWith('\n') ? '' : '\n') + more : text; } const find = x => x.id === id ? x : x.kids.map(find).find(Boolean); return block(tree, find(tree)); },
    searched: ['line'],

    commands: {
      write: command({
        description: 'Write the whole description of a system model, or replace it with another. Lines that stay the same keep their history. For a change to a part of it use edit. Whatever you send is stored, also half finished, and the reply lists the lines that can\'t be read yet.',
        input: { type: 'object', required: ['text'], properties: { text: { ...string, description: 'The description, as artifact_guide explains it' } } },
        run: (edit, { text }) => become(edit, plain(text)),
      }),
      edit: command({
        description: 'Replace exact text in the description of a system model, as in a file. Several replacements apply in order, all or none. Each `old` must match what you read, spaces and line breaks included, and occur once. An empty `old` puts `new` at the end. The reply lists the lines that can\'t be read yet.',
        input: { type: 'object', required: ['edits'], properties: { edits: { type: 'array', minItems: 1, maxItems: 200, items: { type: 'object', required: ['old', 'new'], properties: { old: string, new: string } } } } },
        inView: true, // the text beside the drawing, in the name of whoever types there
        run(edit, { edits }) {
          const was = textOf(edit.doc); let text = was;
          edits.forEach(({ old, new: now }, i) => {
            const r = replace(text, tidy(old), tidy(now)), where = edits.length > 1 ? ` (edit ${i + 1} of ${edits.length}, none were applied)` : '';
            if (r.text !== undefined) { text = r.text; return; }
            if (r.why === 'many') throw new EditError('ambiguous', `old occurs ${r.n} times${where}. Take in a line above or below it to say which one, or use rename for a name.`);
            const flat = s => s.split('\n').map(l => l.trim()).filter(Boolean).join('\n');
            throw new EditError('not_found', `old is not in the description${where}. ${flat(old) && flat(text).includes(flat(old)) ? 'The words are there, but with other indentation or empty lines.' : 'Read it again: somebody may have changed it.'}`);
          });
          return become(edit, text, was);
        },
      }),
      bring: command({
        description: 'Put a copy of another system model in this one, so that this one can use its types (`use NAME`) or stand it in a part (`from: NAME`), or bring the copy that is here up to date. Send the whole text of the other, as artifact_read gives it. The copy is stored in this document: whoever can read this one can read all of it, and it doesn\'t follow the other by itself. The reply says what is different from the copy before.',
        input: { type: 'object', required: ['text'], properties: { text: { ...string, description: 'The whole description of the other one, from its first line on' } } },
        run(edit, { text }) {
          const other = plain(text), was = textOf(edit.doc), { kind, name } = nameOf(other); if (!/^(system|library)[ \t]+\S/m.test(other)) throw new EditError('bad_input', 'the text needs the line that names it, such as "library Shared types"');
          if (name === nameOf(was).name) throw new EditError('bad_input', `this document is called ${name} too. One of the two needs another name first`);
          const { text: next, had } = carrying(was, other), changes = had === null ? [] : compare(had, other, { documents: platforms }).changes.filter((c, _, all) => !c.node || !all.some(t => t.type && t.text === c.text)); // in a library a type stands on a shelf too
          if (next === was) return [`The copy of ${name} in here is already the same.`];
          const said_ = become(edit, next, was);
          return [had === null ? `A copy of ${name} is in here now.` : `The copy of ${name} in here is up to date now.`, few(changes.map(c => `${c.text}: ${c.sub}`), 'What is different in it:'),
            had === null && !new RegExp(`^(use\\b.*|\\s+from:\\s*)${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*(,|#|$)`, 'm').test(was) && (kind === 'library' ? `Write "use ${name}" at the left edge to use what it holds, and take out what this document described itself.` : `Write "from: ${name}" under a part to stand it there, or "does ${name}" at the left edge if it is the design that this one carries out.`), ...said_].filter(Boolean);
        },
      }),
      rename: command({
        description: 'Give something in a system model another name everywhere it is named: a part, a type, a contract, a kind of part, a look, a flow or the system itself. Sentences and comments stay as they are, and the reply says which lines of them hold the old name.',
        input: { type: 'object', required: ['from', 'to'], properties: {
          from: { ...string, minLength: 1, description: 'Its name now. "module/name" when two share one' }, to: { ...string, minLength: 1, maxLength: 200 },
          what: { ...string, enum: ['part', 'type', 'contract', 'kind', 'look', 'flow', 'system'], description: 'Only needed when the name means more than one of these' },
        } },
        run(edit, { from, to, what }) {
          const refuse = (code, why) => { throw new EditError(code, why); }, was = textOf(edit.doc), { root, items } = read(was);
          from = from.trim(); to = to.trim();
          if (!to || /\n/.test(to) || said(to) !== to) refuse('bad_input', 'a name is one line without a comment');
          const r = rename(items, from, to, what);
          if (r.why === 'none') refuse('no_such_node', r.named ? `${from} is used here, but not described here. Either a library holds it, or its description is missing.` : `nothing here is called ${JSON.stringify(from)}${what ? ` and is a ${what}` : ''}. Names are matched exactly.`);
          if (r.why === 'sorts') refuse('ambiguous', `${from} is the name of more than one thing. Say which in "what": ${r.sorts.join(' or ')}.`);
          if (r.why === 'many') refuse('ambiguous', `${from} is described more than once: ${r.lines.map(n => `line ${n.line}${n.home && n.home.name ? ` as ${n.home.name}/${from}` : ''}`).join(', ')}.`);
          if (r.why === 'taken') refuse('exists', `there is already a ${r.sort === 'kind' ? 'kind of part' : r.sort} called ${to}`);
          const ids = rows(treeOf(edit.doc)).map(x => x.node.id); // the lines stay what they are, so each keeps its node
          r.texts.forEach((text, node) => { edit.set(ids[items.indexOf(node)], 'text', text); node.text = text; });
          const text = write(root), [a, b] = [look(was), look(text)];
          if (b.problems.length > a.problems.length) { const had = new Set(a.problems.map(p => p.message)); refuse('bad_input', `${JSON.stringify(to)} can't be the name of this ${r.called}: ${told(text, b.problems.filter(p => !had.has(p.message)))[0] ?? 'it can\'t be read any more'}`); }
          return [`${from} is now ${to}, in ${some(r.texts.size, 'line')}.`, r.copy && `That is in the copy of ${r.copy} in here. ${r.copy} itself still says ${from}.`, ...compared(was, text),
            few(r.words.map(x => `line ${x.line}: ${cut(x.text, 90)}`), `${from} is still in words here. Change them if they mean this ${r.called}:`)].filter(Boolean);
        },
      }),
    },

    // Each line goes over the wire by itself, with its ID, so a change to one is a small message.
    viewer: { script, compares: true, data(doc) { const tree = treeOf(doc); return { lines: rows(tree).map(r => [r.node.id, r.text]), end: endOf(tree) }; } },

    view(doc) {
      const tree = treeOf(doc), text = write(tree), { problems, kind } = look(text), wrong = new Set(problems.map(p => p.line)), { items } = read(text), wide = s => s.replace(/\t/g, '  ').length;
      return `<h1>${escape(this.title(doc))}</h1><p class="soft">${kind === 'library' ? 'A library' : 'A system'}, as its description. It is drawn where the viewer runs.</p>`
        + (problems.length ? `<ul class="wrong">${told(text, problems).slice(0, SHOW).map(p => `<li>${escape(p)}</li>`).join('')}</ul>` : '')
        + `<div class="lines">${rows(tree).map((r, i) => `<div data-id="${r.node.id}" data-edit="${r.node.id}" data-plain${wrong.has(items[i].line) ? ' class="bad"' : ''} style="margin-left:${Math.min(60, wide(r.at))}ch;margin-top:${r.node.gap ? 1 : 0}lh">${escape(r.node.text)}</div>`).join('')}</div>`;
    },
    edit(edit, id, value) { if (edit.node(id)?.kind !== 'line') throw new EditError('no_such_node', `there is no line ${id}`); edit.set(id, 'text', value.replace(/\s*[\r\n]+\s*/g, ' ').trim()); },
    css: `
body:has(#viewer){padding:0}#viewer{display:flex;flex-direction:column;height:100vh;min-height:420px}
h1{font-size:1.5rem;line-height:1.2;margin:0 0 .3rem}.soft{color:var(--soft);margin:0 0 1rem}.wrong{color:var(--bad);padding-inline-start:1.2rem}
.lines{font:14px/1.55 ui-monospace,"SF Mono",Menlo,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere}.lines .bad{text-decoration:underline wavy var(--bad)}`,
  });
};
