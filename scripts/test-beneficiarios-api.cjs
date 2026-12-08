const fs=require('node:fs'),assert=require('node:assert/strict'),ts=require('typescript'),{NextRequest}=require('next/server')
const load=(f,overrides={})=>{const m={exports:{}};new Function('require','exports','module',ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(x=>overrides[x]||require(x),m.exports,m);return m.exports}
const validation=load('lib/cadastroBeneficiarios.ts'),pix=load('lib/comercialPixServer.ts',{'server-only':{}})
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0')
const empresa=id(1),master=id(2),vendedor=id(3),rh=id(4),externa=id(5)
const tables={usuarios:[{id:vendedor,empresa_id:empresa,nome:'Usuário QA'},{id:id(6),empresa_id:externa,nome:'Externo QA'}],rh_pessoas:[{id:rh,empresa_id:empresa,nome:'RH QA',ativo:true,tipo:'funcionario'}],comercial_beneficiarios:[],comercial_regras_comissao:[]}
let u=null
const db={from(t){let cols='*';const filters=[];const rows=()=>tables[t].filter(r=>filters.every(([k,v])=>r[k]===v)).map(r=>cols==='*'?{...r}:Object.fromEntries(cols.split(',').map(k=>[k,r[k]])))
 const q={select(c){cols=c;return q},eq(k,v){filters.push([k,v]);return q},order(){return q},limit(){return q},maybeSingle:async()=>({data:rows()[0]||null,error:null}),then(resolve){return Promise.resolve({data:rows(),error:null}).then(resolve)},insert:async(d)=>{if(t==='comercial_beneficiarios'&&tables[t].some(r=>r.empresa_id===d.empresa_id&&(r.nome===d.nome||d.usuario_id&&r.usuario_id===d.usuario_id)))return {error:{code:'23505'}};tables[t].push({...d,ativo:true});return {error:null}}};return q}}
const route=load('app/api/comercial/beneficiarios/route.ts',{'@/lib/tenantServer':{autenticarTenant:async()=>u},'@/lib/supabaseAdmin':{supabaseAdmin:db},'@/lib/cadastroBeneficiarios':validation,'@/lib/comercialPixServer':pix})
const endpoint='http://localhost/api/comercial/beneficiarios'
const get=()=>route.GET(new NextRequest(endpoint))
const post=b=>route.POST(new NextRequest(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}))
async function main(){
 delete process.env.ATLAS_COMERCIAL_PIX_CHAVE
 delete process.env.VERCEL_ENV
 assert.equal((await get()).status,401)
 u={id:vendedor,role:'funcionario',empresa_id:empresa};assert.equal((await get()).status,403);assert.equal((await post({})).status,403)
 u={id:master,role:'master',empresa_id:empresa}
 const v={acao:'beneficiario',tipo:'vendedor',usuarioId:vendedor,rhId:rh,confere:true}
 assert.equal((await post({...v,usuarioId:id(6)})).status,422)
 assert.equal((await post({...v,confere:false})).status,422)
 assert.equal((await post(v)).status,200);assert.equal((await post(v)).status,409)
 const parceiro={acao:'beneficiario',tipo:'parceiro',nome:'Parceiro QA',categoria:'representante',pixTipo:'email',pix:'qa@example.invalid'}
 assert.equal((await post(parceiro)).status,503)
 process.env.ATLAS_COMERCIAL_PIX_CHAVE=Buffer.alloc(32,42).toString('base64')
 assert.equal((await post(parceiro)).status,200)
 const salvo=tables.comercial_beneficiarios[1];assert.ok(salvo.pix_cifrado.startsWith('v1.'));assert.equal(salvo.pix_chave,undefined);assert.equal(pix.decifrarPix(salvo.pix_cifrado,empresa,salvo.id),parceiro.pix)
 assert.throws(()=>pix.decifrarPix(salvo.pix_cifrado,externa,salvo.id))
 assert.throws(()=>pix.decifrarPix(salvo.pix_cifrado,empresa,id(9)))
 assert.notEqual(pix.cifrarPix(parceiro.pix,empresa,salvo.id),salvo.pix_cifrado)
 const result=await get(),body=await result.text();assert.equal(result.status,200);assert.match(result.headers.get('Cache-Control'),/no-store/);assert.ok(!body.includes(parceiro.pix)&&!body.includes('pix_cifrado'));assert.ok(JSON.parse(body).pixDisponivel)
 const regra={acao:'regra',beneficiarioId:salvo.id,inicio:'2027-01-01',bps:500,gatilho:'recebimento'}
 assert.equal((await post(regra)).status,200);assert.equal(tables.comercial_regras_comissao[0].estado,'rascunho')
 u={id:id(6),role:'master',empresa_id:externa};assert.equal((await post(regra)).status,422);assert.equal((await(await get()).json()).beneficiarios.length,0)
 u={id:master,role:'master',empresa_id:empresa};process.env.VERCEL_ENV='preview';assert.equal((await post({...parceiro,nome:'Outro QA'})).status,403)
 assert.equal(tables.comercial_beneficiarios.length,2)
 console.log('PASS: API Master, tenant, vínculo RH, duplicidade, Pix cifrado com contexto, sem chave falha fechada, listagem sem segredo, regra rascunho e preview sem escrita.')
}
main().catch(e=>{console.error(e);process.exitCode=1})
