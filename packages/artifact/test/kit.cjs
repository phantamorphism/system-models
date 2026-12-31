// A small stand-in for "artifacts/type" and the document behind it, for tests that need nothing installed. The real ones
// are used by `npm run test:server`, which runs the whole server.
class EditError extends Error { constructor(code, message) { super(message); this.code = code; } }
const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const kit = { EditError, escape, command: c => c, defineType: t => t, only: rules => (name, value) => !Object.hasOwn(rules, name) ? `no ${name} here` : rules[name] && !rules[name].test(value) ? `${JSON.stringify(value)} is no ${name}` : null };

let ids = 0;
class Edit {
  constructor(doc) { this.doc = { root: doc.root, nodes: new Map([...doc.nodes].map(([k, n]) => [k, { ...n, children: [...n.children], props: { ...n.props } }])) }; this.ops = []; }
  node(id) { return this.doc.nodes.get(id); }
  put(id, { parent, after }) { if (parent === null) { this.doc.root = id; return; } const c = this.node(parent).children, i = after === null ? 0 : c.indexOf(after) + 1; if (after !== null && !i) throw new Error(`${after} is not in ${parent}`); c.splice(i, 0, id); }
  pull(id) { const p = this.node(this.node(id).parent); if (p) p.children = p.children.filter(c => c !== id); }
  insert(place, kind, props, id = 'n' + ++ids) { this.doc.nodes.set(id, { id, parent: place.parent, kind, props: { ...props }, children: [] }); this.put(id, place); this.ops.push(['insert', id]); return id; }
  set(id, k, v) { const { props } = this.node(id); if ((props[k] ?? null) === v) return; if (v === null) delete props[k]; else props[k] = v; this.ops.push(['set', id, k]); }
  move(id, place) {
    const n = this.node(id), c = this.node(n.parent).children, was = c[c.indexOf(id) - 1] ?? null; if (n.parent === place.parent && was === place.after) return;
    for (let up = place.parent; up; up = this.node(up).parent) if (up === id) throw new Error('into itself');
    this.pull(id); n.parent = place.parent; this.put(id, place); this.ops.push(['move', id]);
  }
  remove(id) { const n = this.node(id); if (!n) return; [...n.children].forEach(c => this.remove(c)); this.pull(id); this.doc.nodes.delete(id); this.ops.push(['delete', id]); }
  last(parent) { return { parent, after: this.node(parent).children.at(-1) ?? null }; }
}

/** One document of a type, changed as the server does it: the command, then follow, then the checks. */
class Document {
  constructor(type, text) {
    this.type = type; const edit = new Edit({ root: '', nodes: new Map() }), root = edit.insert({ parent: null, after: null }, 'model', {});
    edit.insert(edit.last(root), 'source', { '#text': (text ?? type.start('New').match(/<source>\n([\s\S]*)\n<\/source>/)[1]).replace(/\s+$/, '') }); this.done(edit);
  }
  done(edit) {
    this.type.follow(this.doc, edit);
    for (const n of edit.doc.nodes.values()) for (const [k, v] of Object.entries(n.props)) { const wrong = this.type.schema.elements[n.kind].attribute(k, v); if (wrong) throw new EditError('schema', wrong); }
    const wrong = this.type.check(edit.doc); if (wrong) throw new EditError('schema', wrong); this.doc = edit.doc; this.ops = edit.ops;
  }
  change(run) { const edit = new Edit(this.doc), said = run(edit); this.done(edit); return said; }
  run(name, input) { return this.change(edit => this.type.commands[name].run(edit, input, {})).join('\n'); }
  move(id, place) { this.change(edit => edit.move(id, place)); }
  type_(id, value) { this.change(edit => this.type.edit(edit, id, value)); }
  get text() { return this.type.viewer.data(this.doc).lines.map(l => l[1]).join('\n') + this.type.viewer.data(this.doc).end; }
  get read() { return this.type.read(this.doc, this.doc.root); }
  id(words) { return [...this.doc.nodes.values()].find(n => n.props.text === words).id; }
  count(op) { return new Set(this.ops.filter(o => o[0] === op).map(o => o[1])).size; }
}
module.exports = { kit, Edit, Document, EditError };
