const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript')
const root=path.resolve(__dirname,'..'),original=Module._load
require.extensions['.ts']=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,file)
const profiles={a:{id:'a',nome:'Master A',role:'master',empresa_id:'empresa-a'},b:{id:'b',nome:'Master B',role:'master',empresa_id:'empresa-b'},f:{id:'f',nome:'Funcionario',role:'funcionario',empresa_id:'empresa-a'}}
const files=new Map(),queries=[];let publicBucket=false
const fixtures={compras_nfs:[{id:'1',empresa_id:'empresa-a',numero:'1',valor_total:125,status:'confirmada'},{id:'2',empresa_id:'empresa-b',numero:'2',valor_total:900,status:'confirmada'}],rh_holerites:[{empresa_id:'empresa-a',total_proventos:300,total_descontos:50,valor_liquido:250,competencia:'2026-11',situacao:'emitido'}]}
const storage={list:async(p,opts={})=>{let names=[...new Set([...files.keys()].filter(k=>k.startsWith(p+'/')).map(k=>k.slice(p.length+1).split('/')[0]))].sort();if(opts.sortBy?.order==='desc')names.reverse();return {data:names.slice(opts.offset||0,(opts.offset||0)+(opts.limit||100)).map(name=>({name})),error:null}},download:async(k)=>files.has(k)?{data:new Blob([files.get(k)]),error:null}:{error:true},upload:async(k,v,o)=>{assert.equal(o.upsert,false);assert(!files.has(k));files.set(k,v);return {error:null}}}
const admin={auth:{getUser:async(t)=>profiles[t]?{data:{user:{id:t}}}:{error:true}},storage:{getBucket:async()=>({data:{public:publicBucket}}),from:()=>storage},from(table){let filters={},isNull=false;const q={select(){return q},eq(k,v){filters[k]=v;return q},gte(){return q},lte(){return q},order(){return q},range(){return q},limit(){return q},is(){isNull=true;return q},maybeSingle:async()=>table==='usuarios'?{data:profiles[filters.id]}:{data:null},then(resolve,reject){queries.push({table,filters:{...filters}});let rows=(fixtures[table]||[]).filter(x=>Object.entries(filters).every(([k,v])=>x[k]===v));if(isNull)rows=[];return Promise.resolve({data:rows,count:rows.length,error:null}).then(resolve,reject)}};return q}}
Module._load=function(request,parent,isMain){if(request==='@/lib/supabaseAdmin')return {supabaseAdmin:admin,usuarioDoTokenPara:t=>admin.auth.getUser(t)};if(request==='@/lib/acessoUsuarioServer')return {nivelAcaoUsuarioServer:async({role})=>role==='master'?'edicao':'oculto'};if(request.startsWith('@/'))request=path.join(root,request.slice(2));return original.call(this,request,parent,isMain)}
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
