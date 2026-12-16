// Cheques e boletos a compensar: tipos e regras puras (usadas na tela e no servidor).
// Regra (Francis, 16/12/2026): igual ao banco. O cheque/boleto fica registrado no
// cliente, mas a parcela só baixa quando o financeiro confirmar que compensou.

export type DadosRecebivel = {
  banco: string
  agencia: string
  conta: string
  numero: string // nº do cheque ou nº/nosso número do boleto
  emitente_nome: string
  emitente_documento: string
  data_emissao: string
  data_bom_para: string // cheque: bom para; boleto: vencimento
  observacoes: string
  foto_frente_path: string // cheque: frente; boleto: arquivo/foto do boleto
  foto_verso_path: string
}
/** @deprecated nome antigo */
export type DadosCheque = DadosRecebivel

export type LinhaPagamento = {
  forma: string
  valor: string // decimal com ponto ("1234.56"), como o CampoMoeda devolve
  parcelas?: string
  recebivel?: DadosRecebivel
}

// Formas que NÃO baixam na hora: ficam em aberto até compensar.
export const FORMAS_A_COMPENSAR = ['cheque', 'boleto_a_receber'] as const
export const aCompensar = (forma: string) => (FORMAS_A_COMPENSAR as readonly string[]).includes(forma)

export type SituacaoRecebivel = 'em_aberto' | 'depositado' | 'compensado' | 'devolvido' | 'cancelado'

export function rotuloSituacao(s?: string | null, tipo?: string | null) {
  if (s === 'em_aberto') return tipo === 'boleto' ? 'Em aberto' : 'Em carteira'
  if (s === 'compensado') return tipo === 'boleto' ? 'Pago' : 'Compensado'
  return ({ depositado: 'Depositado', devolvido: 'Devolvido', cancelado: 'Cancelado' } as Record<string, string>)[s || ''] || s || '—'
}
/** @deprecated use rotuloSituacao */
export const rotuloSituacaoCheque = (s?: string | null) => rotuloSituacao(s, 'cheque')

export const recebivelPendente = (s?: string | null) => s === 'em_aberto' || s === 'depositado'

export function recebivelVazio(dataBomPara: string): DadosRecebivel {
  return {
    banco: '', agencia: '', conta: '', numero: '', emitente_nome: '', emitente_documento: '',
    data_emissao: '', data_bom_para: dataBomPara, observacoes: '', foto_frente_path: '', foto_verso_path: '',
  }
}
export const chequeVazio = recebivelVazio

