// Edição rápida do endereço do cliente e da obra no card. Dados fictícios.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const js=f=>ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText
const load=(f,deps={})=>{const m={exports:{}};vm.runInThisContext('(function(require,module,exports){'+js(f)+'\n})')(n=>{if(n in deps)return deps[n];throw Error('Import '+n)},m,m.exports);return m.exports}
const E=load('lib/enderecoObra.ts'),R=load('lib/cadastroCliente360Regras.ts')
const id=n=>`0000000${n}-0000-4000-8000-000000000000`,C=id(1),O=id(2),v='2026-12-29T10:00:00+00:00'
let tab,edita=true,filtros
function from(t){let up=null;const w={};const q={select:()=>q,eq:(k,x)=>{w[k]=x;return q},is:(k,x)=>{w[k]=x;return q},update:d=>{up=d;return q},maybeSingle:async()=>{const l=tab[t];if(!l||Object.entries(w).some(([k,x])=>l[k]!==x))return{data:null,error:null};if(up){filtros=w;Object.assign(l,up)}return{data:{...l},error:null}}};return q}
const NextResponse={json:(b,o={})=>({status:o.status||200,b})}
const rota=load('app/api/clientes/[id]/enderecos/route.ts',{'next/server':{NextResponse},'@/lib/cliente360AcessoServer':{contextoCliente360Server:async()=>({})},'@/lib/cliente360Permissoes':{podeCliente360:(c,r,e)=>!e||edita},'@/lib/cadastroCliente360Regras':R,'@/lib/enderecoObra':E,'@/lib/supabaseAdmin':{supabaseAdmin:{from}},'@/lib/tenantServer':{autenticarTenant:async()=>({id:'u',empresa_id:'e'})}})
const post=b=>rota.POST({json:async()=>b},{params:{id:C}})
;(async()=>{
 tab={clientes:{id:C,empresa_id:'e',endereco:'Rua Exemplo, 10',bairro:null,cidade:'Cidade',cep:null,updated_at:v},obras:{id:O,empresa_id:'e',cliente_id:C,nome:'CASA',endereco:'Rua Exemplo - CEP 15200-000',numero_endereco:null,bairro:null,cidade:'Cidade',uf:null,cep:null,observacoes:'Portão azul\nLocalização: -21.000000,-49.000000\nLocalização conferida: Sim',updated_at:v}}
 const g=await rota.GET({nextUrl:new URL('https://x/?obra='+O)},{params:{id:C}})
 assert.deepEqual([g.b.cliente.rua,g.b.cliente.numero,g.b.obra.rua,g.b.obra.cep,g.b.obra.numero],['Rua Exemplo','10','Rua Exemplo','15200-000',''])
 const novo={tipo:'obra',obraId:O,rua:'Rua Exemplo',numero:'1375',cep:'15200-000',bairro:'Centro',cidade:'Cidade',uf:'sp',versao:v}
 edita=false;assert.equal((await post(novo)).status,403);edita=true
 assert.equal((await post({...novo,versao:'antiga'})).status,409,'não passa por cima de outra pessoa')
 assert.equal((await post({...novo,rua:''})).status,400);assert.equal((await post({...novo,cep:'123'})).status,400)
 let r=await post(novo);assert.equal(r.status,200);assert.equal(filtros.empresa_id,'e');assert.equal(tab.obras.numero_endereco,'1375');assert.equal(tab.obras.uf,'SP');assert(tab.obras.observacoes.includes('Localização: -21'),'GPS fica se não pedir troca')
 r=await post({...novo,versao:tab.obras.updated_at,trocarGps:true});assert.equal(r.b.obra.gps,null);assert(tab.obras.observacoes.includes('Portão azul'),'observação preservada')
 assert.match(decodeURIComponent(E.linkRotaObra({endereco:E.enderecoCompletoObra(tab.obras)})),/Rua Exemplo, 1375, Centro/,'mapa pelo endereço, sem GPS')
 r=await post({...novo,tipo:'cliente',versao:v});assert.equal(tab.clientes.endereco,'Rua Exemplo, 1375')
 console.log('PASS: endereço do cliente e da obra pelo card')
})().catch(e=>{console.error(e);process.exitCode=1})
