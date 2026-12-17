// npm run test:wvetro-versao-pendente
import assert from 'node:assert/strict'
import { aplicarVersaoPendente, descartarVersaoPendente, mesclarItensVersao, resumoVersaoPendente, guardarVersaoPendenteWVetro } from '../lib/wvetroVersaoPendente'
import { datasOrcamentosLigados } from '../lib/wvetroDatasLigados'
import { snapshotItemWVetro, statusItemWVetro } from '../lib/wvetroValidacaoItem'

const item = (id: string, wId: string, extra: Record<string, unknown> = {}) => ({
  id, ambiente: 'SALA', descricao: 'PORTA ' + wId, largura_mm: 1000, altura_mm: 2100, quantidade: 1, preco_total: 1000,
  variaveis: { wvetro_ordem: wId }, wvetro_item: { Id: wId, Largura: 1000, Total: '1000' },
  wvetro_composicao: { perfis: [{ c: 'P1' }], acessorios: [], vidros: [] }, ...extra,
})

// Itens atuais: A (corrigido à mão, W.Vetro igual), B (validado, muda no W.Vetro), C (some)
const A = item('a', '1', { descricao: 'PORTA CORRIGIDA' })
const B = item('b', '2')
const C = item('c', '3')
const validacoes = {
  a: { snapshot: snapshotItemWVetro(A as any), resultado: 'corrigido' },
  b: { snapshot: snapshotItemWVetro(B as any), resultado: 'validado' },
  c: { snapshot: snapshotItemWVetro(C as any), resultado: 'validado' },
}
const orcamento = {
  itens: [A, B, C], valor_estimado: 3000,
  wvetro_fluxo: {
    numero: '1186', situacao: 'O', payload_hash: 'h1', validacao_status: 'validado', validacao_por_item: true,
    validacoes_itens: validacoes, validado_por_nome: 'DAIANE', payload_bruto: { Barras: [1, 2] },
    valor_venda_conferencia: { status: 'corrigido' },
    versao_pendente: {
      recebida_em: '2026-12-17T10:00:00Z', payload_hash: 'h2', fonte_registro: 'pedido', situacao: 'V', valor: 3500,
      // A chega com id novo mas mesmo W.Vetro; B muda largura; D é novo
      itens: [item('n1', '1'), item('n2', '2', { largura_mm: 1200, wvetro_item: { Id: '2', Largura: 1200, Total: '1500' }, preco_total: 1500 }), item('n4', '4')],
      fluxo: { numero: '1186', situacao: 'V', payload_hash: 'h2', fonte_registro: 'pedido', payload_bruto: { Barras: [1, 2, 3] } },
    },
  },
}

const m = mesclarItensVersao(orcamento.itens, orcamento.wvetro_fluxo.versao_pendente.itens)
assert.deepEqual(m.itens.map(i => i.situacao), ['igual', 'alterado', 'novo'])
assert.equal(m.itens[0].item, A, 'item igual no W.Vetro mantém o atual inteiro (correção manual)')
assert.equal((m.itens[1].item as any).id, 'b', 'item alterado mantém o id para a conferência antiga deixar de bater')
assert.equal(m.removidos.length, 1)

const r = resumoVersaoPendente(orcamento)!
assert.equal(r.virouVenda, true)
assert.equal(r.valorAntes, 3000); assert.equal(r.valorDepois, 3500)
assert.equal(r.barrasAntes, 2); assert.equal(r.barrasDepois, 3)
assert.equal(r.iguais, 1); assert.equal(r.alterados.length, 1); assert.equal(r.novos.length, 1); assert.equal(r.removidos.length, 1)
assert.ok('largura_mm' in r.alterados[0].campos)

const patch = aplicarVersaoPendente(orcamento, { id: 'u1', nome: 'Francis' }, '2026-12-17T11:00:00Z')
assert.equal(patch.valor_estimado, 3500)
assert.equal(patch.wvetro_fluxo.situacao, 'V')
assert.equal(patch.wvetro_fluxo.versao_pendente, undefined)
assert.equal(patch.wvetro_fluxo.validacao_status, 'aguardando', 'há item mudado/novo: volta a aguardar conferência')
assert.equal(patch.wvetro_fluxo.valor_venda_conferencia, undefined, 'valor mudou: conferência de valor não é herdada')
assert.equal(statusItemWVetro(patch.itens[0] as any, patch.wvetro_fluxo), 'corrigido', 'A continua conferido')
assert.equal(statusItemWVetro(patch.itens[1] as any, patch.wvetro_fluxo), 'pendente', 'B volta a pendente')
assert.equal(statusItemWVetro(patch.itens[2] as any, patch.wvetro_fluxo), 'pendente', 'novo entra pendente')
assert.equal(patch.wvetro_fluxo.versoes_aceitas.length, 1)
assert.equal(patch.wvetro_fluxo.versoes_aceitas[0].hash_anterior, 'h1')

