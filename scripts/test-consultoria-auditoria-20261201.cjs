const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript')
const root=path.resolve(__dirname,'..'),original=Module._load
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file)
const profiles={a:{id:'a',nome:'Master A',role:'master',empresa_id:'empresa-a'},b:{id:'b',nome:'Master B',role:'master',empresa_id:'empresa-b'},f:{id:'f',nome:'Funcionario',role:'funcionario',empresa_id:'empresa-a'}}
const files=new Map(),queries=[];let publicBucket=false
const nota=(id,data,valor=125,empresa_id='empresa-a',status='confirmada')=>({id,empresa_id,numero:id,valor_total:valor,status,data_emissao:data,data_entrada:data})
const fixtures={compras_nfs:[nota('1','2026-11-01T03:00:00Z'),nota('2','2026-11-10T12:00:00Z',900,'empresa-b'),nota('outubro','2026-11-01T02:59:59Z',500),nota('dezembro','2026-12-01T03:00:00Z',600),nota('sem-data',null,700)],rh_holerites:[{empresa_id:'empresa-a',total_proventos:300,total_descontos:50,valor_liquido:250,competencia:'2026-11',situacao:'emitido'}]}
const storage={list:async(p,opts={})=>{let names=[...new Set([...files.keys()].filter(k=>k.startsWith(p+'/')).map(k=>k.slice(p.length+1).split('/')[0]))].sort();if(opts.sortBy?.order==='desc')names.reverse();return {data:names.slice(opts.offset||0,(opts.offset||0)+(opts.limit||100)).map(name=>({name})),error:null}},download:async(k)=>files.has(k)?{data:new Blob([files.get(k)]),error:null}:{error:true},upload:async(k,v,o)=>{assert.equal(o.upsert,false);assert(!files.has(k));files.set(k,v);return {error:null}}}
const erros=new Set()
const admin={auth:{getUser:async(t)=>profiles[t]?{data:{user:{id:t}}}:{error:true}},storage:{getBucket:async()=>({data:{public:publicBucket}}),from:()=>storage},from(table){
 let filters={},comparacoes=[],ordenacoes=[],nulos=[],inicio=0,fim=Infinity,head=false
 const q={select(_campos,opts){head=!!opts?.head;return q},eq(k,v){filters[k]=v;return q},
 gte(k,v){comparacoes.push([k,v,'gte']);return q},lte(k,v){comparacoes.push([k,v,'lte']);return q},
 order(k,opts){ordenacoes.push([k,opts?.ascending!==false]);return q},range(a,b){inicio=a;fim=b+1;return q},limit(n){fim=inicio+n;return q},is(k){nulos.push(k);return q},
 maybeSingle:async()=>table==='usuarios'?{data:profiles[filters.id]}:{data:null},
 then(resolve,reject){queries.push({table,filters:{...filters}});if(erros.has(table))return Promise.resolve({data:null,count:null,error:{message:'Falha simulada'}}).then(resolve,reject)
 let rows=(fixtures[table]||[]).filter(x=>Object.entries(filters).every(([k,v])=>x[k]===v)&&nulos.every(k=>x[k]==null)&&comparacoes.every(([k,v,op])=>x[k]!=null&&(op==='gte'?Date.parse(x[k])>=Date.parse(v):Date.parse(x[k])<=Date.parse(v))))
 const count=rows.length
 rows.sort((a,b)=>{for(const [k,asc] of ordenacoes){const d=String(a[k]).localeCompare(String(b[k]));if(d)return asc?d:-d}return 0})
 return Promise.resolve({data:head?null:rows.slice(inicio,fim),count,error:null}).then(resolve,reject)
 }};return q}}
