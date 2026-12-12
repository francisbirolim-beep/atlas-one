const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const ts = require('typescript')
const vm = require('node:vm')

function modulo(path, deps) {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021 },
  }).outputText
  const exports = {}
  vm.runInNewContext(code, { exports, console, process, require(name) {
    assert.ok(Object.hasOwn(deps,name), 'Dependência isolada: '+name)
    return deps[name]
  } })
  return exports
}
function fixture() {
  const uid = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0')
  const [cliente,empresa,A,B,R,S] = [1,2,3,4,5,6].map(uid)
  const titulos = [[11,A,21,1000,500],[12,B,22,2000,1000],[13,A,23,400,0]].map(([id,obra,venda,valor,pago])=>({
    id:uid(id),cliente_id:cliente,obra_id:obra,venda_obra_id:uid(venda),valor,valor_pago:pago,valor_desconto:0,status:'aberto',documento:'Parcela '+id,vencimento:'2026-12-30',
  }))
  const recebimentos=[{id:R,valor:1500,forma:'pix'},{id:S,valor:80,forma:'dinheiro'}].map(r=>({
    ...r,cliente_id:cliente,obra_id:null,valor_desconto:0,data_recebimento:'2026-12-08',status:'confirmado',
  }))
  const alocacoes=titulos.slice(0,2).map(t=>({recebimento_id:R,tipo:'conta',conta_receber_id:t.id,obra_id:t.obra_id,valor:t.valor_pago}))
  const tabelas={
    clientes:[{id:cliente,nome:'Cliente de teste'}],obras:[{id:A,nome:'Obra A',cliente_id:cliente},{id:B,nome:'Obra B',cliente_id:cliente}],
    financeiro_recebimentos:recebimentos,financeiro_contas_receber:titulos,financeiro_recebimento_alocacoes:alocacoes,
    financeiro_recebimento_formas:[],
  }
  const supabaseAdmin={from(table) {
    assert.ok(Object.hasOwn(tabelas,table), table)
    let rows=tabelas[table].map(r=>({...r,empresa_id:empresa}))
    // O contrato de consulta disponibiliza apenas linhas da fixture em memória.
    return {
      select(){return this},order(){return this},
      eq(k,v){rows=rows.filter(r=>r[k]===v);return this},
      is(k,v){return this.eq(k,v)},
      in(k,vs){rows=rows.filter(r=>vs.includes(r[k]));return this},
      limit(n){rows=rows.slice(0,n);return this},
      maybeSingle(){return {data:rows[0]||null,error:null}},
      then(resolve){return Promise.resolve({data:rows,error:null}).then(resolve)},
    }
  }}
  const {GET}=modulo('app/api/financeiro/recibo/route.ts',{
    'next/server':{NextResponse:{json:(json,opts)=>({status:opts?.status||200,json})}},
    'node:crypto':require('node:crypto'),'@/lib/supabaseAdmin':{supabaseAdmin},
    // A rota passou a criar o próprio cliente sem cache (f0ff3f78); a fixture o substitui.
    '@supabase/supabase-js':{createClient:()=>supabaseAdmin},
    '@/lib/comprasServer':{autenticarCompras:async()=>({id:uid(9),role:'financeiro',empresa_id:empresa})},
    '@/lib/acessoUsuarioServer':{usuarioPodeAcaoServer:async p=>p.setorId==='financeiro'&&p.acaoId==='financeiro.contas_receber.recibo'},
    '@/lib/financeiroRecibos':modulo('lib/financeiroRecibos.ts',{}),
    '@/lib/financeiroAssinatura':{assinaturaReciboAutorizada:()=>null},
  })
  const consultar=query=>GET({nextUrl:new URL('/api/financeiro/recibo?tipo=receber&'+query,'http://localhost')})
  return {A,B,R,S,cliente,tabelas,consultar}
}
async function testar(){
  const {A,B,R,S,tabelas,consultar}=fixture()
  for(const [obra,parte,original] of [[A,500,1000],[B,1000,2000]]){
    const query='id='+R+'&obraId='+obra
    const {json,status}=await consultar(query)
    assert.equal(status,200)
    const r=json.recibo
    assert.equal(r.itens[0].valor,parte)
    assert.equal(r.valorMovimento,parte)
    assert.equal(r.saldo,original-parte)
    assert.equal(r.valorOriginal,original)
    assert.equal(r.escopoSaldo,'da venda vinculada')
    assert.deepEqual((await consultar(query)).json,json)
  }
  tabelas.financeiro_recebimentos[0].forma='multiplo'
  tabelas.financeiro_recebimento_formas.push(...[['pix',600],['dinheiro',900]].map(([forma,valor],ordem)=>({recebimento_id:R,forma,valor,ordem})))
  const parcial=(await consultar('id='+R+'&obraId='+A)).json.recibo
  assert.equal(parcial.parcialPorObra,true)
  assert.equal(parcial.itens[0].valor,500)
  const inteiro=(await consultar('id='+R)).json.recibo
  assert.equal(inteiro.valorMovimento,1500)
  assert.equal(inteiro.parcialPorObra,false)
  assert.equal(inteiro.itens[0].formas.reduce((s,f)=>s+f.valor,0),1500)
  const consolidado=(await consultar('ids='+R+','+S)).json.recibo
  assert.equal(consolidado.valorMovimento,1580)
  assert.equal(consolidado.itens.length,2)
  tabelas.financeiro_recebimento_alocacoes.pop()
  tabelas.financeiro_recebimentos[0].forma='pix'
  tabelas.financeiro_recebimentos[0].valor=500
  const unica=(await consultar('id='+R)).json.recibo
  assert.equal(unica.valorOriginal,1000)
  assert.equal(unica.saldo,500)
  console.log('PASS: obras A/B, saldo da venda, segunda consulta, múltiplas formas, consolidado e venda única')
}
if(require.main===module)testar().catch(e=>{console.error(e);process.exitCode=1})
module.exports={fixture}