// Só mudou a situação (O -> V), itens iguais: continua validado e conserva conferência do valor
const soSituacao = {
  ...orcamento, valor_estimado: 3000,
  wvetro_fluxo: { ...orcamento.wvetro_fluxo, versao_pendente: { ...orcamento.wvetro_fluxo.versao_pendente, valor: 3000,
    itens: [item('x1', '1'), item('x2', '2'), item('x3', '3')] } },
}
const p2 = aplicarVersaoPendente(soSituacao, { id: 'u1' })
assert.equal(p2.wvetro_fluxo.validacao_status, 'validado')
assert.equal(p2.wvetro_fluxo.validado_por_nome, 'DAIANE')
assert.deepEqual(p2.wvetro_fluxo.valor_venda_conferencia, { status: 'corrigido' })

const d = descartarVersaoPendente(orcamento.wvetro_fluxo, { id: 'u1' })
assert.equal((d as any).versao_pendente, undefined)
assert.equal((d as any).versao_pendente_descartada.payload_hash, 'h2')
assert.throws(() => aplicarVersaoPendente({ itens: [], wvetro_fluxo: {} }, { id: 'u' }))

// Guardar: não regrava a mesma versão nem uma já descartada
void (async () => {
  const chamadas: any[] = []
  const db = { from: () => ({ update: (v: any) => { chamadas.push(v); const q: any = { eq: () => q, is: () => q, select: () => q, maybeSingle: async () => ({ data: { id: 'o' }, error: null }) }; return q } }) }
  assert.equal(await guardarVersaoPendenteWVetro(db, 'e', { id: 'o', updated_at: 't', wvetro_fluxo: orcamento.wvetro_fluxo }, { payload_hash: 'h2', fonte_registro: 'pedido', situacao: 'V', valor: 1, itens: [], fluxo: {} }), 'ja_guardada')
  assert.equal(await guardarVersaoPendenteWVetro(db, 'e', { id: 'o', updated_at: 't', wvetro_fluxo: d }, { payload_hash: 'h2', fonte_registro: 'pedido', situacao: 'V', valor: 1, itens: [], fluxo: {} }), 'descartada_antes')
  assert.equal(await guardarVersaoPendenteWVetro(db, 'e', { id: 'o', updated_at: 't', wvetro_fluxo: { payload_hash: 'h1' } }, { payload_hash: 'h3', fonte_registro: 'pedido', situacao: 'V', valor: 1, itens: [], fluxo: {} }), 'guardada')
  assert.equal(chamadas.length, 1)
  assert.equal(chamadas[0].wvetro_fluxo.payload_hash, 'h1', 'guardar não troca o documento conferido')
  assert.equal(chamadas[0].wvetro_fluxo.versao_pendente.payload_hash, 'h3')
  assert.equal(chamadas[0].itens, undefined, 'guardar não toca nos itens')

  // Datas para reconsultar orçamentos já ligados (caso Arão: 1186 emitido em 09/10)
  const datas = datasOrcamentosLigados([
    { wvetro_fluxo: { numero: '1186', data_referencia: '2026-10-09', payload_bruto: { DtEmissao: '2026-10-09', DtVenda: '0000-00-00' } } },
    { wvetro_fluxo: { numero: '2000', payload_bruto: { DtEmissao: '2026-11-01', DtVenda: '2026-12-10' } } },
    { wvetro_fluxo: {} },
  ])
  assert.deepEqual(datas, [
    { numero: '1186', data: '2026-10-09' },
    { numero: '2000', data: '2026-11-01' },
    { numero: '2000', data: '2026-12-10' },
  ])
  console.log('ok versão pendente W.Vetro')
})().catch(e => { console.error(e); process.exit(1) })
