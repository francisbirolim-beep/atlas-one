const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
const m={exports:{}};new Function('exports','module',ts.transpileModule(fs.readFileSync('lib/cadastroBeneficiarios.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m.exports,m)
const {validarBeneficiario:v,validarRegra:r}=m.exports
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0')
const pessoa={tipo:'vendedor',categoria:'funcionario'}
const regra={beneficiarioId:id(1),inicio:'2027-01-01',bps:50,gatilho:'recebimento',diaReferencia:13,metaCentavos:5000000,premioCentavos:20000}
assert.equal(v({tipo:'vendedor',usuarioId:id(2),rhId:id(3),confere:true}).rh_pessoa_id,id(3))
assert.throws(()=>v({tipo:'vendedor',usuarioId:id(2),rhId:id(3)}),/Confirme/)
assert.throws(()=>v({tipo:'vendedor',usuarioId:id(2),rhId:'invalido',confere:true}))
assert.equal(v({tipo:'parceiro',nome:'  Parceiro   QA ',categoria:'arquiteto'}).nome,'Parceiro QA')
assert.throws(()=>v({tipo:'parceiro',nome:'',categoria:'outro'}))
assert.throws(()=>v({tipo:'parceiro',nome:'QA',categoria:'funcionario'}))
assert.deepEqual(r(regra,pessoa),{beneficiario_id:id(1),inicio:'2027-01-01',percentual_bps:50,gatilho:'recebimento',dia_referencia:13,meta_economica_centavos:5000000,premio_centavos:20000,estado:'rascunho'})
for(const x of [{bps:10001},{bps:0.5},{inicio:'2026-12-31'},{inicio:'2027-02-30'},{diaReferencia:29},{metaCentavos:0},{premioCentavos:-1},{gatilho:'outro'}])assert.throws(()=>r({...regra,...x},pessoa))
const p={...regra,bps:500,diaReferencia:null,metaCentavos:null,premioCentavos:null}
assert.equal(r(p,{tipo:'parceiro',categoria:'representante'}).estado,'rascunho')
assert.equal(r(p,{tipo:'parceiro',categoria:'arquiteto'}).percentual_bps,p.bps)
assert.equal(r({...p,bps:0},{tipo:'parceiro',categoria:'arquiteto'}).percentual_bps,0)
assert.throws(()=>r(regra,{tipo:'parceiro',categoria:'representante'}))
console.log('PASS: vínculo explícito RH/usuário, parceiro, vigência, percentual, dia 13, meta 50 mil, prêmio 200, arquiteto com percentual definido pelo Master, regras somente rascunho.')

const parceiro={tipo:'parceiro',nome:'Parceiro QA',categoria:'representante'}
assert.equal(v(parceiro).pix_chave,null)
assert.equal(v({...parceiro,telefone:'11999999999',nascimento:'1990-04-03',pixTipo:'email',pix:'qa@example.invalid'}).pix_chave,'qa@example.invalid')
for(const x of [{pixTipo:'email'},{pix:'qa@example.invalid'},{pixTipo:'cpf',pix:'123'},{nascimento:'1990-02-30'},{nascimento:'2099-01-01'},{telefone:'x'.repeat(31)}])assert.throws(()=>v({...parceiro,...x}))
console.log('PASS: dados opcionais, validação de nascimento e formato de Pix; nenhuma chave real utilizada.')
