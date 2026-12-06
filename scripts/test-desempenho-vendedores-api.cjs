const fs=require('node:fs'),ts=require('typescript'),assert=require('node:assert/strict')
const compile=f=>ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const lib={exports:{}};new Function('exports','module',compile('lib/desempenhoVendedores.ts'))(lib.exports,lib)
let u={id:'master',role:'master',empresa_id:'a'},large=false
const calls=[]
const proposta=(id,obra_id,created_at,empresa_id='a')=>({id,obra_id,cliente_id:'c',created_at,empresa_id,eh_assistencia:false,modo_entrada:'normal'})
const venda=(id,obra_id,data_comercial,confirmado_em,valor_venda,extra={})=>({id,numero:id,obra_id,cliente_id:'c',orcamento_id:'q1',empresa_id:'a',status:'ativa',excluida_em:null,data_comercial,confirmado_em,valor_venda,...extra})
const sales=[venda('s1','w1','2026-12-01','2026-12-02T10:00:00Z',123.45),venda('s2','w1','2026-12-02','2026-11-15T10:00:00Z',200),venda('s3','w2','2026-12-03','2026-12-03T10:00:00Z',300),venda('s4',null,'2026-12-03','2026-12-03T10:00:00Z',50),venda('s5','w1','2026-12-01','2026-12-02T10:00:00Z',999,{status:'cancelada'}),venda('s6','w1','2026-12-01',null,999),venda('s7','w1','2026-12-01','2026-12-02T10:00:00Z',999,{excluida_em:'2026-12-04'}),venda('s8','w1','2026-12-01','2026-12-02T10:00:00Z',999,{empresa_id:'b'}),venda('s9','w3','2026-12-01','2026-12-02T10:00:00Z',10)]
const fixtures={prospeccoes:[{id:'p',responsavel_id:'v1',responsavel_nome:'Vendedor 1',empresa_id:'a',created_at:'2026-12-01T10:00:00-03:00'}],orcamentos:[proposta('q1','w1','2026-12-02T10:00:00-03:00'),proposta('q2','w1','2026-11-02T10:00:00-03:00'),proposta('q3','w2','2026-12-02T10:00:00-03:00')],vendas_obras:sales,vendas_obras_data_comercial:sales,obras:[{id:'w1',cliente_id:'c',empresa_id:'a'},{id:'w2',cliente_id:'c',empresa_id:'a'},{id:'w3',cliente_id:'outro',empresa_id:'a'}],obra_responsavel_comercial:[{obra_id:'w1',vendedor_id:'v1',vendedor_nome:'Vendedor 1',registrado_em:'2026-12-01T00:00:00Z',empresa_id:'a'},{obra_id:'w2',vendedor_id:'v2',vendedor_nome:'Vendedor 2',registrado_em:'2026-11-01T00:00:00Z',empresa_id:'a'},{obra_id:'w3',vendedor_id:'v2',vendedor_nome:'Vendedor 2',registrado_em:'2026-11-01T00:00:00Z',empresa_id:'a'}]}
const db={from(table){const steps=[];calls.push({table,steps});const chain={};for(const m of ['select','eq','gte','lte','limit','is','not','in','or'])chain[m]=(...a)=>{steps.push([m,...a]);return chain};chain.then=(resolve,reject)=>{let data=fixtures[table];for(const [m,k,a,b] of steps){if(m==='eq')data=data.filter(x=>x[k]===a);if(m==='in')data=data.filter(x=>a.includes(x[k]));if(m==='is')data=data.filter(x=>x[k]===a);if(m==='not'&&a==='is'&&b===null)data=data.filter(x=>x[k]!=null);if(m==='gte')data=data.filter(x=>x[k]>=a);if(m==='lte')data=data.filter(x=>x[k]<=a);if(m==='limit'&&large&&table==='orcamentos')data=Array.from({length:1000},(_,i)=>({...fixtures.orcamentos[0],id:String(i)}))}
return Promise.resolve({data,error:null}).then(resolve,reject)};return chain}}
const route={exports:{}},json=(body,opts={})=>({body,status:opts.status||200})
const deps={'next/server':{NextResponse:{json}},'@/lib/tenantServer':{autenticarTenant:async()=>u},'@/lib/supabaseAdmin':{supabaseAdmin:db},'@/lib/desempenhoVendedores':lib.exports}
new Function('require','exports','module',compile('app/api/relatorios/desempenho-vendedores/route.ts'))(n=>{assert.ok(deps[n],n);return deps[n]},route.exports,route)
const get=(q='inicio=2026-12-01&fim=2026-12-31')=>route.exports.GET({nextUrl:new URL('http://localhost/?'+q)})
async function main(){
 u=null;assert.equal((await get()).status,401)
 u={id:'v1',role:'funcionario',empresa_id:'a'};assert.equal((await get()).status,403)
 u={id:'master',role:'master',empresa_id:'a'};assert.equal((await get('inicio=2026-02-30&fim=2026-03-01')).status,400)
 const r=await get();assert.equal(r.status,200)
 assert.equal(r.body.fila.length,5)
 assert.equal(Math.round(r.body.linhas.reduce((a,l)=>a+l.valorVendas,0)*100),68345)
 assert.equal(r.body.linhas.find(x=>x.id==='v1').vendas,1)
 assert.equal(r.body.linhas.find(x=>x.id==='v2').vendas,1)
 assert.equal(r.body.linhas.find(x=>x.id===null).vendas,3)
 assert.equal(r.body.fila.find(x=>x.id==='s2').vendedorId,null)
 assert.equal(r.body.fila.find(x=>x.id==='s2').dataComercial,'2026-12-02')
 assert.equal(r.body.fila.find(x=>x.id==='s9').obraId,null)
 assert.ok(calls.every(c=>c.steps.some(s=>s[0]==='eq'&&s[1]==='empresa_id'&&s[2]==='a')))
 large=true;assert.equal((await get()).status,422)
 console.log('PASS: API desempenho Master, competência comercial, vínculo anterior ao evento, cancelamento, empresa, cliente divergente, pendências e limite.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
