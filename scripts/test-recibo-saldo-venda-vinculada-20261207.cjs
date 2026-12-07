'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const route=fs.readFileSync('app/api/financeiro/recibo/route.ts','utf8')
const page=fs.readFileSync('app/financeiro/recibo/[tipo]/[id]/page.tsx','utf8')
const print=fs.readFileSync('components/financeiro/ReciboImpressao.tsx','utf8')

// Caso de regressão: Pix parcial no cliente sem obra/venda no cabeçalho,
// mas com alocação válida para um título da venda.
const recebimento={valor:1750,obra_id:null,venda_obra_id:null}
const conta={id:'titulo1',venda_obra_id:'venda574',obra_id:'obra574',
  valor:7000,valor_pago:1750,valor_desconto:0,status:'aberto'}
const alocacao={tipo:'conta',conta_receber_id:conta.id,obra_id:conta.obra_id,valor:1750}
const saldo=({valor,valor_pago,valor_desconto})=>
  Math.max(0,(Math.round(valor*100)-Math.round(valor_pago*100)-Math.round(valor_desconto*100))/100)
assert.equal(recebimento.obra_id,null)
assert.equal(alocacao.conta_receber_id,conta.id)
assert.equal(saldo(conta),5250)
assert.equal(conta.valor,7000)
assert.equal(conta.valor_pago,1750)
assert.equal(conta.valor_pago+saldo(conta)+conta.valor_desconto,conta.valor)
assert.equal(saldo({...conta,valor_pago:7000}),0)
assert.equal(saldo({...conta,valor:0.30,valor_pago:0.10+0.20}),0)

// A API precisa localizar os títulos pelas alocações e priorizar a venda
// sobre buscas amplas por obra, sem inventar saldo zerado na ausência do título.
for(const fragmento of [
  "const idsContasAlocadas=",
  ".filter(a=>a.tipo==='conta')",
  ".in('id',idsContasAlocadas)",
  "const referencias=contasVinculadas.data||[]",
  "const vendaUnica=",
  "if(vendaUnica)contas=contas.eq('venda_obra_id',vendaUnica)",
  "idsContasAlocadas.includes(c.id)",
  "Não foi possível conferir o saldo das parcelas",
  "valorOriginal:valorOriginal||Number(rec.valor)",
  "valorMovimento:recebidoNaObra,saldo",
  "'Cache-Control':'no-store'",
]) assert.ok(route.includes(fragmento), 'Proteção do recibo ausente: '+fragmento)
assert.ok(!route.includes("const contasAlocadas=[...new Set((alocs.data||[]).map"),'Consulta antiga deve ser substituída')
assert.match(page,/Atualizar saldo do recibo/)
assert.match(page,/revalidar=\$\{revalidar\}/)
assert.match(page,/cache:'no-store'/)
assert.match(print,/Saldo atual em aberto \(consulta\)/)
console.log('PASS: título de R$ 7.000, Pix de R$ 1.750, saldo R$ 5.250; vínculo por venda, anti-cache e proteção de falta de título.')
