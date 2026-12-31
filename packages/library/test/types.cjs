// Checks the types against a sample of use, and against what the built files really export.
const path = require('path'), ts = require(process.env.TYPESCRIPT || 'typescript');
const ok = (c, s, x) => { if (!c) { console.log('FAIL', s, x === undefined ? '' : x); process.exit(1); } console.log('ok', s); };
const at = f => path.join(__dirname, '..', f);
const program = ts.createProgram([at('test/types.ts'), at('types/global.d.ts')], { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], types: [] });
const said = ts.getPreEmitDiagnostics(program).map(d => `${d.file ? path.basename(d.file.fileName) + ':' + (d.file.getLineAndCharacterOfPosition(d.start).line + 1) + ' ' : ''}${ts.flattenDiagnosticMessageText(d.messageText, '\n')}`);
ok(!said.length, 'the sample is well typed, and its two mistakes are caught', said.join('\n'));
const ck = program.getTypeChecker();
for (const [types, file] of [['types/index.d.ts', 'dist/system-models.js'], ['types/parse.d.ts', 'dist/parse.js']]) {
  const typed = ck.getExportsOfModule(ck.getSymbolAtLocation(program.getSourceFile(at(types)))).filter(s => { const t = s.flags & ts.SymbolFlags.Alias ? ck.getAliasedSymbol(s) : s; return t.flags & ts.SymbolFlags.Value; }).map(s => s.name).sort().join();
  ok(typed === Object.keys(require(at(file))).sort().join(), `${types} names what ${file} exports`, typed);
}
console.log('all good');
