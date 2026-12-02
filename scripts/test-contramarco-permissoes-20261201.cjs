const assert = require('node:assert/strict')
const fs = require('node:fs'), ts = require('typescript'), vm = require('node:vm')
const file = 'app/api/medicao-final/[id]/conferencia/route.ts'
const transpile = file => ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const regras={exports:{}}
vm.runInNewContext(transpile('lib/contramarcoRegrasCorte.ts'),regras)
async function executar({token='qa',permitido=true,status='concluida',medido=true,operacional='em_medicao',empresa='e1',codigo='CM 200',produtoId='',foto=null}={}) {
 const item={id:'i1',medicao_id:'m1',empresa_id:'e1',medido,status_medicao:status,campos_extras:{preservar:42},producao_largura_mm:1129,producao_altura_mm:2637}
 const tabelas={usuarios:[{id:'u1',empresa_id:'e1',role:'master'}],medicoes_finais:[{id:'m1',empresa_id:empresa,tipo_medicao:'contramarco',status_operacional:operacional}],medicao_itens:[item],produtos:[{id:produtoId,empresa_id:'e1',codigo:'CM201',foto_url:foto,categoria:'perfil',ativo:true}]}
 let gravacoes=0
 const supabaseAdmin={auth:{getUser:async t=>({data:{user:t==='qa'?{id:'u1'}:null}})},from(tabela){
   let rows=tabelas[tabela]||[], update
   const q={select(){return q},eq(k,v){rows=rows.filter(r=>r[k]===v);return q},update(v){update=v;return q},async maybeSingle(){if(update&&rows.length){Object.assign(rows[0],update);gravacoes++}return {data:rows[0]||null,error:null}}}
   return q
 }}
 const ctx={exports:{},console,require:n=>n==='next/server'?{NextResponse:{json:(body,init)=>({status:init?.status||200,body})}}:n.endsWith('supabaseAdmin')?{supabaseAdmin}:n.endsWith('acessoUsuarioServer')?{usuarioPodeAcaoServer:async()=>permitido}:n.endsWith('contramarcoRegrasCorte')?regras.exports:{}}
 vm.runInNewContext(transpile(file),ctx)
 const resposta=await ctx.exports.POST({headers:{get:()=>token?'Bearer '+token:''},json:async()=>({action:'definir_perfil',itemId:'i1',perfilCodigo:codigo,perfilProdutoId:produtoId})},{params:Promise.resolve({id:'m1'})})
 return {resposta,item,gravacoes}
}
;(async()=>{
 for(const [args,status] of [[{token:''},401],[{token:'invalido'},401],[{permitido:false},403],[{empresa:'e2'},404],[{medido:false},409],[{status:'aprovada'},409],[{operacional:'contramarco_aprovado'},409],[{codigo:'CM201'},409],[{codigo:'CM201',produtoId:'11111111-1111-4111-8111-111111111111'},409]]){
   const r=await executar(args);assert.equal(r.resposta.status,status);assert.equal(r.gravacoes,0)
 }
 for(const args of [{},{status:'aguardando_conferencia'},{codigo:'CM201',produtoId:'11111111-1111-4111-8111-111111111111',foto:'https://example.test/perfil.png'}]){
   const r=await executar(args);assert.equal(r.resposta.status,200);assert.equal(r.gravacoes,1);assert.equal(r.item.campos_extras.preservar,42);assert.equal(r.item.producao_largura_mm,1129);assert.equal(r.item.producao_altura_mm,2637)
 }
 console.log('PASS: 12 cenários da rota real com autenticação e banco simulados; permissões, isolamento, imagem e preservação das medidas.')
})().catch(e=>{console.error(e);process.exitCode=1})
