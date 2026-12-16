// Cheques recebidos de clientes: tipos e regras puras (usadas na tela e no servidor).

export type DadosCheque = {
  banco: string
  agencia: string
  conta: string
  numero: string
  emitente_nome: string
  emitente_documento: string
  data_emissao: string
  data_bom_para: string
  observacoes: string
  foto_frente_path: string
  foto_verso_path: string
}

export type LinhaPagamento = {
  forma: string
  valor: string // decimal com ponto ("1234.56"), como o CampoMoeda devolve
  parcelas?: string
  cheque?: DadosCheque
}

export type SituacaoCheque = 'em_carteira' | 'depositado' | 'compensado' | 'devolvido' | 'repassado' | 'cancelado'

export const SITUACOES_CHEQUE: { valor: SituacaoCheque; rotulo: string }[] = [
  { valor: 'em_carteira', rotulo: 'Em carteira' },
  { valor: 'depositado', rotulo: 'Depositado' },
  { valor: 'compensado', rotulo: 'Compensado' },
  { valor: 'devolvido', rotulo: 'Devolvido' },
  { valor: 'repassado', rotulo: 'Repassado' },
  { valor: 'cancelado', rotulo: 'Cancelado' },
]

export function rotuloSituacaoCheque(s?: string | null) {
  return SITUACOES_CHEQUE.find(x => x.valor === s)?.rotulo || s || '—'
}

// Cheque ainda não virou dinheiro na conta: entra como PREVISTO no fluxo de caixa.
export function chequeAguardando(s?: string | null) {
  return s === 'em_carteira' || s === 'depositado'
}

export function chequeVazio(dataBomPara: string): DadosCheque {
  return {
    banco: '', agencia: '', conta: '', numero: '', emitente_nome: '', emitente_documento: '',
    data_emissao: '', data_bom_para: dataBomPara, observacoes: '', foto_frente_path: '', foto_verso_path: '',
  }
}

const centavos = (v: string | number) => Math.round((Number(String(v).replace(',', '.')) || 0) * 100)
const dataValida = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(new Date(s + 'T12:00:00Z').valueOf())

// Confere as linhas antes de enviar. Devolve a primeira pendência em português ou null.
export function validarLinhasPagamento(linhas: LinhaPagamento[], totalParcelas: number): string | null {
  if (!linhas.length) return 'Informe ao menos uma forma de pagamento.'
  if (linhas.length > 30) return 'Use no máximo 30 formas de pagamento por recebimento.'
  for (const [i, l] of linhas.entries()) {
    const n = i + 1
    if (centavos(l.valor) <= 0) return `Informe o valor da forma de pagamento ${n}.`
    if (l.forma === 'outro' && linhas.length > 1) return 'A forma "Outro" só pode ser usada sozinha. Escolha a forma de cada parte.'
    if (l.forma === 'cartao_credito') {
      const p = Number(l.parcelas)
      if (!Number.isInteger(p) || p < 1 || p > 18) return `Informe as parcelas do cartão (linha ${n}).`
    }
    if (l.forma === 'cheque') {
      const c = l.cheque
      if (!c) return `Preencha os dados do cheque (linha ${n}).`
      if (!c.banco.trim()) return `Informe o banco do cheque (linha ${n}).`
      if (!c.numero.trim()) return `Informe o número do cheque (linha ${n}).`
      if (!c.emitente_nome.trim()) return `Informe o nome do emitente do cheque (linha ${n}).`
      if (!dataValida(c.data_bom_para)) return `Informe a data para depósito do cheque (linha ${n}).`
      if (c.data_emissao && !dataValida(c.data_emissao)) return `Data de emissão inválida (linha ${n}).`
    }
  }
  const soma = linhas.reduce((s, l) => s + centavos(l.valor), 0)
  if (soma !== Math.round(totalParcelas * 100)) return 'A soma das formas de pagamento precisa ser igual ao total recebido nas parcelas.'
  return null
}

// Recebimento simples (uma forma, sem cheque) continua no caminho já homologado.
export function precisaRecebimentoComposto(linhas: LinhaPagamento[]) {
  return linhas.length > 1 || linhas.some(l => l.forma === 'cheque')
}

export const FORMAS_COMPOSTAS = ['pix', 'dinheiro', 'boleto', 'cartao', 'cartao_credito', 'cartao_debito', 'transferencia', 'cheque'] as const

// Normaliza o corpo vindo do navegador para o formato da RPC.
export function normalizarFormasServidor(entrada: unknown): { formas: any[]; erro?: string } {
  if (!Array.isArray(entrada) || entrada.length < 1 || entrada.length > 30) return { formas: [], erro: 'Informe de 1 a 30 formas de pagamento.' }
  const txt = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)
  const formas: any[] = []
  for (const bruto of entrada) {
    const forma = txt((bruto as any)?.forma, 30)
    if (!(FORMAS_COMPOSTAS as readonly string[]).includes(forma)) return { formas: [], erro: 'Forma de pagamento inválida.' }
    const c = centavos((bruto as any)?.valor)
    if (c < 1 || c > 100_000_000_00) return { formas: [], erro: 'Valor de pagamento inválido.' }
    const linha: any = { forma, valor: (c / 100).toFixed(2) }
    if (forma === 'cartao_credito') {
      const p = Number((bruto as any)?.parcelas)
      if (!Number.isInteger(p) || p < 1 || p > 18) return { formas: [], erro: 'Cartão de crédito exige de 1 a 18 parcelas.' }
      linha.parcelas = p
    }
    if (forma === 'cheque') {
      const ch = (bruto as any)?.cheque || {}
      const cheque = {
        banco: txt(ch.banco, 80), agencia: txt(ch.agencia, 20), conta: txt(ch.conta, 30), numero: txt(ch.numero, 30),
        emitente_nome: txt(ch.emitente_nome, 160), emitente_documento: txt(ch.emitente_documento, 20).replace(/[^\d./-]/g, ''),
        data_emissao: dataValida(txt(ch.data_emissao, 10)) ? txt(ch.data_emissao, 10) : '',
        data_bom_para: txt(ch.data_bom_para, 10), observacoes: txt(ch.observacoes, 500),
        foto_frente_path: txt(ch.foto_frente_path, 300), foto_verso_path: txt(ch.foto_verso_path, 300),
      }
      if (!cheque.banco || !cheque.numero || !cheque.emitente_nome || !dataValida(cheque.data_bom_para))
        return { formas: [], erro: 'Cheque sem banco, número, emitente ou data para depósito.' }
      linha.cheque = cheque
    }
    formas.push(linha)
  }
  return { formas }
}
