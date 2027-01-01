#!/usr/bin/env node
// Reads a TypeScript project and prints its level of code, ready to paste into a system:
//   node tools/read-code.cjs SRC_DIR --host "worker API" [--with OTHER_SRC_DIR] [--depth 3] [--only "booking/**"] [--parts 20] [--lines 20] [--private] [--files src/]
//     --host     what runs it: the part the code is printed inside
//     --with     the same project before or after a change. Both get the same folding, so a difference is the code's, not the tool's
//     --depth    how many folders deep to open. Deeper ones are drawn closed
//     --only     read only these files (paths from SRC_DIR; *, ** and {a,b})
//     --parts    the most parts on one level (20), and --lines the most lines (20)
//     --private  also draw what a file keeps to itself
//     --files    also say where each thing is: what comes before the paths, such as "src/", "./" for nothing, or an address like
//                "https://github.com/acme/shop/blob/main/src", which then stands at the host
// It shows contracts and dependencies, not every function. What it folds goes to stderr, with the reason.
// It only reads files. Needs the "typescript" package (5.x): TYPESCRIPT=/path/to/typescript if it is not installed here.
//
// What is drawn:
//   a file or folder         a module. An index, main or mod file, or one named like its folder, is the folder's public face
//   an interface             when it asks for methods. Without methods it is only the shape of some data, so it is a type
//   a class                  when another file uses it, the project's own face offers it, or it keeps an interface
//   a function               when it works with an interface or a class, and another file uses it or the project's face offers it
//   a file of other functions  one closed block, and so is a folder of them when a level gets full. Left out when it touches nothing: no other module, no package, no files or network
//   a private helper         never, but what it uses counts as used by whoever in its file calls it
const fs = require('fs'), path = require('path');
let ts;
const FACE = /^(index|main|mod|public[-_]api)$/, SKIP_DIR = /^(node_modules|dist|build|coverage|__tests__|__mocks__|tests?|\..*)$/, SKIP_FILE = /(\.d\.[mc]?ts|[.-](test|spec|stories|bench)\.[mc]?tsx?)$/;
const TOUCHES = /^(node:)?(http|https|http2|net|tls|dgram|fs|fs\/promises|child_process|worker_threads|sqlite)$/, GLOBALS = /^(fetch|WebSocket|EventSource|XMLHttpRequest|localStorage|indexedDB|caches)$/;

const glob = g => { let s = '', deep = 0; for (let i = 0; i < g.length; i++) { const c = g[i]; if (c === '*') { if (g[i + 1] === '*') { s += '.*'; i++; if (g[i + 1] === '/') i++; } else s += '[^/]*'; } else if (c === '?') s += '[^/]'; else if (c === '{') { s += '(?:'; deep++; } else if (c === '}' && deep) { s += ')'; deep--; } else if (c === ',' && deep) s += '|'; else s += c.replace(/[.+^$()|[\]\\{}]/g, '\\$&'); } return new RegExp('^' + s + '$'); };
const base = rel => path.posix.basename(rel).replace(/\.[mc]?tsx?$/, ''), dirOf = rel => { const d = path.posix.dirname(rel); return d === '.' ? '' : d; };
const isFace = rel => FACE.test(base(rel)) || (dirOf(rel) && base(rel) === path.posix.basename(dirOf(rel)));

