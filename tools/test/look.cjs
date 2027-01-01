// Checks that tools/look.cjs finds the documents beside the one it draws. Needs RESVG, or the package installed.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : x); process.exitCode = 1; throw new Error(s); } console.log('ok', s); };
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'look-')), put = (f, t) => { const p = path.join(root, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); return p; };
const look = (...a) => execFileSync(process.execPath, [path.join(__dirname, '../look.cjs'), ...a], { encoding: 'utf8', cwd: os.tmpdir() });
try {
  const kitchen = put('a/kitchen.txt', 'system Kitchen\nuse Crockery\ndoes Plan\nserver Sink\n  does: Wash\nserver Stove\n  does: Cook\nflow Go every 3s\n  Stove -> Sink: Cup\n');
  put('a/plan.txt', 'system Plan\nserver Wash\nserver Cook\n'); put('a/notes.txt', 'The system is small.\n');
  put('a/words.after.txt', 'library Crockery\nentity Cup as drop\n  id: id\n'); put('a/words.before.txt', 'library Crockery\nentity Mug as drop\n  id: id\n');
  let said = look(kitchen, path.join(root, 'out')); ok(said.startsWith('reads cleanly') && !said.includes('both called') && fs.existsSync(path.join(root, 'out/top.png')), 'what a document uses and carries out is found beside it', said);
  put('a/zcopy.txt', 'library Crockery\nentity Cup as drop\n'); said = look(kitchen, path.join(root, 'out')); ok(said.startsWith('words.after.txt and zcopy.txt are both called Crockery. This reads words.after.txt\nreads cleanly'), 'two with one name are pointed out', said);
  const old = put('b/kitchen.txt', 'system Kitchen\nuse Crockery\nserver Sink\nserver Stove\nflow Go every 3s\n  Stove -> Sink: Mug\n'); put('b/words.txt', 'library Crockery\nentity Mug as drop\n  id: id\n');
  said = look(kitchen, path.join(root, 'out'), '--before', old); ok(said.includes('reads cleanly') && !/no (type|library|system) called/.test(said) && said.includes('CHANGES'), 'the version before has its own folder', said);
  const own = put('c/one.txt', 'system One\nuse Cloudflare\nworker Front\n'); ok(look(own, path.join(root, 'out')).startsWith('reads cleanly'), 'the examples stay at hand');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
