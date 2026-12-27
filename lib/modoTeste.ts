// Textos do modo teste (tela e rota).
export function mensagemModoTeste(m: string) {
  if (/MODO_TESTE_OUTROS/.test(m)) return 'Outras pessoas gravaram em cima do teste. Marque a opção para apagar junto e reverta de novo.'
  if (/MODO_TESTE_PRESO/.test(m)) return 'Há um registro de verdade ligado ao teste. Desligue-o do cliente ou da obra de teste e reverta de novo. Nada foi alterado.'
  if (/MODO_TESTE_SESSAO_INVALIDA/.test(m)) return 'Este teste já foi revertido.'
  return 'Não foi possível reverter. Nada foi alterado: o teste continua inteiro.'
}

const NOMES: Record<string, string> = {
  clientes: 'Clientes', orcamentos: 'Orçamentos', obras: 'Obras', vendas_obras: 'Vendas', prospeccoes: 'Prospecções', financeiro_contas_receber: 'Contas a receber', financeiro_contas_pagar: 'Contas a pagar',
  financeiro_recebimentos: 'Recebimentos', financeiro_movimentos_conta: 'Movimentos do caixa', estoque_saldos: 'Saldos do estoque', compras_solicitacoes: 'Pedidos de compra', compras_nfs: 'Notas de entrada',
  compras_recebimentos: 'Chegadas de material', comercial_apuracoes_comissao: 'Comissões', ordens_producao: 'Ordens de produção', medicoes_finais: 'Medições', rh_ponto_marcacoes: 'Batidas de ponto', rh_ponto_decisoes: 'Aprovações de ponto',
  venda_cmv_lancamentos: 'Custos da obra', notificacoes: 'Avisos', assistencias: 'Assistências',
}
export const nomeTabela = (t: string) => NOMES[t] || t.replace(/_/g, ' ')
