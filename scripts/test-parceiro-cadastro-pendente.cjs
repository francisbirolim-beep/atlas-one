// Parceiro digitado à mão: liga, cria e completa sem sobrescrever. Dados fictícios.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript')
const load=(f,deps={})=>{const m={exports:{}};vm.runInThisContext('(function(require,module,exports){'+ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:1,target:9}}).outputText+'\n})')(n=>{if(n in deps)return deps[n];if(n.startsWith('node:'))return require(n);throw Error('Import '+n)},m,m.exports);return m.exports}
let t=[]
const from=()=>{let up,ins;const w=[];const run=()=>{if(ins){t.push({telefone:null,pix_tipo:null,ativo:true,...ins});return[]}const l=t.filter(x=>w.every(f=>f(x)));if(up)l.forEach(x=>Object.assign(x,up));return l};const q={select:()=>q,order:()=>q,limit:()=>q,eq:(k,v)=>{w.push(x=>x[k]===v);return q},is:(k,v)=>{w.push(x=>(x[k]??null)===v);return q},in:(k,v)=>{w.push(x=>v.includes(x[k]));return q},insert:d=>{ins=d;return q},update:d=>{up=d;return q},maybeSingle:async()=>({data:run()[0]||null,error:null}),then:(a,b)=>Promise.resolve({data:run(),error:null}).then(a,b)};return q}
const M=load('lib/parceirosCadastroServer.ts',{'server-only':{},'@/lib/cadastroBeneficiarios':load('lib/cadastroBeneficiarios.ts'),'@/lib/comercialPixServer':{pixConfigurado:()=>true,cifrarPix:()=>'v1.cifrado'},'@/lib/supabaseAdmin':{supabaseAdmin:{from}}})
const u={id:'u',empresa_id:'e'},p=(id,nome,atividade='Arquiteto')=>({id,nome,atividade,beneficiarioId:null})
;(async()=>{
 t=[{id:'c1',empresa_id:'e',tipo:'parceiro',ativo:true,nome:'José Exemplo',categoria:'arquiteto',telefone:'17999990000',pix_tipo:null},{id:'x',empresa_id:'outra',tipo:'parceiro',ativo:true,nome:'Ana Nova',categoria:'arquiteto',telefone:null,pix_tipo:null}]
 let l=await M.ligarAoCadastro(u,[p('1','JOSE  EXEMPLO'),p('2','Ana Nova')])
 assert.equal(l[0].beneficiarioId,'c1','liga ao que já existe');assert.equal(t.length,3);assert.notEqual(l[1].beneficiarioId,'x','não usa cadastro de outra empresa');assert.equal(t[2].empresa_id,'e')
 await M.ligarAoCadastro(u,[p('3','ana nova')]);assert.equal(t.length,3,'não cria em dobro')
 assert.deepEqual((await M.situacaoDosParceiros('e',l))[l[1].beneficiarioId],{celular:false,pix:false})
 assert.deepEqual((await M.completarCadastro(u,'c1',{telefone:'17888880000',pixTipo:'cpf',pix:'12345678901'})).feito,['Pix']);assert.equal(t[0].telefone,'17999990000','não troca o celular que já existe')
 assert.deepEqual((await M.completarCadastro(u,'c1',{pixTipo:'email',pix:'a@b.co'})).feito,[]);assert.equal(t[0].pix_tipo,'cpf','não troca o Pix')
 await assert.rejects(M.completarCadastro(u,'x',{telefone:'17999990000'}));await assert.rejects(M.completarCadastro(u,'c1',{telefone:'123'}))
 t.push({...t[0],id:'c9'});l=await M.ligarAoCadastro(u,[p('4','José Exemplo')]);assert.equal(l[0].beneficiarioId,null,'nome repetido fica para a pessoa escolher')
 console.log('PASS: parceiro digitado à mão, pendências e isolamento')
})().catch(e=>{console.error(e);process.exitCode=1})
