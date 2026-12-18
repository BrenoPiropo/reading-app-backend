// Static verification: compare source transpilation with preserved compiled artifacts.
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.RECOVERY_TYPESCRIPT || 'typescript');
const root = __dirname;
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(x => x.isDirectory() ? walk(path.join(d, x.name)) : [path.join(d, x.name)]);
const config = ts.convertCompilerOptionsFromJson(JSON.parse(fs.readFileSync(path.join(root, 'tsconfig.json'), 'utf8')).compilerOptions, root).options;
const norm = s => s.replace(/^\uFEFF/, '').replace(/\/\/# sourceMappingURL=.*$/gm, '').replaceAll('\r\n', '\n').trim();
function tokens(s) {
  s = s.replace(/^var _[a-z]+(?:, _[a-z]+)*;\s*$/gm, '');
  const sf = ts.createSourceFile('entry.js', s, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS), spans = [];
  function visit(n) {
    if (ts.isCallExpression(n) && n.expression.getText(sf) === '__metadata') {
      let start = n.getStart(sf); while (start > 0 && /\s/.test(s[start - 1])) start--;
      if (s[start - 1] === ',') start--;
      spans.push([start, n.end]); return;
    }
    ts.forEachChild(n, visit);
  }
  visit(sf);
  for (const [a,b] of spans.sort((a,b)=>b[0]-a[0])) s=s.slice(0,a)+s.slice(b);
  const parsed=ts.createSourceFile('normalized.js',s,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS), out=[];
  function scan(n) {
    if(n.kind===ts.SyntaxKind.SemicolonToken || n.kind===ts.SyntaxKind.EndOfFileToken)return;
    const children=n.getChildren(parsed);
    if(children.length){children.forEach(scan);return;}
    if(n.kind===ts.SyntaxKind.SyntaxList)return;
    const value=ts.isStringLiteral(n)?JSON.stringify(n.text):n.getText(parsed);
    if(value)out.push(value);
  }
  scan(parsed);
  return out;
}
let result=[], problems=[];
for (const f of walk(path.join(root,'dist')).filter(f=>f.endsWith('.js'))) {
  const rel=path.relative(path.join(root,'dist'),f).replace(/\.js$/,'.ts'), source=path.join(root,'src',rel);
  const name=rel.replaceAll('\\','/');
  if(!fs.existsSync(source)){problems.push(`Missing source ${name}`);continue;}
  const compiled=ts.transpileModule(fs.readFileSync(source,'utf8'),{fileName:source,compilerOptions:{...config,sourceMap:false,inlineSourceMap:false,declaration:false,incremental:false},reportDiagnostics:true});
  if(compiled.diagnostics.some(d=>d.category===ts.DiagnosticCategory.Error))problems.push(`Syntax error: ${name}`);
  const expected=norm(fs.readFileSync(f,'utf8')), actual=norm(compiled.outputText), a=tokens(actual), b=tokens(expected);
  const status=actual===expected?'exact-js':a.join('\n')===b.join('\n')?'token-match':'difference';
  if(status==='difference') { const i=a.findIndex((v,i)=>v!==b[i]); problems.push(`${name}: generated ${a.slice(i,i+8).join(' ')} / baseline ${b.slice(i,i+8).join(' ')}`); }
  result.push({file:name,status});
}
for(const folder of ['src','test'])for(const f of walk(path.join(root,folder)).filter(f=>f.endsWith('.ts'))) {
  const sf=ts.createSourceFile(f,fs.readFileSync(f,'utf8'),ts.ScriptTarget.Latest,true);
  if(sf.parseDiagnostics.length)problems.push(`Parse error: ${path.relative(root,f)}`);
  for(const s of sf.statements.filter(ts.isImportDeclaration)) {
    const spec=s.moduleSpecifier.text;if(!spec.startsWith('.'))continue;
    const p=path.resolve(path.dirname(f),spec);
    if(![p+'.ts',path.join(p,'index.ts'),p].some(x=>fs.existsSync(x)))problems.push(`Missing local import: ${path.relative(root,f)} -> ${spec}`);
  }
}
console.log(JSON.stringify({total:result.length,exact:result.filter(r=>r.status==='exact-js').length,tokenMatch:result.filter(r=>r.status==='token-match').length,differences:result.filter(r=>r.status==='difference').length,problems},null,2));
if(problems.length)process.exitCode=1;
