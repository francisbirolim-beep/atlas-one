// Testador do financeiro: conta a pagar -> fluxo de caixa -> pagamento -> reabertura.
// Usa as rotas reais do Atlas com banco em memória e uma empresa fictícia.
import * as nextServer from 'next/server'
import { criarBanco } from './bancoMemoria'
import { criarAtlas } from './atlas.gerado'

export type PassoTeste = { titulo: string; comoFazer: string; esperado: string; obtido: string; ok: boolean }

export async function testarFinanceiroPagar(): Promise<{ passos: PassoTeste[] }> {
const E = 'empresa-teste'
const banco = criarBanco({
  financeiro_contas_pagar: [{ id: 'cp-1', empresa_id: E, fornecedor_nome: 'FORNECEDOR TESTE', descricao: 'Compra de perfis (teste)', valor: 1000, status: 'aberto', vencimento: '2026-12-28', data_pagamento: null, valor_pago: null }],
  financeiro_plano_contas: [{ id: 'pc-1', empresa_id: E, codigo: '1', nome: 'Matéria-prima', grupo: 'custo' }],
  financeiro_conta_classificacoes: [{ id: 'cl-1', empresa_id: E, conta_pagar_id: 'cp-1', plano_conta_id: 'pc-1' }],
})
let perfil = { id: 'testador', empresa_id: E, role: 'master' }, liberado = true
const atlas = criarAtlas({ trocas: {
  'lib/supabaseAdmin.ts': { supabaseAdmin: banco.cliente },
  'lib/comprasServer.ts': { autenticarCompras: async () => perfil, limiteSeguro: (v: any, p: number) => Number(v) || p },
  'lib/acessoUsuarioServer.ts': { usuarioPodeAcaoServer: async () => liberado },
  'lib/financeiroTelasPermissao.ts': { ACOES_FINANCEIRO_TELAS: { consultaFluxo: 'x' }, podeFinanceiroTela: async () => liberado },
}, externos: { 'next/server': nextServer } })
const pagar = atlas('app/api/financeiro/contas-pagar/route.ts')
const fluxoRota = atlas('app/api/financeiro/fluxo-caixa/route.ts')
const { NextRequest } = nextServer
const fluxo = async () => (await fluxoRota.GET(new NextRequest('http://teste/api?inicio=2026-12-01&fim=2026-12-31'))).json()
const acao = async (corpo: any) => { const r = await pagar.PATCH(new NextRequest('http://teste/api', { method: 'PATCH', body: JSON.stringify({ id: 'cp-1', ...corpo }) })); return { status: r.status, corpo: await r.json() } }
const passos: PassoTeste[] = []
const passo = (titulo: string, comoFazer: string, esperado: string, obtido: string, ok: boolean) => passos.push({ titulo, comoFazer, esperado, obtido, ok })
const R = (v: any) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\u00a0/g, ' ')
const resumo = (f: any) => `previsto ${R(f.resumo.saidasPrevistas)}, realizado ${R(f.resumo.saidasRealizadas)}`

  let f = await fluxo()
  passo('Conta em aberto aparece como prevista', 'Financeiro › Fluxo de caixa: escolha o período de dezembro.', 'previsto R$ 1.000,00, realizado R$ 0,00', resumo(f), f.resumo.saidasPrevistas === 1000 && f.resumo.saidasRealizadas === 0)
  let r = await acao({ acao: 'pagar', valorEntregue: 900, dataPagamento: '2026-12-22', formaPagamento: 'pix' })
  passo('Pagamento com valor errado é recusado', 'Financeiro › Contas a pagar › Pagar: informe R$ 900,00 em um título de R$ 1.000,00, sem desconto.', 'recusar e manter a conta aberta', `${r.status === 422 ? 'recusou' : 'aceitou'}; conta ${banco.tabelas.financeiro_contas_pagar[0].status}`, r.status === 422 && banco.tabelas.financeiro_contas_pagar[0].status === 'aberto')
  r = await acao({ acao: 'pagar', valorEntregue: 970, valorDesconto: 50, valorJuros: 20, dataPagamento: '2026-12-22', formaPagamento: 'pix' })
  f = await fluxo()
  passo('Pagamento com desconto e juros', 'Contas a pagar › Pagar: desconto R$ 50,00, juros R$ 20,00, valor pago R$ 970,00 no Pix.', 'previsto R$ 0,00, realizado R$ 970,00', resumo(f), r.status === 200 && f.resumo.saidasPrevistas === 0 && f.resumo.saidasRealizadas === 970)
  passo('Saída entra no grupo certo do resultado', 'Fluxo de caixa: veja o resultado por grupo.', 'custo -R$ 970,00', `custo ${R(f.dre.custo || 0)}`, f.dre.custo === -970)
  r = await acao({ acao: 'pagar', valorEntregue: 970, valorDesconto: 50, valorJuros: 20, dataPagamento: '2026-12-22', formaPagamento: 'pix' })
  f = await fluxo()
  passo('Pagar duas vezes não duplica', 'Tente pagar o mesmo título de novo.', 'recusar e manter R$ 970,00 realizado', `${r.status === 409 ? 'recusou' : 'aceitou'}; ${resumo(f)}`, r.status === 409 && f.resumo.saidasRealizadas === 970)
  r = await acao({ acao: 'reabrir' })
  f = await fluxo()
  passo('Reabrir devolve para previsto', 'Contas a pagar › Reabrir.', 'previsto R$ 1.000,00, realizado R$ 0,00', resumo(f), r.status === 200 && f.resumo.saidasPrevistas === 1000 && f.resumo.saidasRealizadas === 0)
  liberado = false; perfil = { ...perfil, role: 'funcionario' }
  r = await acao({ acao: 'pagar', valorEntregue: 1000, dataPagamento: '2026-12-22', formaPagamento: 'pix' })
  passo('Sem permissão não paga', 'Entre com um usuário sem a permissão de pagar e tente.', 'recusar', r.status === 403 ? 'recusou' : 'aceitou', r.status === 403)
  return { passos }
}