// ---- Reading: every top-level thing in every file, and what each one refers to. ----
function read(src, only) {
  const files = [], unread = {}; const want = only && glob(only);
  (function walk(d, rel) {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)) {
      const r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) { if (!SKIP_DIR.test(e.name)) walk(path.join(d, e.name), r); } else if (!e.isFile()) continue;
      else if (/\.[mc]?tsx?$/.test(e.name)) { if (!SKIP_FILE.test(e.name) && (!want || want.test(r))) files.push(r); }
      else if (/\.([mc]?jsx?|vue|svelte)$/.test(e.name)) unread[path.extname(e.name)] = (unread[path.extname(e.name)] || 0) + 1;
    }
  })(src, '');
  if (!files.length) throw new Error(`no TypeScript files in ${src}`);
  // Import shortcuts such as "@/x" are written in tsconfig.json. It is only parsed.
  let own = {}; for (let d = src, i = 0; i < 3; i++, d = path.dirname(d)) { const f = path.join(d, 'tsconfig.json'); if (fs.existsSync(f)) { const j = ts.readConfigFile(f, ts.sys.readFile); if (j.config) own = ts.parseJsonConfigFileContent({ compilerOptions: j.config.compilerOptions, files: [] }, ts.sys, d).options; break; } }
  const program = ts.createProgram(files.map(f => path.join(src, f)), { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, jsx: ts.JsxEmit.Preserve, noEmit: true, skipLibCheck: true, types: [], strict: true, baseUrl: own.baseUrl, paths: own.paths });
  const ck = program.getTypeChecker(), S = ts.SyntaxKind, P = { src, files: new Map(), units: [], unread, lost: new Set(), lazy: 0 };
  const byNode = new Map(), bySource = new Map();
  const mods = n => ts.canHaveModifiers(n) ? (ts.getModifiers(n) || []).map(m => m.kind) : [];
  const real = s => s && s.flags & ts.SymbolFlags.Alias ? ck.getAliasedSymbol(s) : s;
  const top = d => { for (let n = d; n; n = n.parent) if (byNode.has(n)) return byNode.get(n); return null; };
  const unitOf = s => { s = real(s); for (const d of (s && s.declarations) || []) { const u = top(d); if (u) return u; } return null; };
  const callable = t => t.getCallSignatures().length > 0;
  const asks = members => members.filter(m => ts.isMethodSignature(m) || (ts.isPropertySignature(m) && m.type && ts.isFunctionTypeNode(m.type)));

  for (const rel of files) {
    const sf = program.getSourceFile(path.join(src, rel)); if (!sf) continue;
    const F = { rel, sf, units: [], packages: new Set(), touches: false, start: null, face: new Set() }; P.files.set(rel, F); bySource.set(sf, F);
    const add = (name, node, kind, more) => { const had = F.units.find(u => u.name === name && name); const u = had || { name, kind, file: F, nodes: [], refs: new Set(), files: new Set(), keeps: [], keptBy: new Set() }; if (had && had.kind === 'data' && kind !== 'data') had.kind = kind; u.nodes.push(node); Object.assign(u, more); byNode.set(node, u); if (!had) { F.units.push(u); P.units.push(u); } return u; };
    for (const s of sf.statements) {
      const deft = mods(s).includes(S.DefaultKeyword), named = s.name && s.name.text || (deft ? base(rel) : null);
      if (ts.isImportDeclaration(s) || (ts.isExportDeclaration(s) && s.moduleSpecifier)) {
        const w = s.moduleSpecifier.text, types = s.importClause && s.importClause.isTypeOnly; if (types || s.isTypeOnly) continue;
        if (TOUCHES.test(w)) F.touches = true; else if (!/^(\.|node:)/.test(w) && !ts.isExportDeclaration(s) && !ck.getSymbolAtLocation(s.moduleSpecifier)?.declarations?.some(d => files.includes(path.relative(src, d.fileName || '').split(path.sep).join('/')))) { if (/^[@~#]\//.test(w)) P.lost.add(w); else F.packages.add(w); }
        if (/^\./.test(w) && !ck.getSymbolAtLocation(s.moduleSpecifier) && /(^|\/)[^.]*(\.[mc]?[jt]sx?)?$/.test(w)) P.lost.add(`${w} (in ${rel})`);
      } else if (ts.isExportDeclaration(s) || ts.isImportEqualsDeclaration(s) || ts.isEmptyStatement(s)) continue;
      else if (ts.isFunctionDeclaration(s)) add(named, s, 'function');
      else if (ts.isClassDeclaration(s)) add(named, s, 'class', { abstract: mods(s).includes(S.AbstractKeyword) });
      else if (ts.isInterfaceDeclaration(s)) add(named, s, 'data', { shape: s, asks: asks(s.members), members: s.members });
      else if (ts.isTypeAliasDeclaration(s)) { const o = ts.isTypeLiteralNode(s.type) ? s.type : null; add(named, s, 'data', o ? { shape: s, asks: asks(o.members), members: o.members } : { fn: ts.isFunctionTypeNode(s.type) }); }
      else if (ts.isEnumDeclaration(s)) add(named, s, 'data');
      else if (ts.isModuleDeclaration(s)) { if (!F.units.some(u => u.name === named)) add(named, s, 'const', { space: true }); else byNode.set(s, F.units.find(u => u.name === named)); }
      else if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) {
        const names = ts.isIdentifier(d.name) ? [d.name] : []; if (!names.length) { add(null, d, 'const'); continue; }
        let i = d.initializer; while (i && (ts.isAsExpression(i) || ts.isParenthesizedExpression(i) || ts.isSatisfiesExpression(i))) i = i.expression;
        if (i && ts.isClassExpression(i)) { add(d.name.text, d, 'class', { body: i }); continue; }
        const t = ck.getTypeAtLocation(d.name), props = i && ts.isObjectLiteralExpression(i) ? t.getProperties() : [];
        const table = props.length > 0 && props.every(p => callable(ck.getTypeOfSymbolAtLocation(p, d)));
        add(d.name.text, d, (i && ts.isFunctionLike(i)) || callable(t) || table ? 'function' : 'const', { body: i, table });
      } else if (ts.isExportAssignment(s)) {
        let e = s.expression; while (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e)) e = e.expression;
        if (!ts.isIdentifier(e)) { const t = ck.getTypeAtLocation(e), handles = ts.isObjectLiteralExpression(e) ? e.properties.filter(p => p.name && (ts.isMethodDeclaration(p) || (p.initializer && ts.isFunctionLike(p.initializer)))).map(p => p.name.getText()) : []; add(handles.length ? `${base(rel)} handlers` : base(rel), s, handles.length || callable(t) ? 'function' : 'const', { body: e, handles, entry: true }); }
      } else if (!(ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression))) { F.start = F.start || add('', s, 'start'); if (F.start.nodes[0] !== s) { F.start.nodes.push(s); byNode.set(s, F.start); } }
    }
  }
  // What is offered to other files.
  for (const F of P.files.values()) { const m = ck.getSymbolAtLocation(F.sf); for (const x of m ? ck.getExportsOfModule(m) : []) { const u = unitOf(x); if (u) { F.face.add(u); if (u.file === F) u.exported = true; } } }
  // Who refers to what. A call through a variable counts for the class or interface that has the method.
  for (const u of P.units) for (const node of u.nodes) (function walk(n) {
    if (ts.isIdentifier(n)) {
      let s = ck.getSymbolAtLocation(n); if (s && n.parent && ts.isShorthandPropertyAssignment(n.parent)) s = ck.getShorthandAssignmentValueSymbol(n.parent) || s;
      const to = s && unitOf(s); if (to && to !== u && (to.file === u.file || to.exported)) u.refs.add(to); // what another file keeps to itself can only be reached through something it does offer
      else if (!to && GLOBALS.test(n.text) && s && !(s.declarations || []).some(d => bySource.has(d.getSourceFile()))) u.file.touches = true;
    } else if (ts.isCallExpression(n) && n.expression.kind === S.ImportKeyword && n.arguments[0]) {
      const F = (ck.getSymbolAtLocation(n.arguments[0])?.declarations || []).map(d => bySource.get(d)).find(Boolean); if (F) u.files.add(F); else if (!ts.isStringLiteral(n.arguments[0])) P.lazy++;
    }
    ts.forEachChild(n, walk);
  })(node);
  // Interfaces, and who keeps them.
  const heir = c => (c.body || c.nodes[0]).heritageClauses || [];
  for (const u of P.units) {
    if (u.kind === 'class') for (const h of heir(u)) for (const t of h.types) { const to = unitOf(ck.getSymbolAtLocation(t.expression)); if (to && to !== u) { if (h.token === S.ImplementsKeyword) u.keeps.push(to); else u.base = to; } else if (h.token === S.ExtendsKeyword) u.outer = t.expression.getText(); }
    const said = u.kind === 'const' || u.kind === 'function' ? typeOf(u) : null; if (said) u.keeps.push(said);
  }
  function typeOf(u) { // a function that builds an object keeping an interface, or a constant that is one
    const n = u.nodes[u.nodes.length - 1], named = t => t && ts.isTypeReferenceNode(t) ? (/^(Promise|Readonly)$/.test(t.typeName.getText()) && t.typeArguments ? named(t.typeArguments[0]) : unitOf(ck.getSymbolAtLocation(t.typeName))) : null;
    const lit = e => { while (e && (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e))) e = e.expression; return e && ts.isObjectLiteralExpression(e); };
    if (ts.isVariableDeclaration(n) && n.type && lit(u.body)) return named(n.type);
    const f = u.body && ts.isFunctionLike(u.body) ? u.body : ts.isFunctionDeclaration(n) ? n : null; if (!f || !f.body || !f.type) return null;
    let builds = lit(f.body); const look = x => { if (ts.isReturnStatement(x) && lit(x.expression)) builds = true; if (!ts.isFunctionLike(x)) ts.forEachChild(x, look); }; if (ts.isBlock(f.body)) ts.forEachChild(f.body, look);
    return builds ? named(f.type) : null;
  }
  for (let again = true; again;) { // a promise asks for methods. Options with a callback in them are still only options
    again = false;
    for (const u of P.units) if (u.kind === 'data' && u.shape) {
      const must = u.asks.filter(q => !q.questionToken), kept = P.units.some(k => k.keeps.includes(u) && k.kind !== 'const'), up = ts.isInterfaceDeclaration(u.shape) ? (u.shape.heritageClauses || []).flatMap(h => h.types).map(t => unitOf(ck.getSymbolAtLocation(t.expression))).filter(Boolean) : [];
      u.up = up.find(x => x.kind === 'interface'); if ((must.length && (kept || must.length * 2 >= u.members.length)) || (u.up && u.asks.length)) { u.kind = 'interface'; again = true; }
    }
  }
  for (const u of P.units) {
    if (u.kind === 'class' && u.abstract) { const m = u.nodes[0].members.filter(x => ts.isMethodDeclaration(x) && mods(x).includes(S.AbstractKeyword) && !mods(x).includes(S.ProtectedKeyword)); const heirs = P.units.filter(k => k.base === u); if (heirs.length && m.length && (m.length * 2 >= u.nodes[0].members.length || P.units.some(k => k !== u && k.refs.has(u) && !heirs.includes(k)))) { u.kind = 'interface'; u.asks = m; u.half = true; } }
  }
  for (const u of P.units) { if (u.base && u.base.kind === 'interface') { u.keeps.unshift(u.base); u.base = null; } u.keeps = [...new Set(u.keeps)].filter(k => k.kind === 'interface' && k !== u); for (const k of u.keeps) k.keptBy.add(u); const wrong = (x, hop = 0) => !!x && hop < 9 && (/Error$/.test(x.outer || '') || /(Error|Exception)$/.test(x.name || '') || wrong(x.base, hop + 1)); u.error = u.kind === 'class' && wrong(u); }

  // ---- Words: signatures, fields and notes. ----
  const list = a => [...a];
  const say = (t, deep = 0) => { // a type in few words
    if (!t) return 'unknown'; const k = t.kind;
    if (k === S.StringKeyword) return 'text'; if (k === S.NumberKeyword) return 'number'; if (k === S.BooleanKeyword) return 'boolean'; if (k === S.VoidKeyword || k === S.UndefinedKeyword) return ''; if (k === S.UnknownKeyword || k === S.AnyKeyword) return 'unknown'; if (k === S.NeverKeyword) return 'never';
    if (ts.isParenthesizedTypeNode(t)) return say(t.type, deep); if (ts.isTypeOperatorNode(t)) return say(t.type, deep);
    if (ts.isArrayTypeNode(t)) { const e = say(t.elementType, deep); return /[ |]/.test(e) ? `list of ${e}` : e + '[]'; }
    if (ts.isFunctionTypeNode(t)) return 'callback'; if (ts.isTypeLiteralNode(t)) return 'options';
    if (ts.isTypePredicateNode(t)) return 'boolean';
    if (ts.isTypeReferenceNode(t)) {
      const n = t.typeName.getText().split('.').pop(), a = t.typeArguments;
      if (/^(Promise|PromiseLike|Awaited|Awaitable|MaybePromise|Readonly|Partial)$/.test(n) && a) return say(a[0], deep);
      if (/^(Array|ReadonlyArray|Set|ReadonlySet)$/.test(n) && a) return say(a[0], deep) + '[]';
      if (/^(AsyncGenerator|AsyncIterable|AsyncIterableIterator|ReadableStream|Generator|Iterable|IterableIterator|Observable)$/.test(n) && a) return 'stream of ' + say(a[0], deep);
      return n;
    }
    if (ts.isUnionTypeNode(t)) {
      const none = x => x.kind === S.UndefinedKeyword || (ts.isLiteralTypeNode(x) && x.literal.kind === S.NullKeyword), some = [...new Set(t.types.filter(x => !none(x)).map(x => say(x, deep + 1).replace(/\?$/, '')).filter(Boolean))], out = some.join(' | ');
      return (out.length > 44 ? (some.every(x => /^'/.test(x)) ? 'text' : some.slice(0, 2).join(' | ') + ' | …') : out) + (t.types.some(none) || t.types.some(x => /^Promise<.*(null|undefined)/.test(x.getText())) ? '?' : '');
    }
    const s = t.getText().replace(/\s+/g, ' '); return s.length > 40 ? 'unknown' : s;
  };
  const signature = d => {
    const f = d.type && ts.isFunctionTypeNode(d.type) ? d.type : d; if (!f.parameters) return say(f.type) || 'value';
    const ps = list(f.parameters).filter(p => p.name.getText() !== 'this').map(p => { const w = say(p.type), id = ts.isIdentifier(p.name) ? p.name.text.replace(/^_/, '') : 'options'; return (/^[A-Z]/.test(w) && w.length > 1 ? w : id) + (p.questionToken || p.initializer ? '?' : ''); });
    let back = f.type ? say(f.type) : ''; if (!f.type && !ts.isSetAccessor(f)) { const g = ck.getSignatureFromDeclaration(f), t = g && ck.typeToString(ck.getReturnTypeOfSignature(g)).replace(/^Promise<(.*)>$/, '$1'); back = !t || /^(void|any|undefined)$/.test(t) ? '' : t.length > 40 ? 'unknown' : t.replace(/\bstring\b/g, 'text'); }
    return clean([ps.join(', '), back && '-> ' + back].filter(Boolean).join(' ') || '-> nothing');
  };
  const clean = s => s.replace(/\s+/g, ' ').replace(/(^|\s)#/g, '$1').replace(/\s*\u2014\s*/g, ', ').trim();
  P.methods = u => {
    if (u.kind === 'interface') { const seen = new Set(); return u.asks.filter(q => /^\w+$/.test(q.name.getText()) && !seen.has(q.name.getText()) && seen.add(q.name.getText())).map(q => ({ name: q.name.getText(), sig: signature(q) + (q.questionToken ? ' (optional)' : '') })); }
    const seen = new Set(), c = u.body || u.nodes[0];
    return list(c.members || []).filter(m => (ts.isMethodDeclaration(m) || ts.isGetAccessor(m)) && ts.isIdentifier(m.name) && !/^_/.test(m.name.text) && !mods(m).some(k => k === S.PrivateKeyword || k === S.ProtectedKeyword) && !seen.has(m.name.text) && seen.add(m.name.text)).map(m => ({ name: m.name.text, sig: signature(m) }));
  };
  P.state = u => { // what an object holds that changes: lists and maps, and fields set again after it was made
    const c = u.body || u.nodes[0], set = new Set(), look = n => { if (ts.isConstructorDeclaration(n)) return; if (((ts.isBinaryExpression(n) && n.operatorToken.kind >= S.FirstAssignment && n.operatorToken.kind <= S.LastAssignment && n.left) || ((ts.isPrefixUnaryExpression(n) || ts.isPostfixUnaryExpression(n)) && n.operand)) && ts.isPropertyAccessExpression(n.left || n.operand) && (n.left || n.operand).expression.kind === S.ThisKeyword) set.add((n.left || n.operand).name.text); ts.forEachChild(n, look); }; ts.forEachChild(c, look);
    return list(c.members || []).filter(m => ts.isPropertyDeclaration(m) && !mods(m).includes(S.StaticKeyword) && (set.has(m.name.getText()) || (m.initializer && (ts.isArrayLiteralExpression(m.initializer) || (ts.isNewExpression(m.initializer) && /^(Map|Set|WeakMap|Array)$/.test(m.initializer.expression.getText())))))).map(m => m.name.getText().replace(/^[#_]+/, '').replace(/([a-z])([A-Z])/g, (_, a, b) => a + ' ' + b.toLowerCase()));
  };
  P.note = u => { // the first sentence of its own comment
    for (const n of u.nodes) for (const d of ts.getJSDocCommentsAndTags(ts.isVariableDeclaration(n) ? n.parent.parent : n)) if (ts.isJSDoc(d) && d.comment) {
      const s = clean((ts.getTextOfJSDocComment(d.comment) || '').replace(/\{@link\s+([^}|]+)[^}]*\}/g, '$1').replace(/[`*]/g, '').split(/\n\s*\n/)[0]).replace(/^(.*?[a-z)\]]{2,}\.)(\s|$).*/, '$1').replace(/\.$/, '');
      if (s && !/:$/.test(s) && !/https?:|^@/.test(s)) return s.length > 120 ? s.slice(0, 118).replace(/\s\S*$/, '') + ' …' : s;
    }
    return '';
  };
  const plain = (t, out) => { if (!t) return out; if (ts.isTypeReferenceNode(t)) { const u = unitOf(ck.getSymbolAtLocation(t.typeName)); if (u && u.kind === 'data' && u.shape && u.members.length) out.add(u); (t.typeArguments || []).forEach(a => plain(a, out)); } else if (ts.isUnionTypeNode(t)) t.types.forEach(a => plain(a, out)); else if (ts.isArrayTypeNode(t)) plain(t.elementType, out); else if (ts.isParenthesizedTypeNode(t)) plain(t.type, out); return out; };
  const heads = u => u.nodes.map(n => u.body && ts.isFunctionLike(u.body) ? u.body : n).filter(n => ts.isFunctionLike(n));
  P.takes = u => heads(u).reduce((o, f) => (f.parameters.forEach(p => plain(p.type, o)), o), new Set());
  P.gives = u => heads(u).reduce((o, f) => plain(f.type, o), new Set());
  P.mentions = u => (u.asks || []).reduce((o, q) => { const f = q.type && ts.isFunctionTypeNode(q.type) ? q.type : q; (f.parameters || []).forEach(p => plain(p.type, o)); return plain(f.type, o); }, new Set());
  P.fields = u => { const t = ck.getTypeAtLocation(u.shape.name), out = []; for (const p of t.getProperties()) { const d = (p.declarations || [])[0]; if (!d || !bySource.has(d.getSourceFile()) || !/^\w+$/.test(p.name)) continue; const w = ts.isPropertySignature(d) ? clean(say(d.type)) || 'nothing' : 'callback'; out.push(`${p.name}: ${w}${d.questionToken && !/\?$/.test(w) ? '?' : ''}`); } return out; };
  return P;
}

// ---- Choosing: which of it says something about the design. Two versions are judged together. ----
function judge(P) {
  const front = [...P.files.values()].filter(F => !dirOf(F.rel) && isFace(F.rel)), face = new Set(front.flatMap(F => [...F.face])), facts = new Map();
  const users = new Map(P.units.map(u => [u, new Set()])), imported = new Set();
  for (const u of P.units) { for (const r of u.refs) if (r.file !== u.file) { users.get(r).add(u.file); imported.add(r.file); } for (const f of u.files) imported.add(f); }
  for (const F of P.files.values()) if (!F.units.length) for (const u of F.face) imported.add(u.file);
  const big = u => (u.kind === 'interface' || u.kind === 'class') && !u.error;
  const plainly = !P.units.some(big); // a project without a class or an interface is drawn by its functions
  const works = u => { const seen = new Set([u]), go = x => { for (const r of x.refs) { if (big(r)) return true; if (!seen.has(r) && r.kind !== 'data' && r.file === u.file && !r.exported) { seen.add(r); if (go(r)) return true; } } return false; }; return go(u); };
  for (const F of P.files.values()) {
    const f = { rel: F.rel, parts: new Map(), touches: F.touches || F.packages.size > 0, reach: false, score: 0, start: 0, any: false }; facts.set(F.rel, f);
    const fresh = !front.length && !imported.has(F); // nobody imports it, so something outside starts it
    for (const u of F.units) {
      if ([...u.refs].some(r => r.file !== F && r.kind !== 'data')) f.reach = true;
      if (u.kind === 'data') continue; const from = users.get(u).size, out = new Set([...u.refs].filter(r => r.kind !== 'data').map(r => r.file)).size, offered = face.has(u) || (u.exported && fresh) || u.entry;
      if (u.kind === 'start') { f.start = out + (F.units.some(big) ? 1 : 0); continue; }
      if (!u.name || u.kind === 'const') continue; f.any = true;
      const open = offered || (u.exported && from > 0);
      let how = 'private', score = 0;
      if (u.error) how = open ? 'error' : 'private';
      else if (u.kind === 'interface') { if (open || u.keptBy.size) how = 'part'; score = 60 + 15 * Math.min(4, u.keptBy.size) + 4 * Math.min(10, from); }
      else if (u.kind === 'class') { if (open || u.keeps.length) how = 'part'; score = 30 + (u.keeps.length ? 25 : 0) + 4 * Math.min(10, from) + (offered ? 25 : 0); }
      else { if ((open && (works(u) || plainly)) || u.entry || u.keeps.length) how = 'part'; else if (open) how = 'helper'; score = (works(u) ? 14 : 4) + 3 * Math.min(5, from) + (offered ? 8 : 0) + 2 * Math.min(8, out) + (u.keeps.length ? 25 : 0) + (u.name === base(F.rel) || front.includes(F) ? 12 : 0); }
      if (how === 'private' && u.exported) how = 'unused';
      f.parts.set(u.name, { name: u.name, how, score, fn: u.kind === 'function', kind: u.kind, used: from > 0, works: u.kind !== 'function' || u.entry || u.keeps.length > 0 || works(u) });
    }
    f.score = 3 * new Set(F.units.flatMap(u => [...users.get(u)])).size + (F.touches ? 45 : 0) + (f.start > 1 ? 12 : 0);
  }
  return facts;
}
function merge(all) {
  const out = new Map();
  const rank = ['private', 'unused', 'error', 'helper', 'part'];
  for (const facts of all) for (const [rel, f] of facts) {
    const o = out.get(rel); if (!o) { out.set(rel, { ...f, parts: new Map([...f.parts].map(([k, v]) => [k, { ...v }])) }); continue; }
    for (const k of ['touches', 'reach', 'any']) o[k] = o[k] || f[k]; for (const k of ['score', 'start']) o[k] = Math.max(o[k], f[k]);
    for (const [n, p] of f.parts) { const q = o.parts.get(n); if (!q) o.parts.set(n, { ...p }); else { q.both = 1; q.how = rank[Math.max(rank.indexOf(q.how), rank.indexOf(p.how))]; q.score = Math.max(q.score, p.score); q.fn = q.fn && p.fn; q.used = q.used || p.used; q.works = q.works || p.works; } }
  }
  return new Map([...out].sort((a, b) => a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1));
}
function plan(facts, opt) {
  const log = [], tree = { dir: '', files: [], folders: [], kids: null };
  const folder = d => { if (!d) return tree; const up = folder(dirOf(d)); let x = up.folders.find(q => q.dir === d); if (!x) up.folders.push(x = { dir: d, files: [], folders: [] }); return x; };
  const helpers = [], idle = [], unused = [], errors = [], starts = [], privates = [];
  for (const f of facts.values()) {
    const all = [...f.parts.values()], where = p => `${p.name} (${f.rel})`;
    f.shown = all.filter(p => p.how === 'part' || (opt.private && p.how !== 'error')); f.other = all.filter(p => p.how === 'helper' && !f.shown.includes(p));
    privates.push(...all.filter(p => p.how === 'private' && !f.shown.includes(p)).map(where)); unused.push(...all.filter(p => p.how === 'unused' && !f.shown.includes(p)).map(where)); errors.push(...all.filter(p => p.how === 'error').map(where));
    if (!f.shown.length) {
      if (f.other.length || f.start > 1) { if (f.touches || f.reach || f.start > 1) f.state = 'closed'; else { f.state = 'gone'; idle.push(`${f.rel}: ${f.other.map(p => p.name).join(', ')}`); } } else { f.state = 'gone'; if (f.start) starts.push(f.rel); }
    } else { f.state = 'open'; if (f.shown.every(p => p.fn && p.kind === 'function') && !f.touches && !f.reach && f.shown.length === 1 && dirOf(f.rel) === '') { f.state = 'gone'; idle.push(`${f.rel}: ${f.shown[0].name}`); } }
    if (f.state !== 'gone') folder(dirOf(f.rel)).files.push(f);
  }
  const fileItems = f => { const o = f.other.filter(p => p.used); if (o.length === 1) { f.shown.push(o[0]); f.other = f.other.filter(p => p !== o[0]); } return [...f.shown.map(p => ({ part: p, f, score: p.score })), ...(o.length > 1 ? [{ rest: true, f, score: 1e9 }] : [])]; };
  const build = (x, deep) => { // a folder's own parts: its face's, then those of files that hold one thing, then files and folders
    x.kids = []; const names = new Map(); for (const f of x.files) if (f.state === 'open') for (const p of f.shown) names.set(p.name, (names.get(p.name) || 0) + 1);
    for (const f of x.files) {
      f.at = x.dir; if (f.state === 'closed') { x.kids.push({ closed: true, f, score: f.score }); continue; }
      const alone = x.dir && f.shown.length === 1 && f.other.filter(p => p.used).length === 0 && names.get(f.shown[0].name) === 1;
      if ((x.dir && isFace(f.rel)) || alone) { f.inline = true; x.kids.push(...fileItems(f)); } else x.kids.push({ f, kids: fileItems(f) });
    }
    for (const y of x.folders) { build(y, deep + 1); if (!y.kids.length) continue; if (y.kids.length === 1 && !y.files.some(f => isFace(f.rel)) && x.kids.every(k => !k.part || k.part.name !== y.kids[0].part?.name)) { x.kids.push(...y.kids); y.melted = true; continue; } x.kids.push(deep >= opt.depth ? { closed: true, x: y, score: 40 } : { x: y, kids: y.kids }); }
  };
  build(tree, 0);
  // No level may show more than it can carry. It shows a thing's children and theirs.
  const full = [], small = [], weigh = k => k.score !== undefined ? k.score : Math.max(0, ...k.kids.map(weigh)) + 2 * k.kids.length;
  const settle = node => {
    const most = Math.min(opt.parts, opt.tight.get(node.x ? node.x.dir : node.f ? node.f.rel : '') ?? 99);
    const count = () => node.kids.reduce((s, k) => s + (k.kids ? Math.max(1, k.kids.length) : 1), 0);
    while (count() > most) {
      // First what holds no contract and works with none: a whole folder or file of functions becomes one block.
      const dull = k => k.kids && k.kids.every(q => q.rest || (q.part ? !q.part.works : q.closed || dull(q))), shutIt = node.kids.filter(k => k.kids && k.kids.length > 1 && dull(k)).sort((a, b) => weigh(a) - weigh(b))[0];
      if (shutIt) { shutIt.score = weigh(shutIt); delete shutIt.kids; shutIt.closed = true; if (shutIt.f) shutIt.f.state = 'closed'; full.push((shutIt.f ? shutIt.f.rel : shutIt.x.dir + '/') + ' (now one block)'); continue; }
      const all = node.kids.flatMap(k => k.kids && k.kids.length ? k.kids.map(q => ({ q, home: k })) : [{ q: k, home: node }]).filter(c => !c.q.rest); if (!all.length) break;
      const { q, home } = all.sort((a, b) => weigh(a.q) - weigh(b.q) || (b.home.kids.length - a.home.kids.length) * (a.home !== node && b.home !== node ? 1 : 0) || (a.home === node) - (b.home === node))[0];
      if (home !== node && home.top === undefined) home.top = weigh(home);
      home.kids.splice(home.kids.indexOf(q), 1);
      if (q.part) { q.f.shown = q.f.shown.filter(p => p !== q.part); if (q.part.used && q.part.fn) { q.f.other.push(q.part); if (q.f.other.filter(p => p.used).length > 1 && !home.kids.some(k => k.rest && k.f === q.f)) home.kids.push({ rest: true, f: q.f, score: 1e9 }); } small.push(`${q.part.name} (${q.f.rel})`); q.f.cut = [...(q.f.cut || []), q.part.name]; }
      else { const it = q.f ? q.f.rel : q.x.dir + '/'; (q.f || q.x).state = 'gone'; if (q.x) q.x.gone = true; full.push(it); if (home.x) (home.x.cut = home.x.cut || []).push(path.posix.basename(it)); }
      if (home !== node && !home.kids.filter(k => !k.rest).length) { home.closed = true; home.score = home.f ? home.top / 2 : home.top; // it now stands for all that was in it
        delete home.kids; if (home.f) home.f.state = 'closed'; }
    }
    for (const k of node.kids) if (k.kids) settle(k);
  };
  settle(tree);
  const tell = (title, a, max = 12) => { if (a.length) log.push(`${title}: ${a.slice(0, max).join('; ')}${a.length > max ? `; and ${a.length - max} more` : ''}`); };
  tell('folded so a level can be read, whole files or folders', full, 30); tell('folded for the same reason, single parts', small, 30);
  tell('left out, helpers that touch nothing', idle); tell('left out, exported but no other file uses them', unused); tell('left out, kinds of error', errors); tell('left out, only start something', starts); tell(`left out, private to their file (${privates.length})`, privates, 8);
  return { tree, facts, log };
}

// ---- Printing one version, with what was chosen for both. ----
function print(P, pl, opt) {
  const out = [], warn = [], el = new Map(), shut = new Map(), blocks = new Map(); // unit -> drawn thing, file -> the closed block it is in, file -> its module
  const has = f => P.files.has(f.rel), unit = (f, n) => has(f) && P.files.get(f.rel).units.find(u => u.name === n && u.kind !== 'data');
  const closeAll = (x, node) => { for (const f of pl.facts.values()) if (f.rel.startsWith(x.dir + '/') && has(f)) shut.set(P.files.get(f.rel), node); };
  const lead = a => a.filter(p => p.used).sort((x, y) => (y.both || 0) - (x.both || 0) || y.score - x.score || (x.name < y.name ? -1 : 1))[0].name + ' and others'; // the same name in both versions
  const make = (k, parent) => {
    if (k.part) { const u = unit(k.f, k.part.name); if (!u) return null; const n = { kind: u.kind, name: u.name, unit: u, units: [u], parent, fact: k.f }; el.set(u, n); return n; }
    if (k.rest) { const us = k.f.other.map(p => unit(k.f, p.name)).filter(Boolean); if (!us.length) return null; const n = { kind: 'function', name: lead(k.f.other), units: us, parent, fact: k.f, rest: true }; us.forEach(u => el.set(u, n)); return n; }
    if (k.f) { if (!has(k.f)) return null; const F = P.files.get(k.f.rel), n = { kind: 'module', name: path.posix.basename(k.f.rel), file: F, parent, units: k.closed ? F.units : F.start ? [F.start] : [], kids: [] }; if (k.closed) shut.set(F, n); else { n.fact = k.f; n.kids = sort(k.kids.map(q => make(q, n)).filter(Boolean)); if (!n.kids.length) { n.units = F.units; shut.set(F, n); } } blocks.set(F, n); return n; }
    const n = { kind: 'module', name: path.posix.basename(k.x.dir), dir: k.x.dir, parent, units: [], kids: [], cut: k.x.cut }; const inside = [...P.files.values()].filter(F => F.rel.startsWith(k.x.dir + '/')); if (!inside.length) return null;
    if (k.closed) { closeAll(k.x, n); n.units = inside.flatMap(F => F.units); n.face = inside.find(F => dirOf(F.rel) === k.x.dir && isFace(F.rel)); return n; }
    n.kids = sort(k.kids.map(q => make(q, n)).filter(Boolean)); if (!n.kids.length) return null; n.face = inside.find(F => dirOf(F.rel) === k.x.dir && isFace(F.rel)); return n;
  };
  const sort = a => { const r = n => n.rest ? 3 : ['interface', 'class', 'function', 'module'].indexOf(n.kind) * (n.kind === 'module' ? 2 : 1); return a.sort((x, y) => r(x) - r(y)); };
  const used = new Set(P.units.flatMap(u => [...u.refs].filter(r => r.file !== u.file)));
  const host = { kind: 'host', name: opt.host.replace(/^\S+\s+/, ''), full: opt.host.replace(/^\S+\s+/, ''), kids: [] }; host.kids = sort(pl.tree.kids.map(k => make(k, host)).filter(Boolean));
  // Names, the way the reader of the text gives them: the second of two gets its module in front.
  const seen = new Map(), twins = new Set(), walk = (n, f) => { for (const k of n.kids || []) { f(k); walk(k, f); } };
  walk(host, n => { if (seen.has(n.name)) { twins.add(n.name); n.full = n.parent.full + '/' + n.name; } else { seen.set(n.name, n); n.full = n.name; } });
  const call = n => n.full !== n.name ? n.full : twins.has(n.name) ? n.parent.full + '/' + n.name : n.name;
  const ups = n => { const a = []; for (; n; n = n.parent) a.push(n); return a; };
  const find = u => el.get(u) || shut.get(u.file) || null;
  const uses = n => { // straight, or through something its own file keeps to itself
    const got = new Set(), whole = new Set(), done = new Set(), go = u => {
      if (done.has(u)) return; done.add(u);
      for (const f of u.files) { const t = blocks.get(f) || shut.get(f); if (t) got.add(t); }
      for (const r of u.refs) { if (r.kind === 'data') continue; const t = find(r); if (t) got.add(t); else if (r.file === u.file) go(r); else { const h = homeOf(r.file); if (h) whole.add(h); } }
    };
    n.units.forEach(go); if (n.unit && n.unit.kind !== 'interface') { if (n.unit.base) { const t = find(n.unit.base); if (t) got.add(t); } n.unit.keeps.forEach(k => got.delete(el.get(k))); }
    for (const h of whole) if (![...got].some(t => ups(t).includes(h))) got.add(h); // folded there: the line goes to the module
    return [...got].filter(t => t !== n && !ups(n).includes(t) && !ups(t).includes(n));
  };
  const homeOf = F => { if (blocks.has(F)) return blocks.get(F); let best = null; walk(host, n => { if (n.dir && F.rel.startsWith(n.dir + '/') && (!best || n.dir.length > best.dir.length)) best = n; }); return best; };
  const types = opt.types, known = u => u && types.get(u.name) === u.file.rel;
  const contracts = [], lines = [], put = (d, s) => lines.push('  '.repeat(d) + s);
  const taken = new Set(); walk(host, n => { if (n.kind === 'interface') taken.add(n.name); });
  const names = (a, max = 8) => a.length > max ? `${a.slice(0, max).join(', ')} and ${a.length - max} more` : a.join(', ');
  const web = /^https?:/.test(opt.files || ''), before = web ? '' : (opt.files || '').replace(/^(\.\/)+|^\.$/, '').replace(/([^/])$/, '$1/');
  const place = n => { const u = n.unit || n.rest && n.units[0], F = u ? u.file : n.face || n.file; if (!F) return n.dir ? `${before}${n.dir}/` : ''; const s = n.unit && u.nodes[0]; return before + F.rel + (s ? `:${F.sf.getLineAndCharacterOfPosition(s.getStart(F.sf)).line + 1}` : ''); };
  const show = (n, d) => {
    put(d, `${n.kind} ${n.name}`); const u = n.unit, note = [];
    if (u) { const t = P.note(u); if (t) note.push(t); if (u.half) note.push('An abstract class: part of the work is done in it'); if (u.outer && !u.error) note.push(`Extends ${u.outer}`); if (u.handles) note.push(`Answers ${u.handles.join(', ')}`); if (u.table) note.push('A table of functions'); }
    const mine = n.kids && n.kids.length ? null : n.kind === 'module' && [...(n.face ? n.face.face : new Set(n.units.filter(x => x.exported)))].filter(x => x.kind !== 'data' && used.has(x)).map(x => x.name).filter(Boolean);
    if (mine && mine.length) note.push(`Offers ${names(mine)}`); if (n.rest) note.push(names(n.units.map(x => x.name)));
    if (n.cut) note.push(`Also holds ${names(n.cut)}`); else if (n.fact && n.kind === 'module' && n.fact.cut) { const c = n.fact.cut.filter(x => P.files.get(n.fact.rel).units.some(y => y.name === x) && !n.fact.other.some(p => p.name === x && n.kids.some(k => k.rest))); if (c.length) note.push(`Also offers ${names(c)}`); }
    let is = null; if (u) { const k = u.kind === 'interface' ? (u.up ? [u.up] : u.keeps) : u.keeps, drawn = k.map(x => el.get(x)).filter(Boolean).sort((a, b) => b.unit.keptBy.size - a.unit.keptBy.size); is = drawn[0]; if (drawn.length > 1) { note.push(`Also keeps ${names(drawn.slice(1).map(x => x.name))}`); warn.push(`${u.name} keeps ${drawn.length} interfaces. Only one fits after "is", so ${drawn.slice(1).map(x => x.name).join(', ')} is in its note`); } }
    if (note.length) put(d + 1, `note: ${note.join('. ')}`);
    if (is) put(d + 1, `is: ${is.name}`);
    if (opt.files) { const at = place(n); if (at) put(d + 1, `file: ${at}`); }
    if (u && u.kind === 'interface') { const q = P.methods(u).filter(m => !/^(is|note)$/.test(m.name) || !warn.push(`${u.name} asks for "${m.name}", which means something else in a description`)); q.forEach(m => put(d + 1, `${m.name}: ${m.sig}`)); const lost = uses(n); if (lost.length) warn.push(`${u.name} mentions ${names(lost.map(x => x.name))}. An interface can't say "uses", so no line is drawn`); }
    if (u && u.kind === 'class') {
      const s = P.state(u); if (s.length) put(d + 1, `state: ${s.slice(0, 5).join(', ')}`);
      if (!is && !taken.has(u.name)) { const q = P.methods(u); if (q.length) { taken.add(u.name); contracts.push(`contract ${u.name}`, ...q.map(m => `  ${m.name}: ${m.sig}`)); put(d + 1, `is: ${u.name}`); } }
    }
    if (u && u.kind === 'function') { for (const w of ['takes', 'gives']) { const t = [...P[w](u)].filter(known).map(x => x.name); if (t.length) put(d + 1, `${w}: ${t.join(', ')}`); } }
    if (n.kids && n.kids.length) { const e = n.face ? n.kids.filter(k => k.unit ? n.face.face.has(k.unit) : k.rest && k.units.every(x => n.face.face.has(x))) : n.file ? n.kids.filter(k => k.rest || k.unit.exported) : []; if (e.length) put(d + 1, `exposes: ${e.map(k => k.name).join(', ')}`); }
    if (!u || u.kind !== 'interface') { const t = uses(n).map(call).sort(); if (t.length) put(d + 1, `uses: ${t.join(', ')}`); }
    (n.kids || []).forEach(k => show(k, d + 1));
  };
  host.kids.forEach(k => show(k, 1));
  for (const u of P.units.filter(known).sort((a, b) => a.name < b.name ? -1 : 1)) out.push(`entity ${u.name}`, ...P.fields(u).map(f => '  ' + f));
  if (out.length) out.push(''); if (contracts.length) out.push('# What each class offers to others', ...contracts, '');
  out.push(opt.host, ...(web ? [`  file: ${opt.files}`] : []), ...lines);
  const outside = new Map(); for (const F of P.files.values()) for (const p of F.packages) outside.set(p, [...(outside.get(p) || []), F.rel]);
  if (outside.size) warn.push(`packages it leans on, not drawn: ${[...outside].map(([p, f]) => `${p} (${f.length > 2 ? f.length + ' files' : f.join(', ')})`).join('; ')}`);
  const spaces = P.units.filter(u => u.space); if (spaces.length) warn.push(`namespaces are not opened: ${names(spaces.map(u => u.name))}`);
  const fns = P.units.filter(u => u.fn && u.exported); if (fns.length) warn.push(`types that are one function are not drawn as interfaces: ${names(fns.map(u => u.name))}`);
  if (P.lost.size) warn.push(`imports that lead nowhere: ${names([...P.lost])}`); if (P.lazy) warn.push(`${P.lazy} imports whose path is worked out while running can't be followed`);
  const un = Object.entries(P.unread); if (un.length) warn.push(`not TypeScript, so not read: ${un.map(([e, n]) => `${n} ${e}`).join(', ')}`);
  let parts = 0; walk(host, () => parts++);
  // How many lines each level shows, to see where it is still a tangle.
  const drawn = []; walk(host, n => uses(n).concat(n.unit ? n.unit.keeps.map(k => el.get(k)).filter(Boolean) : []).forEach(t => drawn.push([n, t]))); const levels = new Map(), rows = [];
  for (const n of [host, ...(() => { const a = []; walk(host, k => k.kids && k.kids.length && a.push(k)); return a; })()]) { const on = new Set(n.kids.flatMap(k => k.kids && k.kids.length ? k.kids : [k])), rep = x => ups(x).find(y => on.has(y)), seenAt = new Set(); for (const [a, b] of drawn) { const i = rep(a), j = rep(b); if (i && j && i !== j) seenAt.add([i.full, j.full].sort().join('|')); } levels.set(n === host ? '' : n.dir || n.file.rel, { lines: seenAt.size, parts: on.size }); rows.push(`${n.name} ${on.size} parts, ${seenAt.size} lines`); }
  return { text: out.join('\n') + '\n', warn, parts, levels, rows };
}
function pickTypes(all, pl) { // the data that the drawn functions and interfaces speak of, most spoken of first
  const n = new Map(); for (const P of all) for (const f of pl.facts.values()) if (f.state === 'open') for (const p of f.shown) { const u = P.files.get(f.rel)?.units.find(x => x.name === p.name); if (u) for (const t of [...P.takes(u), ...P.gives(u), ...P.mentions(u)]) { const k = t.name + '|' + t.file.rel; n.set(k, (n.get(k) || 0) + 1); } }
  const out = new Map(), left = []; for (const [k] of [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) { const [name, rel] = k.split('|'); if (out.has(name) || out.size >= 12) left.push(`${name} (${rel})`); else out.set(name, rel); }
  if (left.length) pl.log.push(`types left out: ${left.slice(0, 12).join('; ')}${left.length > 12 ? `; and ${left.length - 12} more` : ''}`); return out;
}
exports.readCode = (src, o = {}) => {
  ts = ts || require(process.env.TYPESCRIPT || 'typescript');
  const opt = { host: 'process Program', depth: 3, parts: 20, lines: 20, ...o, tight: new Map() }, first = path.resolve(src), all = [first, ...(o.with ? [path.resolve(o.with)] : [])].sort().map(d => read(d, o.only)), own = all.find(P => P.src === first), facts = all.map(judge); // always in the same order, so both get the same choices
  for (;;) { // fold, look at the lines, and fold a little more where they are still a tangle
    const pl = plan(merge(facts), opt); opt.types = pickTypes(all, pl); const both = all.map(P => print(P, pl, opt)); let again = false;
    for (const b of both) for (const [at, l] of b.levels) if (l.lines > opt.lines && l.parts > 6) { opt.tight.set(at, Math.min(l.parts, opt.parts, opt.tight.get(at) ?? 99) - 1); again = true; }
    if (again) continue;
    const r = both[all.indexOf(own)]; return { text: r.text, notes: [`${own.files.size} files, ${own.units.filter(u => u.name).length} declarations, drawn as ${r.parts} parts: ${r.rows.slice(0, 8).join('; ')}${r.rows.length > 8 ? '; …' : ''}`, ...pl.log, ...r.warn] };
  }
};
if (require.main === module) {
  const a = process.argv.slice(2), o = {}; let src = null;
  const die = m => { console.error(m); process.exit(1); };
  while (a.length) { const w = a.shift(); if (w === '--private') o.private = true; else if (/^--(host|with|depth|only|parts|lines|files)$/.test(w)) { const v = a.shift(); if (v === undefined) die(`${w} needs a value`); o[w.slice(2)] = /depth|parts|lines/.test(w) ? +v : v; } else if (/^--/.test(w) || src) die(`can't read ${w}. Usage: read-code.cjs SRC_DIR --host "worker API" [--with OTHER_SRC_DIR] [--depth N] [--only GLOB] [--parts N] [--lines N] [--private] [--files BEFORE]`); else src = w; }
  if (!src || !fs.existsSync(src)) die('Usage: read-code.cjs SRC_DIR --host "worker API" [--with OTHER_SRC_DIR] [--depth N] [--only GLOB] [--parts N] [--lines N] [--private] [--files BEFORE]');
  if (o.host && !/^[a-z]\w*\s+\S/.test(o.host)) die('--host is a kind and a name, like "worker API"');
  if (o.depth !== undefined && !(o.depth >= 0) || o.parts !== undefined && !(o.parts > 1) || o.lines !== undefined && !(o.lines > 0)) die('--depth, --parts and --lines are numbers');
  try { const r = exports.readCode(src, o); process.stdout.write(r.text); for (const n of r.notes) console.error(n); } catch (e) { die(e.code === 'MODULE_NOT_FOUND' ? 'needs the "typescript" package. Set TYPESCRIPT to where it is' : e.message); }
}
