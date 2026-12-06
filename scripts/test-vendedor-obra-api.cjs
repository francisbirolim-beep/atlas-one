const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript')
const {NextRequest}=require('next/server')
const ids={empresa:'00000000-0000-0000-0000-000000000001',cliente:'00000000-0000-0000-0000-000000000002',obra:'00000000-0000-0000-0000-000000000003',vendedor:'00000000-0000-0000-0000-000000000004',master:'00000000-0000-0000-0000-000000000005',outro:'00000000-0000-0000-0000-000000000006'}
let usuario=null,vinculo=null
const tabelas={obras:[{id:ids.obra,cliente_id:ids.cliente,empresa_id:ids.empresa}],usuarios:[{id:ids.vendedor,nome:'Vendedor QA',empresa_id:ids.empresa}]}
const db={from(t){
 const filtros=[]
 const rows=()=> (t==='obra_responsavel_comercial'?(vinculo?[vinculo]:[]):tabelas[t]||[]).filter(x=>filtros.every(([k,v])=>x[k]===v))
 const q={select(){return q},eq(k,v){filtros.push([k,v]);return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:rows()[0]||null,error:null}),then(resolve){return Promise.resolve({data:rows(),error:null}).then(resolve)},insert:async(d)=>{if(vinculo)return {error:{code:'23505'}};vinculo=d;return {error:null}}}
 return q
}}
const mod={exports:{}}
const js=ts.transpileModule(fs.readFileSync('app/api/comercial/vendedor-obra/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
new Function('require','exports','module',js)(x=>x==='@/lib/tenantServer'?{autenticarTenant:async()=>usuario}:x==='@/lib/supabaseAdmin'?{supabaseAdmin:db}:require(x),mod.exports,mod)
const endpoint='http://localhost/api/comercial/vendedor-obra'
const get=(clienteId=ids.cliente)=>mod.exports.GET(new NextRequest(endpoint+'?'+new URLSearchParams({obraId:ids.obra,clienteId})))
const post=(vendedorId=ids.vendedor,clienteId=ids.cliente)=>mod.exports.POST(new NextRequest(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({obraId:ids.obra,clienteId,vendedorId,registrado_em:'2000-01-01'})}))
async function main(){
 assert.equal((await get()).status,401)
 usuario={id:ids.vendedor,role:'funcionario',empresa_id:ids.empresa}
 assert.equal((await post()).status,403);assert.equal(vinculo,null)
 usuario={id:ids.master,role:'master',empresa_id:ids.outro}
 assert.equal((await get()).status,404);assert.equal((await post()).status,404)
 usuario={id:ids.master,role:'master',empresa_id:ids.empresa}
 assert.equal((await get(ids.outro)).status,404)
 assert.equal((await post(ids.outro)).status,400)
 assert.equal((await post(ids.vendedor,ids.outro)).status,404)
 const antes=await (await get()).json()
 assert.equal(antes.vinculo,null);assert.equal(antes.usuarios.length,1)
 assert.equal((await post()).status,200)
 assert.equal(vinculo.vendedor_id,ids.vendedor);assert.equal(vinculo.registrado_por,ids.master)
 assert.equal(vinculo.registrado_em,undefined)
 assert.equal((await post()).status,409)
 const depois=await (await get()).json();assert.equal(depois.vinculo.vendedor_nome,'Vendedor QA');assert.equal(depois.usuarios.length,0)
 console.log('PASS: API rejeita sessão ausente, usuário comum, empresa/cliente/vendedor divergente, sobrescrita e data arbitrária; Master confirma vínculo inicial.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
