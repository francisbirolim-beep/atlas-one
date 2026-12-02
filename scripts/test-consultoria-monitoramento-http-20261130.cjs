const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,f)
const {consultarFonteHttp,fontesOficiais}=require('../lib/contabilidade/monitoramento.ts')
;(async()=>{
let chamadas=[]
const r=await consultarFonteHttp('https://example.org/agenda',async(u,o)=>{chamadas.push(u);assert.equal(o.redirect,'manual');return chamadas.length===1?new Response(null,{status:302,headers:{location:'/agenda/mes'}}):new Response('ok',{status:200})})
assert.equal(r.status,200);assert.deepEqual(chamadas,['https://example.org/agenda','https://example.org/agenda/mes'])
for(const destino of ['http://example.org/','https://other.example/','https://user:pass@example.org/'])await assert.rejects(()=>consultarFonteHttp('https://example.org/',async()=>new Response(null,{status:302,headers:{location:destino}})),/fora da fonte/)
let total=0;await assert.rejects(()=>consultarFonteHttp('https://example.org/',async()=>{total++;return new Response(null,{status:302,headers:{location:'/'}})}),/Limite/);assert.equal(total,4)
assert.equal(new Set(fontesOficiais.map(f=>f.id)).size,fontesOficiais.length);assert.equal(fontesOficiais.length,11)
console.log('PASS: redirecionamento oficial HTTPS limitado, bloqueio de origem externa e 11 fontes.')
})().catch(e=>{console.error(e);process.exitCode=1})
