// Catálogo dos relatórios do Financeiro (tela, servidor e exportação usam o mesmo formato).

export type TipoColuna = 'texto' | 'moeda' | 'data' | 'numero'
export type ColunaRelatorio = { id: string; rotulo: string; tipo: TipoColuna; largura?: number }
export type LinhaRelatorio = Record<string, string | number | null>
export type ResultadoRelatorio = {
  titulo: string
  subtitulo: string
  colunas: ColunaRelatorio[]
  linhas: LinhaRelatorio[]
  totais: Record<string, number>
  resumo: { rotulo: string; valor: number; tipo: TipoColuna }[]
  avisos: string[]
}

export type IdRelatorioFinanceiro =
  | 'pagar' | 'receber' | 'fornecedores' | 'clientes' | 'fluxo' | 'realizados' | 'categorias' | 'centros' | 'cheques'

export type OpcaoStatus = { valor: string; rotulo: string }
export type DefinicaoRelatorio = {
  id: IdRelatorioFinanceiro
  grupo: 'Pagar e receber' | 'Fornecedor e cliente' | 'Fluxo e realizados' | 'Categoria e cheques'
  nome: string
  descricao: string
  baseData: string // explica qual data o período filtra
  status: OpcaoStatus[]
}

const STATUS_TITULO: OpcaoStatus[] = [
  { valor: 'todos', rotulo: 'Todos (menos cancelados)' },
  { valor: 'aberto', rotulo: 'Em aberto' },
  { valor: 'vencido', rotulo: 'Vencidos' },
  { valor: 'pago', rotulo: 'Pagos / recebidos' },
  { valor: 'cancelado', rotulo: 'Cancelados' },
]

export const RELATORIOS_FINANCEIRO: DefinicaoRelatorio[] = [
  { id: 'pagar', grupo: 'Pagar e receber', nome: 'Contas a pagar', descricao: 'Títulos a pagar com vencimento, saldo, situação e atraso.', baseData: 'Vencimento (pagos: data do pagamento)', status: STATUS_TITULO },
  { id: 'receber', grupo: 'Pagar e receber', nome: 'Contas a receber', descricao: 'Parcelas dos clientes com saldo, cheque/boleto aguardando e atraso.', baseData: 'Vencimento (recebidos: data do recebimento)', status: STATUS_TITULO },
  { id: 'fornecedores', grupo: 'Fornecedor e cliente', nome: 'Por fornecedor', descricao: 'Total, pago, em aberto e vencido de cada fornecedor.', baseData: 'Vencimento dos títulos', status: [{ valor: 'todos', rotulo: 'Todos' }, { valor: 'aberto', rotulo: 'Só com saldo em aberto' }, { valor: 'vencido', rotulo: 'Só com vencidos' }] },
  { id: 'clientes', grupo: 'Fornecedor e cliente', nome: 'Por cliente', descricao: 'Total, recebido, em aberto e vencido de cada cliente.', baseData: 'Vencimento das parcelas', status: [{ valor: 'todos', rotulo: 'Todos' }, { valor: 'aberto', rotulo: 'Só com saldo em aberto' }, { valor: 'vencido', rotulo: 'Só com vencidos' }] },
  { id: 'fluxo', grupo: 'Fluxo e realizados', nome: 'Fluxo de caixa por dia', descricao: 'Entradas e saídas realizadas e previstas, dia a dia, com saldo acumulado.', baseData: 'Data do movimento', status: [{ valor: 'todos', rotulo: 'Realizado + previsto' }, { valor: 'realizado', rotulo: 'Só realizado' }, { valor: 'previsto', rotulo: 'Só previsto' }] },
  { id: 'realizados', grupo: 'Fluxo e realizados', nome: 'Pagamentos e recebimentos feitos', descricao: 'Tudo o que entrou e saiu, com a forma de pagamento.', baseData: 'Data do pagamento/recebimento', status: [{ valor: 'todos', rotulo: 'Entradas e saídas' }, { valor: 'entrada', rotulo: 'Só recebimentos' }, { valor: 'saida', rotulo: 'Só pagamentos' }] },
  { id: 'categorias', grupo: 'Categoria e cheques', nome: 'Por categoria (plano de contas)', descricao: 'Entradas, saídas e resultado de cada conta do plano.', baseData: 'Data do pagamento/recebimento', status: [{ valor: 'todos', rotulo: 'Todas' }] },
  { id: 'centros', grupo: 'Categoria e cheques', nome: 'Por centro de custo', descricao: 'Entradas, saídas e resultado de cada centro de custo.', baseData: 'Data do pagamento/recebimento', status: [{ valor: 'todos', rotulo: 'Todos' }] },
  { id: 'cheques', grupo: 'Categoria e cheques', nome: 'Cheques e boletos', descricao: 'Cheques e boletos a compensar, compensados e devolvidos.', baseData: 'Data para depósito / vencimento', status: [{ valor: 'todos', rotulo: 'Todos' }, { valor: 'pendentes', rotulo: 'Em aberto (a compensar)' }, { valor: 'compensado', rotulo: 'Compensados / pagos' }, { valor: 'devolvido', rotulo: 'Devolvidos / cancelados' }] },
]

export const GRUPOS_RELATORIOS = ['Pagar e receber', 'Fornecedor e cliente', 'Fluxo e realizados', 'Categoria e cheques'] as const

export const definicaoRelatorio = (id: string) => RELATORIOS_FINANCEIRO.find(r => r.id === id)

// Formatação comum (tela, PDF, impressão). Excel recebe números e datas de verdade.
export function formatarCelula(valor: string | number | null | undefined, tipo: TipoColuna): string {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (tipo === 'moeda') return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  if (tipo === 'numero') return Number(valor).toLocaleString('pt-BR')
  if (tipo === 'data') { const s = String(valor).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s.split('-').reverse().join('/') : String(valor) }
  return String(valor)
}

export const FORMAS_ROTULO: Record<string, string> = {
  pix: 'PIX', dinheiro: 'Dinheiro', boleto: 'Boleto', cartao: 'Cartão', cartao_credito: 'Cartão crédito', cartao_debito: 'Cartão débito',
  transferencia: 'Transferência', cheque: 'Cheque', multiplo: 'Várias formas', outro: 'Outro', outros: 'Outros',
}
export const rotuloForma = (f?: string | null) => (f ? FORMAS_ROTULO[f] || f : 'Não informada')

// Agrupa o fluxo por dia com saldo acumulado (usado no relatório "Fluxo de caixa por dia").
export function fluxoPorDia(movimentos: { tipo: 'entrada' | 'saida'; situacao: string; data: string; valor: number }[], situacao: string) {
  const dias = new Map<string, { entradas: number; saidas: number; qtd: number }>()
  for (const m of movimentos) {
    if (situacao !== 'todos' && m.situacao !== situacao) continue
    const d = dias.get(m.data) || { entradas: 0, saidas: 0, qtd: 0 }
    if (m.tipo === 'entrada') d.entradas += m.valor; else d.saidas += m.valor
    d.qtd++
    dias.set(m.data, d)
  }
  let acumulado = 0
  const r2 = (v: number) => Math.round(v * 100) / 100
  return [...dias.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, d]) => {
    acumulado = r2(acumulado + d.entradas - d.saidas)
    return { data, movimentos: d.qtd, entradas: r2(d.entradas), saidas: r2(d.saidas), saldo_dia: r2(d.entradas - d.saidas), acumulado }
  })
}
