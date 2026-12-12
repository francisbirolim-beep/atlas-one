/** Motor parametrizável de comissões de vendedores (sem regras embutidas).
 * Nada aqui inventa faixas, base ou gatilho: tudo vem da política cadastrada pelo gestor
 * e só política 'aprovada' calcula valor. Valores em centavos (inteiros) e percentuais em bps (1% = 100).
 * Não cria lançamento, aprovação nem pagamento: apenas calcula e compara com o já apurado.
 */
export type BaseComissao = 'valor_venda' | 'margem' | 'valor_recebido'
export type ModoFaixa = 'faixa_total' | 'marginal'
export type Faixa = { deCentavos: number; ateCentavos: number | null; bps: number }
export type PoliticaComissao = {
  id: string; empresaId: string; beneficiarioId: string; inicio: string; fim: string | null
  estado: 'rascunho' | 'aprovada' | 'encerrada'
  base: BaseComissao; gatilho: 'venda' | 'recebimento'; modo: ModoFaixa; faixas: Faixa[]
}
export type ItemApuracao = { vendaId: string; vendedorId: string; baseCentavos: number; estado: 'ativo' | 'cancelado' | 'estornado' }
export type EstadoApuracao = 'calculada' | 'sem_politica' | 'politica_rascunho' | 'politica_conflitante' | 'faixas_invalidas'

const dia = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s).toISOString().slice(0, 10) === s
const cent = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

export function validarFaixas(f: Faixa[]): string | null {
  if (!Array.isArray(f) || !f.length) return 'Informe ao menos uma faixa.'
  if (f[0].deCentavos !== 0) return 'A primeira faixa deve começar em zero.'
  for (let i = 0; i < f.length; i++) {
    const x = f[i]
    if (!cent(x.deCentavos) || !Number.isInteger(x.bps) || x.bps < 0 || x.bps > 10000) return 'Faixa com valor ou percentual inválido.'
    const ultima = i === f.length - 1
    if (ultima ? x.ateCentavos !== null : !cent(x.ateCentavos) || x.ateCentavos! <= x.deCentavos) return ultima ? 'A última faixa deve ser aberta (sem teto).' : 'Faixa com teto inválido.'
    if (!ultima && f[i + 1].deCentavos !== x.ateCentavos) return 'Faixas devem ser contínuas, sem lacunas nem sobreposição.'
  }
  return null
}

const arred = (num: bigint, den: bigint) => Number((num + den / BigInt(2)) / den)

/** Comissão sobre o total de base do mês, conforme faixas e modo da política. */
export function comissaoPorFaixas(totalCentavos: number, faixas: Faixa[], modo: ModoFaixa): number {
  const err = validarFaixas(faixas); if (err) throw Error(err)
  if (!cent(totalCentavos)) throw Error('Total inválido.')
  const T = BigInt(totalCentavos)
  if (modo === 'faixa_total') {
    const f = faixas.find(x => totalCentavos >= x.deCentavos && (x.ateCentavos === null || totalCentavos < x.ateCentavos))!
    return arred(T * BigInt(f.bps), BigInt(10000))
  }
  let soma = BigInt(0) // soma antes de arredondar, evita acumular erro por faixa
  for (const f of faixas) {
    if (totalCentavos <= f.deCentavos) break
    const topo = f.ateCentavos === null ? T : (T < BigInt(f.ateCentavos) ? T : BigInt(f.ateCentavos))
    soma += (topo - BigInt(f.deCentavos)) * BigInt(f.bps)
  }
  return arred(soma, BigInt(10000))
}

/** Política vigente na data (início inclusive, fim exclusivo). Só 'aprovada' vale; rascunho nunca calcula. */
export function selecionarPolitica(politicas: PoliticaComissao[], empresaId: string, beneficiarioId: string, data: string) {
  if (!dia(data)) throw Error('Data inválida.')
  const doBenef = politicas.filter(p => p.empresaId === empresaId && p.beneficiarioId === beneficiarioId && dia(p.inicio) && p.inicio <= data && (!p.fim || data < p.fim))
  const aprovadas = doBenef.filter(p => p.estado === 'aprovada')
  if (aprovadas.length > 1) return { estado: 'politica_conflitante' as const, politica: null }
  if (aprovadas.length === 1) return { estado: 'ok' as const, politica: aprovadas[0] }
  return { estado: doBenef.some(p => p.estado === 'rascunho') ? 'politica_rascunho' as const : 'sem_politica' as const, politica: null }
}

/** Apuração de um vendedor numa competência (AAAA-MM). Cancelados/estornados saem da base. */
export function apurarCompetencia(politicas: PoliticaComissao[], empresaId: string, vendedorId: string, competencia: string, itens: ItemApuracao[]) {
  if (!/^\d{4}-\d{2}$/.test(competencia) || !dia(competencia + '-01')) throw Error('Competência inválida.')
  const vistos = new Map<string, ItemApuracao>(); let total = 0
  for (const i of itens) {
    if (i.vendedorId !== vendedorId) continue
    if (!i.vendaId || !cent(i.baseCentavos)) throw Error('Item de apuração inválido.')
    const a = vistos.get(i.vendaId)
    if (a) { if (a.baseCentavos !== i.baseCentavos || a.estado !== i.estado) throw Error('Venda duplicada com dados conflitantes.'); continue }
    vistos.set(i.vendaId, i)
    if (i.estado === 'ativo') { total += i.baseCentavos; if (!Number.isSafeInteger(total)) throw Error('Total fora do limite seguro.') }
  }
  const sel = selecionarPolitica(politicas, empresaId, vendedorId, competencia + '-01')
  const base = { competencia, vendedorId, baseTotalCentavos: total, vendas: vistos.size }
  if (!sel.politica) return { ...base, estado: sel.estado as EstadoApuracao, politicaId: null, comissaoCentavos: null }
  if (validarFaixas(sel.politica.faixas)) return { ...base, estado: 'faixas_invalidas' as const, politicaId: sel.politica.id, comissaoCentavos: null }
  return { ...base, estado: 'calculada' as const, politicaId: sel.politica.id, comissaoCentavos: comissaoPorFaixas(total, sel.politica.faixas, sel.politica.modo) }
}

/** Diferença entre o novo cálculo e o que já foi apurado/pago: base de ajuste ou estorno, nunca duplicidade. */
export function ajusteSobreApurado(jaApuradoCentavos: number, novoCentavos: number) {
  const d = novoCentavos - jaApuradoCentavos
  return { deltaCentavos: d, tipo: d === 0 ? 'nenhum' as const : d > 0 ? 'complemento' as const : 'estorno' as const }
}
