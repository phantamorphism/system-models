// The documents that lie beside one on disk, by the name they give themselves: whatever it uses, carries out or opens is most
// likely there. `side`: "before" or "after", which of NAME.before.txt and NAME.after.txt to take.
const fs = require('fs'), path = require('path');
exports.beside = (SV, file, side = 'after') => {
  const all = new Map(), twice = [], dir = path.dirname(path.resolve(file)), own = path.basename(file), other = side === 'after' ? /\.before\.txt$/ : /\.after\.txt$/;
  const names = fs.readdirSync(dir, { withFileTypes: true }).filter(f => f.name.endsWith('.txt') && !f.isDirectory()).map(f => f.name).sort();
  const stem = f => f.replace(/(\.before|\.after)?\.txt$/, '');
  const read = f => { try { return fs.readFileSync(path.join(dir, f), 'utf8'); } catch { return ''; } };
  for (const f of [own, ...names.filter(f => f !== own && !other.test(f)), ...names.filter(f => f !== own && other.test(f))]) {
    const text = read(f), n = SV.docName(text); if (!/^(system|library)[ \t]/m.test(text)) continue;
    const had = all.get(n.name); if (!had) all.set(n.name, { kind: n.kind, text, file: f });
    else if (stem(f) !== stem(had.file)) twice.push({ name: n.name, used: had.file, left: f });
  }
  return { docs: new Map([...all].map(([k, d]) => [k, { kind: d.kind, text: d.text }])), twice };
};
