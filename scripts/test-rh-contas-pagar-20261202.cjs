const assert=require('node:assert/strict')
const fs=require('node:fs'),ts=require('typescript')
const pessoa='11111111-1111-4111-a111-111111111111',categoria='22222222-2222-4222-a222-222222222222',empresa='empresa-teste'
const usuario={id:'usuario-teste',nome:'Teste',role:'master',empresa_id:empresa}
let permitido=true,ativo=true,duplicado=false,registros=[],consultas=[]
const db={from(tabela){
 const filtros=[],q={select(){return q},eq(...a){filtros.push(a);return q},in(...a){filtros.push(a);return q},neq(){return q},limit(){return q},order(){return q},
 maybeSingle(){consultas.push({tabela,filtros});return Promise.resolve({data:tabela==='financeiro_plano_contas'?{id:categoria}:ativo?{id:pessoa,nome:'Pessoa teste'}:null,error:null})},
 upsert(rows){if(tabela==='financeiro_contas_pagar')registros=rows;return q},
 then(ok){consultas.push({tabela,filtros});return Promise.resolve({data:tabela==='financeiro_contas_pagar'?(duplicado?[{id:'duplicado',vencimento:'2026-12-10'}]:registros.map(r=>({id:r.id}))):tabela==='rh_pessoas'?[{id:pessoa,nome:'Pessoa teste'}]:[],error:null}).then(ok)}
 };return q
}}
const source=fs.readFileSync('app/api/financeiro/lancamentos-manuais/route.ts','utf8')
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
const mod={exports:{}}
function req(name){if(name==='next/server')return {NextResponse:{json:(body,opts)=>({body,status:opts?.status||200})}};if(name.endsWith('comprasServer'))return {autenticarCompras:async()=>usuario};if(name.endsWith('supabaseAdmin'))return {supabaseAdmin:db};if(name.endsWith('acessoUsuarioServer'))return {usuarioPodeAcaoServer:async()=>permitido};if(name.endsWith('financeiroPlanoContas'))return {PLANO_CONTAS_PADRAO:[],TITULOS_GRUPOS:{}};return require(name)}
new Function('require','module','exports',js)(req,mod,mod.exports)
const base={tipo:'pagar',operacao:'titulo',tipoBeneficiario:'colaborador',identificador:pessoa,categoriaId:categoria,valorTotal:1500,quantidade:1,vencimentos:['2026-12-10'],dataEmissao:'2026-12-02',chaveLote:'33333333-3333-4333-a333-333333333333',descricao:'Salário',forma:'pix'}
const post=(over={})=>mod.exports.POST({json:async()=>({...base,...over})})
;(async()=>{
 delete process.env.VERCEL_ENV
 let r=await mod.exports.GET({});assert.equal(r.status,200);assert.deepEqual(r.body.colaboradores,[{id:pessoa,nome:'Pessoa teste'}])
 assert(consultas.some(c=>c.tabela==='rh_pessoas'&&c.filtros.some(f=>f[0]==='empresa_id'&&f[1]===empresa)))
 r=await post();assert.equal(r.status,200);assert.equal(registros[0].rh_pessoa_id,pessoa);assert.equal(registros[0].fornecedor_id,null);assert.equal(registros[0].fornecedor_nome,'Pessoa teste');assert.equal(registros[0].status,'aberto');assert.equal(registros[0].valor,1500)
 r=await post({tipoBeneficiario:'fornecedor'});assert.equal(r.status,200);assert.equal(registros[0].fornecedor_id,pessoa);assert(!('rh_pessoa_id' in registros[0]))
 r=await post({compraId:pessoa});assert.equal(r.status,400)
 r=await post({tipoBeneficiario:'invalido'});assert.equal(r.status,400)
 ativo=false;r=await post();assert.equal(r.status,404);ativo=true
 permitido=false;r=await post();assert.equal(r.status,403);permitido=true
 duplicado=true;r=await post({documento:'SAL-2026-12'});assert.equal(r.status,409);duplicado=false
 process.env.VERCEL_ENV='preview';r=await post();assert.equal(r.status,423)
 console.log('PASS: RH lookup, empresa, permissões, salário, vínculo sem fornecedor, fornecedor legado, compra proibida, inativo, duplicidade por documento e preview sem escrita (banco simulado).')
})().catch(e=>{console.error(e);process.exitCode=1})
