const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript')
require.extensions['.ts']=(m,p)=>m._compile(ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,p)
const {consultarCentral}=require('../lib/contabilidade/central.ts')
const {listaPendencias}=require('../lib/contabilidade/pendencias.ts')
const {novaCompetencia}=require('../lib/contabilidade/cenarios.ts')
const {requisitosFiscais}=require('../lib/contabilidade/validacao.ts')
const {complementos}=require('../lib/contabilidade/fontes.ts')
const mes='2026-11',c=novaCompetencia(mes)
c.complementos.receitaFiscal={valor:'VALOR_SECRETO_FICTICIO',fonte:'EVIDENCIA_SECRETA_FICTICIA'}
const fiscal={registros:[{campo:'cnpj',situacao:'Validado',valor:'CNPJ_SECRETO_FICTICIO',autor:'AUTOR_SECRETO_FICTICIO'},{campo:'regime',situacao:'Informado',evidencia:'OUTRA_EVIDENCIA_SECRETA'}],sugestoes:[{campo:'cnae',valor:'SUGESTAO_SECRETA_FICTICIA'}],erroCadastro:true}
const lista=listaPendencias(mes,fiscal,c)
assert.match(lista,/Competência: 2026-11/)
assert.doesNotMatch(lista,/CNPJ e razão social|SECRETO|SECRETA/)
assert.match(lista,/Regime e anexo atual \[Informado; revisar\]/)
assert.match(lista,/CNAEs principal e secundários \[Sugestão; conferir\]/)
assert.match(lista,/Receita fiscal por competência \[Informado com fonte; revisar\]/)
assert.match(lista,/fonte cadastral automática estava indisponível/)
assert.match(lista,/não anexar certificado A1/)
assert.match(listaPendencias('2026-12',null,c),/Receita fiscal por competência \[Não consultado\]/)
assert.equal(listaPendencias(mes,null,null).split('\n').filter(x=>x.includes('[Não consultado]')).length,requisitosFiscais.length+complementos.length)
assert.throws(()=>listaPendencias('2026-13',null,null))
const todos={registros:requisitosFiscais.map(([campo])=>({campo,situacao:'Validado'})),sugestoes:[]}
assert.match(listaPendencias(mes,todos,c),/Todos os grupos constam como validados/)
const chamadas=[]
const financeiro={periodo:{inicio:'2026-11-01',fim:'2026-11-30'},dre:{receitaTotal:10000,cmvPrevisto:4000,margemBrutaProjetada:6000},avisos:['Gerencial']}
const historico={resumo:{totalNfs:50,totalItens:100,totalPendentes:4}}
const auto={registro:{mes},automaticos:{notas:{quantidade:0,valor:0},folha:{quantidade:2,proventos:1000,descontos:null,liquido:800}}}
const ler=async url=>{chamadas.push(url);return url.startsWith('/api/relatorios/')?financeiro:url.startsWith('/api/compras/')?historico:auto}
;(async()=>{
 let r=await consultarCentral(mes,ler)
 assert.deepEqual(chamadas,['/api/relatorios/financeiro?inicio=2026-11-01&fim=2026-11-30','/api/compras/nfs?limit=1','/api/consultoria/competencia?mes=2026-11'])
 assert.equal(r.automaticos.notas.valor,0);assert.equal(r.automaticos.folha.descontos,null);assert.equal(r.dados.dre.receitaTotal,10000);assert.equal(r.notas.resumo.totalNfs,50);assert.equal(r.erros.length,0)
 r=await consultarCentral(mes,async url=>url.includes('competencia')?{...auto,registro:{mes:'2026-10'}}:ler(url))
 assert.equal(r.automaticos,null);assert.equal(r.erros.length,1);assert(r.dados&&r.notas)
 r=await consultarCentral(mes,async url=>url.includes('relatorios')?{...financeiro,periodo:{inicio:'2026-10-01',fim:'2026-10-31'}}:ler(url))
 assert.equal(r.dados,null);assert(r.automaticos&&r.notas)
 r=await consultarCentral(mes,async url=>url.includes('compras')?Promise.reject(Error('Fonte indisponível')):url.includes('competencia')?{registro:{mes},automaticos:{notas:null,folha:null}}:ler(url))
 assert.equal(r.notas,null);assert.equal(r.automaticos.notas,null);assert.equal(r.automaticos.folha,null);assert.equal(r.erros.length,1);assert(r.dados)
 r=await consultarCentral(mes,async url=>url.includes('competencia')?{registro:{mes},automaticos:{notas:{quantidade:1,valor:'900'},folha:{quantidade:-1}}}:ler(url))
 assert.equal(r.automaticos.notas.valor,null);assert.equal(r.automaticos.folha,null)
 await assert.rejects(()=>consultarCentral('2026-13',ler))
 console.log('PASS: três fontes, competência alinhada, histórico preservado, falha parcial, zero legítimo, valores ausentes e exportação sem conteúdo sensível.')
})().catch(e=>{console.error(e);process.exitCode=1})