Module._load=function(request,parent,isMain){if(request==='@/lib/supabaseAdmin')return {supabaseAdmin:admin};if(request==='@/lib/acessoUsuarioServer')return {nivelAcaoUsuarioServer:async({role})=>role==='master'?'edicao':'oculto'};if(request.startsWith('@/'))request=path.join(root,request.slice(2));return original.call(this,request,parent,isMain)}
const {NextRequest}=require('next/server')
const routes=Object.fromEntries(['central','competencia','documentos','validacao','prazos','monitoramento'].map(n=>[n,require('../app/api/consultoria/'+n+'/route.ts')]))
function req(n,token,query='',body){return new NextRequest('http://localhost/api/consultoria/'+n+query,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})})}
async function run(n,token,query='',body,status=200){const r=await routes[n][body===undefined?'GET':'POST'](req(n,token,query,body));assert.equal(r.status,status,n+' '+token);assert.match(r.headers.get('cache-control'),/no-store/);return r.json()}
;(async()=>{
delete process.env.VERCEL_ENV;delete process.env.ATLAS_CONSULTORIA_MONITOR_ENABLED
for(const n of Object.keys(routes)){await run(n,null,'',undefined,401);await run(n,'f','',undefined,403)}
const comp=await run('competencia','a','?mes=2026-11')
assert.equal(comp.automaticos.notas.valor,125);assert.equal(comp.automaticos.folha.liquido,250)
comp.registro.receitaComparavel='1000';await run('competencia','a','',comp.registro,201)
assert.equal((await run('competencia','a','?mes=2026-11')).registro.receitaComparavel,'1000')
assert.equal((await run('competencia','b','?mes=2026-11')).registro.receitaComparavel,'')
const docs=await run('documentos','a','?inicio=2026-11-01&fim=2026-11-30')
assert.equal(docs.notas.length,1);assert.equal(docs.notas[0].id,'1')
assert.equal(docs.semData,1);assert.equal(docs.total,1)
assert.equal((await run('competencia','a','?mes=2026-10')).automaticos.notas.valor,500)
assert.equal((await run('competencia','a','?mes=2026-12')).automaticos.notas.valor,600)
assert.equal((await run('competencia','b','?mes=2026-11')).automaticos.notas.valor,900)
fixtures.compras_nfs.push(nota('fim','2026-12-01T02:59:59Z',50),nota('rascunho','2026-11-15T12:00:00Z',800,'empresa-a','rascunho'))
assert.equal((await run('competencia','a','?mes=2026-11')).automaticos.notas.valor,175)
const n=fixtures.compras_nfs.length
for(let i=0;i<1001;i++)fixtures.compras_nfs.push(nota('lote-'+i,'2026-11-20T12:00:00Z',1))
assert.equal((await run('competencia','a','?mes=2026-11')).automaticos.notas,null)
const pag=await run('documentos','a','?inicio=2026-11-01&fim=2026-11-30&pagina=0')
const pag2=await run('documentos','a','?inicio=2026-11-01&fim=2026-11-30&pagina=1')
assert.equal(pag.notas.length,50);assert.equal(pag2.notas.length,50);assert.equal(pag.total,1004)
assert.equal(new Set([...pag.notas,...pag2.notas].map(x=>x.id)).size,100)
fixtures.compras_nfs.splice(n)
fixtures.compras_nfs.push(nota('valor-ausente','2026-11-10T12:00:00Z',null))
assert.equal((await run('competencia','a','?mes=2026-11')).automaticos.notas.valor,null)
fixtures.compras_nfs.pop()
erros.add('compras_nfs');assert.equal((await run('competencia','a','?mes=2026-11')).automaticos.notas,null)
await run('documentos','a','?inicio=2026-11-01&fim=2026-11-30',undefined,503);erros.delete('compras_nfs')
erros.add('rh_holerites');assert.equal((await run('competencia','a','?mes=2026-11')).automaticos.folha,null);erros.delete('rh_holerites')
console.log('PASS: limites de mês Brasília, notas sem data, status, isolamento, paginação sem duplicidade, corte de 1000 registros, valor ausente e falhas de fonte.')

assert.equal((await run('documentos','a','?inicio=2026-11-01&fim=2026-11-30&direcao=saida')).total,null)
await run('documentos','a','?inicio=2026-02-30&fim=2026-11-30',undefined,400)
const fiscal={campo:'cnpj',valor:'Ficticio',evidencia:'Documento teste',situacao:'Validado'}
await run('validacao','a','',fiscal,400);await run('validacao','a','',{...fiscal,confirmacao:true},201)
assert.equal((await run('validacao','a')).registros.length,1);assert.equal((await run('validacao','b')).registros.length,0)
const prazo={obrigacao:'Teste',area:'Tributária',vencimento:'2026-12-10',ato:'Teste',url:'https://example.org',responsavel:'Teste',situacao:'Aplicável',confirmacao:true}
const p=await run('prazos','a','',prazo,201);await run('prazos','b','',{...prazo,id:p.registro.id},404)
assert.equal((await run('prazos','a')).registros.length,1);assert.equal((await run('prazos','b')).registros.length,0)
await run('central','a','',{data:'2026-11-30',competencia:'2026-11',area:'Tributária',situacao:'Pendente',assunto:'Teste',informacao:'Teste',fonte:'Teste'},201)
assert.equal((await run('central','a')).registros.length,1);assert.equal((await run('central','b')).registros.length,0)
assert.equal((await run('monitoramento','a')).ativado,false)
assert(queries.every(q=>q.filters.empresa_id==='empresa-a'||q.filters.empresa_id==='empresa-b'))
publicBucket=true;await run('competencia','a','?mes=2026-11',undefined,503);publicBucket=false
process.env.VERCEL_ENV='preview';delete process.env.ATLAS_CONSULTORIA_PREVIEW_WRITE
const before=files.size;for(const n of ['central','competencia','validacao','prazos'])await run(n,'a','',{},423);assert.equal(files.size,before)
console.log('PASS: seis rotas reais em ambiente simulado; autenticação, acesso Master, isolamento de empresas, revisões, notas, folha, bloqueio de gravação e armazenamento privado.')
})().catch(e=>{console.error(e);process.exitCode=1})