// Aviso para o financeiro: o que precisa de ação hoje.
// Cheque em carteira na data → depositar. Depositado há 3 dias ou mais → olhar o extrato.
// Boleto vencido há 1 dia ou mais → olhar o extrato.
export function avisoRecebivel(r: { tipo: string; status: string; data_bom_para: string; data_deposito?: string | null }, hoje: string): 'depositar' | 'conferir' | null {
  const dias = (de: string) => Math.floor((Date.parse(hoje + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000)
  if (r.tipo === 'cheque' && r.status === 'em_aberto' && r.data_bom_para <= hoje) return 'depositar'
  if (r.tipo === 'cheque' && r.status === 'depositado' && dias(r.data_deposito || r.data_bom_para) >= 3) return 'conferir'
  if (r.tipo === 'boleto' && r.status === 'em_aberto' && dias(r.data_bom_para) >= 1) return 'conferir'
  return null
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
    if (aCompensar(l.forma)) {
      const c = l.recebivel
      const nome = l.forma === 'cheque' ? 'cheque' : 'boleto'
      if (!c) return `Preencha os dados do ${nome} (linha ${n}).`
      if (l.forma === 'cheque') {
        if (!c.banco.trim()) return `Informe o banco do cheque (linha ${n}).`
        if (!c.numero.trim()) return `Informe o número do cheque (linha ${n}).`
        if (!c.emitente_nome.trim()) return `Informe o nome do emitente do cheque (linha ${n}).`
      }
      if (!dataValida(c.data_bom_para)) return `Informe a ${l.forma === 'cheque' ? 'data para depósito do cheque' : 'data de vencimento do boleto'} (linha ${n}).`
      if (c.data_emissao && !dataValida(c.data_emissao)) return `Data de emissão inválida (linha ${n}).`
    }
  }
  const soma = linhas.reduce((s, l) => s + centavos(l.valor), 0)
  if (soma !== Math.round(totalParcelas * 100)) return 'A soma das formas de pagamento precisa ser igual ao total das parcelas.'
  return null
}

// Recebimento simples (uma forma que baixa na hora) continua no caminho já homologado.
export function precisaRecebimentoComposto(linhas: LinhaPagamento[]) {
  return linhas.length > 1 || linhas.some(l => aCompensar(l.forma))
}

export const FORMAS_COMPOSTAS = ['pix', 'dinheiro', 'boleto', 'cartao', 'cartao_credito', 'cartao_debito', 'transferencia', 'cheque', 'boleto_a_receber'] as const

type Aloc = { conta_receber_id: string; valor: number } // valor em centavos

// Divide as parcelas entre as formas: o que é pago na hora cobre as primeiras parcelas
// (na ordem da tela) e cada cheque/boleto cobre o que sobra, do que vence antes ao que vence depois.
export function dividirAlocacoes(parcelas: Aloc[], formas: { forma: string; centavos: number; data?: string }[]) {
  const fila = parcelas.map(p => ({ ...p }))
  const tirar = (quanto: number) => {
    const out: Aloc[] = []
    while (quanto > 0 && fila.length) {
      const p = fila[0]
      const parte = Math.min(p.valor, quanto)
      out.push({ conta_receber_id: p.conta_receber_id, valor: parte })
      p.valor -= parte
      quanto -= parte
      if (p.valor === 0) fila.shift()
    }
    return out
  }
  const juntar = (a: Aloc[]) => { const m = new Map<string, number>(); for (const x of a) m.set(x.conta_receber_id, (m.get(x.conta_receber_id) || 0) + x.valor); return [...m].map(([conta_receber_id, valor]) => ({ conta_receber_id, valor })) }
  const imediato = formas.filter(f => !aCompensar(f.forma)).reduce((s, f) => s + f.centavos, 0)
  const imediatas = juntar(tirar(imediato))
  const ordem = formas.map((f, i) => ({ ...f, i })).filter(f => aCompensar(f.forma)).sort((a, b) => (a.data || '').localeCompare(b.data || '') || a.i - b.i)
  const porForma = new Map<number, Aloc[]>()
  for (const f of ordem) porForma.set(f.i, tirar(f.centavos))
  return { imediatas, porForma }
}

// Normaliza o corpo vindo do navegador para o formato da RPC (valores ainda sem alocação).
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
    if (aCompensar(forma)) {
      const ch = (bruto as any)?.recebivel || {}
      const r = {
        banco: txt(ch.banco, 80), agencia: txt(ch.agencia, 20), conta: txt(ch.conta, 30), numero: txt(ch.numero, 60),
        emitente_nome: txt(ch.emitente_nome, 160), emitente_documento: txt(ch.emitente_documento, 20).replace(/[^\d./-]/g, ''),
        data_emissao: dataValida(txt(ch.data_emissao, 10)) ? txt(ch.data_emissao, 10) : '',
        data_bom_para: txt(ch.data_bom_para, 10), observacoes: txt(ch.observacoes, 500),
        foto_frente_path: txt(ch.foto_frente_path, 300), foto_verso_path: txt(ch.foto_verso_path, 300),
      }
      if (!dataValida(r.data_bom_para)) return { formas: [], erro: 'Informe a data de cada cheque ou boleto.' }
      if (forma === 'cheque' && (!r.banco || !r.numero || !r.emitente_nome)) return { formas: [], erro: 'Cheque sem banco, número ou emitente.' }
      linha.recebivel = r
    }
    formas.push(linha)
  }
  return { formas }
}
