const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const compile=f=>ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const lib={exports:{}};new Function('exports','module',compile('lib/territorioComercial.ts'))(lib.exports,lib)
let user={id:'v1',empresa_id:'e1'},allow=true,own=false,large=false
const calls=[]
const q=(id,cliente_id,obra_id,cidade,status,created_at,criado_por_id='v1',empresa_id='e1')=>({id,cliente_id,obra_id,cidade,status,created_at,criado_por_id,empresa_id})
const v=(id,orcamento_id,cliente_id,obra_id,status,data_comercial,valor_venda=100,empresa_id='e1')=>({id,orcamento_id,cliente_id,obra_id,status,data_comercial,valor_venda,confirmado_em:data_comercial,excluida_em:status==='cancelada'?data_comercial:null,empresa_id})
const sales=[
v('s1','q1','c1','w1','ativa','2026-12-02',123.45),
v('s2','q2','c2','w2','cancelada','2026-12-01'),
v('s3','q3','c3','w3','ativa','2026-12-01',200),
v('s4','q4','c4',null,'ativa','2026-12-03',50),
v('s5','q5','c5','w5','ativa','2026-11-25',60),
v('s6','q6','c6','w6','ativa','2026-12-01',400),
v('s7','q7','c7','w7','ativa','2026-12-01',999,'e2'),
v('s8','q8','c8','w8','ativa','2026-12-01',10),
{...v('s9','q9','c9','w9','ativa','2026-12-01'),confirmado_em:null}
]
const fixtures={orcamentos:[
q('q1','c1','w1','José Bonifácio','vendido','2026-12-01T12:00:00-03:00'),
q('q2','c2','w2','Planalto','vendido','2026-12-01T12:00:00-03:00'),
q('q3','c3','w3','Lins','vendido','2026-11-10T12:00:00-03:00'),
q('q4','c4',null,'Adolfo','vendido','2026-11-12T12:00:00-03:00'),
q('q5','c5','w5','Nipoã','vendido','2026-12-01T12:00:00-03:00'),
q('q6','c6','w6','Lins','vendido','2026-11-02T12:00:00-03:00','v2'),
q('q7','c7','w7','Outro tenant','vendido','2026-12-01T12:00:00-03:00','v1','e2'),
q('q8','outro','w8','Não usar','vendido','2026-12-01T12:00:00-03:00'),
q('q9','c9','w9','Adolfo','vendido','2026-12-01T12:00:00-03:00')],
obras:[{id:'w1',cliente_id:'c1',cidade:'José Bonifácio',bairro:'Boa Vista',uf:'SP',empresa_id:'e1'},{id:'w2',cliente_id:'errado',cidade:'Bairro indevido',bairro:'Não usar',uf:'SP',empresa_id:'e1'},{id:'w3',cliente_id:'c3',cidade:'Lins',bairro:'Centro',uf:'SP',empresa_id:'e1'},{id:'w6',cliente_id:'c6',cidade:'Lins',bairro:'Centro',uf:'SP',empresa_id:'e1'}],vendas_obras:sales,vendas_obras_data_comercial:sales}
const db={from(table){const steps=[];calls.push({table,steps});const chain={};for(const m of ['select','eq','gte','lte','limit','is','not','neq','in'])chain[m]=(...args)=>{steps.push([m,...args]);return chain};chain.then=(resolve,reject)=>{let data=fixtures[table];for(const [m,k,a,b] of steps){if(m==='eq')data=data.filter(x=>x[k]===a);if(m==='in')data=data.filter(x=>a.includes(x[k]));if(m==='not'&&a==='is'&&b===null)data=data.filter(x=>x[k]!=null);if(m==='is')data=data.filter(x=>x[k]===a);if(m==='gte')data=data.filter(x=>x[k]>=a);if(m==='lte')data=data.filter(x=>x[k]<=a);if(m==='limit'&&large&&table==='orcamentos')data=Array.from({length:1000},(_,i)=>({...fixtures.orcamentos[0],id:String(i)}))}
return Promise.resolve({data,error:null}).then(resolve,reject)};return chain}}
const route={exports:{}},json=(body,opts={})=>({body,status:opts.status||200})
const deps={'next/server':{NextResponse:{json}},'@/lib/tenantServer':{autenticarTenant:async()=>user},'@/lib/relatoriosPermissoesServer':{autorizarRelatorio:async()=>allow?null:json({}, {status:403}),carregarPermissoesRelatorios:async()=>({comercial:{proprios:own}})},'@/lib/supabaseAdmin':{supabaseAdmin:db},'@/lib/territorioComercial':lib.exports}
new Function('require','exports','module',compile('app/api/relatorios/territorio/route.ts'))(n=>{assert.ok(deps[n],n);return deps[n]},route.exports,route)
const get=(q='inicio=2026-12-01&fim=2026-12-31')=>route.exports.GET({nextUrl:new URL('http://localhost/?'+q)})
const soma=(rows,k)=>rows.reduce((s,x)=>s+x[k],0)
async function main(){
 assert.equal(lib.exports.celulaCsvTerritorial('=1+1'),"'=1+1");assert.equal(lib.exports.celulaCsvTerritorial('  @x'),"'  @x");assert.equal(lib.exports.celulaCsvTerritorial(-42),-42);assert.equal(lib.exports.celulaCsvTerritorial('Boa Vista'),'Boa Vista')
 user=null;assert.equal((await get()).status,401);user={id:'v1',empresa_id:'e1'};allow=false;assert.equal((await get()).status,403);allow=true
 assert.equal((await get('inicio=2026-02-30&fim=2026-03-05')).status,400)
 const r=await get();assert.equal(r.status,200)
 assert.equal(soma(r.body.propostas,'total'),5);assert.equal(soma(r.body.propostas,'fechados'),2);assert.equal(soma(r.body.propostas,'outros'),3)
 assert.equal(soma(r.body.vendasPeriodo,'vendas'),5);assert.equal(Math.round(soma(r.body.vendasPeriodo,'valor')*100),78345)
 assert.equal(soma(r.body.vendasPeriodo,'semObra'),2)
 assert.ok(!JSON.stringify(r.body).includes('indevido'));assert.ok(!JSON.stringify(r.body).includes('Outro tenant'))
 assert.equal(r.body.vendasPeriodo.find(x=>x.cidade==='Lins').vendas,2)
 own=true;const mine=await get();assert.equal(soma(mine.body.vendasPeriodo,'vendas'),3);assert.equal(Math.round(soma(mine.body.vendasPeriodo,'valor')*100),37345)
 assert.ok(calls.every(c=>c.steps.some(s=>s[0]==='eq'&&s[1]==='empresa_id'&&s[2]==='e1')))
 assert.ok(calls.some(c=>c.table==='orcamentos'&&c.steps.some(s=>s[0]==='eq'&&s[1]==='criado_por_id'&&s[2]==='v1')))
 large=true;assert.equal((await get()).status,422)
 console.log('PASS: datas comerciais, venda de orçamento anterior, cancelamento, confirmação, divergências, carteira própria, tenant, período e limite.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
