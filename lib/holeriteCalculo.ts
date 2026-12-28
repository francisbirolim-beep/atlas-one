// Prévia do holerite: conta pura, em centavos. Não grava nada. Quem confere e emite é a pessoa.
// Tabelas: INSS (Portaria Interministerial MPS/MF 13/2026) e IRRF (Leis 15.191/2025 e 15.270/2025). Ano novo: acrescentar no começo da lista.
type Tabela = {
  desde: string; nome: string; inss: [teto: number, aliquota: number][]
  irrf: [teto: number, aliquota: number, deduzir: number][]; dependente: number; simplificado: number
  reducao: { ate: number; maximo: number; fim: number; fixo: number; fator: number }
}
export const TABELAS: Tabela[] = [{
  desde: '2026-01', nome: '2026',
  inss: [[162100, 0.075], [290284, 0.09], [435427, 0.12], [847555, 0.14]],
  irrf: [[242880, 0, 0], [282665, 0.075, 18216], [375105, 0.15, 39416], [466468, 0.225, 67549], [Infinity, 0.275, 90873]],
  dependente: 18959, simplificado: 60720,
  reducao: { ate: 500000, maximo: 31289, fim: 735000, fixo: 97862, fator: 0.133145 },
}]

export type RubricaHolerite = { tipo: 'provento' | 'desconto'; descricao: string; referencia: string; valor: number }
export type CalculoHolerite = {
  tabela: string; dependentes: number; feriadosLocais: number; comissaoCentavos: number; baseInss: number; baseIrrf: number; fgts: number; totalProventos: number
  /** Comissões aprovadas que este holerite paga. */
  apuracaoIds: string[]
  /** 'pendente': ainda falta registrar ou aprovar. 'simulada': valor digitado para ver como fica. Nenhuma das duas pode ser emitida. */
  comissao: 'nenhuma' | 'aprovada' | 'pendente' | 'simulada'
}

/** Domingo de Páscoa (Meeus). */
function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114
  return new Date(Date.UTC(ano, Math.floor(n / 31) - 1, (n % 31) + 1))
}
/** Domingos e feriados nacionais, contados de `aPartir` (admissão no meio do mês) até o fim do mês. Sábado conta como dia útil. */
export function diasDoMes(competencia: string, aPartir = 1, feriadosLocais = 0) {
  const [ano, mes] = competencia.split('-').map(Number), fim = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const sexta = new Date(pascoa(ano).getTime() - 2 * 86400000).toISOString().slice(5, 10)
  const feriados = new Set(['01-01', sexta, '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'])
  let descansos = 0
  for (let d = aPartir; d <= fim; d++) { const x = new Date(Date.UTC(ano, mes - 1, d)); if (!x.getUTCDay() || feriados.has(x.toISOString().slice(5, 10))) descansos++ }
  const total = fim - aPartir + 1
  descansos = Math.min(total, descansos + feriadosLocais)
  return { descansos, uteis: total - descansos }
}
export function inss(base: number, t: Tabela) {
  let soma = 0, antes = 0
  for (const [teto, aliquota] of t.inss) { if (base > antes) soma += (Math.min(base, teto) - antes) * aliquota; antes = teto }
  return Math.round(soma)
}
export function irrf(rendimento: number, descontoInss: number, dependentes: number, t: Tabela) {
  // Vale a dedução que for melhor para o funcionário: a legal ou o desconto simplificado.
  const base = Math.max(0, rendimento - Math.max(descontoInss + dependentes * t.dependente, t.simplificado))
  const [, aliquota, deduzir] = t.irrf.find(([teto]) => base <= teto)!
  const imposto = Math.max(0, base * aliquota - deduzir), r = t.reducao
  const reducao = rendimento <= r.ate ? r.maximo : rendimento <= r.fim ? Math.max(0, r.fixo - r.fator * rendimento) : 0
  return { base, valor: Math.max(0, Math.round(imposto - reducao)) }
}

const pct = (bruto: number, valor: number) => bruto ? (valor / bruto * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%' : ''
const reais = (c: number) => Math.round(c) / 100

export function calcularHolerite(e: { competencia: string; salario: number; admissao?: string | null; dependentes: number; feriadosLocais: number; comissao: number; comissaoReferencia?: string }) {
  const t = TABELAS.find(x => x.desde <= e.competencia)
  if (!t) throw new Error('A prévia calcula a partir de janeiro de 2026.')
  if (e.admissao && e.admissao.slice(0, 7) > e.competencia) throw new Error('A admissão é depois deste mês.')
  const avisos: string[] = [], entrou = e.admissao?.slice(0, 7) === e.competencia ? Number(e.admissao.slice(8, 10)) : 1
  if (e.competencia.slice(0, 4) > t.nome) avisos.push(`Usei a tabela de INSS e imposto de renda de ${t.nome}. Confirme com o contador se já saiu a de ${e.competencia.slice(0, 4)}.`)
  const dias = Math.max(1, 31 - Math.min(30, entrou)), salario = Math.round(e.salario * dias / 30)
  const itens: RubricaHolerite[] = [{ tipo: 'provento', descricao: 'Salário base', referencia: `${dias} dias`, valor: reais(salario) }]
  let bruto = salario
  if (e.comissao > 0) {
    const { descansos, uteis } = diasDoMes(e.competencia, entrou, e.feriadosLocais), dsr = uteis ? Math.round(e.comissao / uteis * descansos) : 0
    itens.push({ tipo: 'provento', descricao: 'Comissão sobre vendas', referencia: (e.comissaoReferencia || '').slice(0, 60), valor: reais(e.comissao) },
      { tipo: 'provento', descricao: 'Descanso semanal sobre comissão', referencia: `${descansos} descansos / ${uteis} úteis`, valor: reais(dsr) })
    bruto += e.comissao + dsr
  }
  const previdencia = inss(bruto, t), renda = irrf(bruto, previdencia, e.dependentes, t)
  itens.push({ tipo: 'desconto', descricao: 'INSS', referencia: pct(bruto, previdencia), valor: reais(previdencia) }, { tipo: 'desconto', descricao: 'Imposto de renda', referencia: renda.valor ? pct(bruto, renda.valor) : 'Isento', valor: reais(renda.valor) })
  return {
    itens, avisos, liquido: reais(bruto - previdencia - renda.valor),
    valores: { tabela: t.nome, dependentes: e.dependentes, feriadosLocais: e.feriadosLocais, comissaoCentavos: e.comissao, baseInss: reais(Math.min(bruto, t.inss[t.inss.length - 1][0])), baseIrrf: reais(renda.base), fgts: reais(Math.round(bruto * 0.08)), totalProventos: reais(bruto) },
  }
}
