// Padrão técnico das portas de correr Suprema e Gold, de 2 a 8 folhas, montado com os descontos medidos no W.Vetro.
// É base técnica compartilhada: vale para qualquer empresa. Entra na fila "Validar tipologias" e só vai para o orçamento depois da validação.
// Conferido em scripts/test-portas-correr-2a8.cjs contra os orçamentos de referência.
import type { AcessorioFormulaCorte, VidroFormulaCorte } from '@/lib/engenhariaFormulasCorte'
import type { CondicaoFormula, PecaFormula } from '@/lib/formulasCorteEngine'
import type { ReceitaFila } from '@/lib/validacaoTipologias'

export type LinhaCorrer = 'suprema' | 'gold'
type Quando = Record<string, string[]>
type Passo = { quando: Quando; soma: number }
type Formula = { formula: string; condicoes?: CondicaoFormula[] }
const COM_CM = ['cm200', 'cm060'], ARREMATE = ['face_interna', 'arremate_face_interna_reto']
const FIXA_MOVEL = ['fixa_movel_esquerda', 'fixa_movel_direita'], EM_FILA = ['todas_moveis', ...FIXA_MOVEL]
export const CENTRAIS = ['abertura_central_lateral', 'abertura_central_fixas']
const r2 = (v: number) => Math.round(v * 100) / 100
const sinal = (v: number) => v === 0 ? '' : v > 0 ? ` + ${r2(v)}` : ` - ${r2(-v)}`

/** Todas as combinações de condições, da mais simples para a mais específica (no motor vale a última que bater). Descarta as impossíveis. */
function combinar(base: number, passos: Passo[], escrever: (v: number) => string): Formula {
  const usados = passos.filter(a => a.soma), saida: (CondicaoFormula & { n: number })[] = []
  for (let i = 1; i < 2 ** usados.length; i++) {
    const c = usados.filter((_, b) => i & (1 << b)), quando: Quando = {}
    let possivel = true
    for (const x of c) for (const [chave, v] of Object.entries(x.quando)) {
      const junto = quando[chave] ? quando[chave].filter(o => v.includes(o)) : v
      if (!junto.length) possivel = false
      quando[chave] = junto
    }
    if (possivel) saida.push({ n: c.length, quando, formula: escrever(base + c.reduce((s, x) => s + x.soma, 0)) })
  }
  saida.sort((a, b) => a.n - b.n)
  return { formula: escrever(base), ...(saida.length ? { condicoes: saida.map(({ quando, formula }) => ({ quando, formula })) } : {}) }
}
const cmL = { quando: { perfil_contramarco: COM_CM }, soma: -24 }, cmH = { quando: { perfil_contramarco: COM_CM }, soma: -12 }
const h = (desconto: number, ...outros: Passo[]) => combinar(4 - desconto, [cmH, ...outros], v => `HF${sinal(v)}`)
const l = (desconto: number) => combinar(4 - desconto, [cmL], v => `LF${sinal(v)}`)

type Tabela = { k: Record<number, number>; kCentral: Record<number, number>; marco: Record<number, [string, string]>; altura: Record<number, number[]>; alturaCentral: number[] }
const SUPREMA: Tabela = {
  // desconto da soma das travessas (largura do vão menos todas as travessas); central = duas metades que se encontram no meio
  k: { 2: 163, 3: 180.4, 4: 202.8, 5: 220.6, 6: 239.6 }, kCentral: { 4: 292.68, 6: 329.52, 8: 366.28 },
  marco: { 2: ['SU001', 'SU007'], 3: ['SU010', 'SU012'], 4: ['SU121', 'SU123'], 5: ['SU605', 'SU607'] },
  altura: {}, alturaCentral: [34, 185, 167],
}
const GOLD: Tabela = {
  k: { 2: 183, 3: 211, 4: 237, 5: 266, 6: 293 }, kCentral: { 4: 321, 6: 377, 8: 433 },
  marco: { 2: ['LG044', 'LG002'], 3: ['LG062', 'LG158'], 4: ['LG070', 'LG072'], 5: ['PR-32.601', 'PR-32.603'] },
  altura: { 2: [36, 193, 169, 18], 3: [36, 193, 169, 18], 4: [37, 194, 170, 18], 5: [36, 193, 169, 19], 6: [43, 200, 176, 32] }, alturaCentral: [37, 194, 170, 18],
}

/** Devolve null quando ainda não existe desconto medido para essa quantidade de folhas. */
export function receitaPortaCorrer(linha: LinhaCorrer, n: number): ReceitaFila | null {
  const suprema = linha === 'suprema', T = suprema ? SUPREMA : GOLD
  const emFila = !!T.k[n], central = !!T.kCentral[n], montagens = [...(emFila ? EM_FILA : []), ...(central ? CENTRAIS : [])]
  if (!montagens.length) return null
  const soFila: Quando | null = central ? { montagem: EM_FILA } : null, soCentral: Quando | null = emFila ? { montagem: CENTRAIS } : null
  const ativa = <T extends object>(peca: T, ...cond: (Quando | null)[]): T => { const c: Quando = Object.assign({}, ...cond.filter(Boolean)); return Object.keys(c).length ? { ...peca, condicao_ativa: c } : peca }
  const pecas: PecaFormula[] = [], acessorios: AcessorioFormulaCorte[] = []
  const p = (eixo: 'L' | 'H', codigo: string | Pick<PecaFormula, 'grupo' | 'mapa_codigo' | 'variaveis_chave'>, descricao: string, quantidade: number, formulas: Partial<PecaFormula>, ...cond: (Quando | null)[]) => void pecas.push(ativa({ eixo, ...(typeof codigo === 'string' ? { codigo } : codigo), descricao, quantidade, ...formulas }, ...cond))
  const a = (codigo: string, descricao: string, formula: string | number, extra: Partial<AcessorioFormulaCorte> = {}, ...cond: (Quando | null)[]) => void acessorios.push(ativa({ codigo, status: 'em_validacao' as const, descricao, formula_quantidade: String(formula), ...extra }, ...cond))

  for (const [cm, chave] of [['CM200', 'cm200'], ['CM060', 'cm060']]) {
    p('L', cm, 'Contramarco horizontal', 1, { formula: 'Largura - 48' }, { perfil_contramarco: [chave] })
    p('H', cm, 'Contramarco vertical', 2, { formula: 'Altura - 24' }, { perfil_contramarco: [chave] })
  }
  p('L', 'MP347', 'Arremate interno horizontal', 1, l(-44), { arremate: ARREMATE })
  p('H', 'MP347', 'Arremate interno vertical', 2, h(-22), { arremate: ARREMATE })

  const baseL = suprema ? 30 : 32, marcos = (planos: number, mata: [string, number], cond: Quando | null) => {
    const [sup, lat] = T.marco[planos]
    p('L', sup, `Marco superior de ${planos} planos`, 1, l(baseL), cond)
    p('H', lat, `Marco lateral de ${planos} planos`, 2, h(4), cond)
    p('H', mata[0], 'Mata-junta do marco', 2, h(mata[1]), cond)
  }
  if (emFila) {
    if (n === 6 && suprema) {
      p('L', 'SU018', 'Travessa superior de 3 planos (duas para 6)', 2, l(30), soFila)
      p('L', 'SU271', 'Trilho individual', 6, l(30), soFila)
      p('H', 'SU012', 'Marco lateral de 3 planos (dois por lado)', 4, h(4), soFila)
      p('H', 'SU291', 'Mata-junta do marco', 2, h(21), soFila)
    } else if (n === 6) {
      p('L', 'LG158', 'Marco superior de 3 planos (dois para 6)', 2, l(32), soFila)
      p('L', 'LG061', 'Trilho individual', 6, l(32), soFila)
      p('H', 'LG158', 'Marco lateral de 3 planos (dois por lado)', 4, h(4), soFila)
      p('H', 'LG028', 'Mata-junta do marco', 2, h(32), soFila)
    } else marcos(n, suprema ? ['SU008', 17] : ['LG028', T.altura[n][3]], soFila)
    p('L', 'TMC', 'Trilho macarrão embutido', n, l(baseL), soFila)
  }
  if (central) {
    marcos(n / 2, suprema ? ['SU291', n === 6 ? 21 : 17] : ['LG028', 18], soCentral)
    p('L', 'TMC', 'Trilho macarrão embutido', n / 2, l(baseL), { montagem: ['abertura_central_lateral'] })
    p('L', 'TMC', 'Trilho macarrão embutido', n / 2 - 1, l(baseL), { montagem: ['abertura_central_fixas'] })
  }

  // Largura das travessas: um desconto total dividido pelas folhas.
  const pares = n - 1, k = emFila ? T.k[n] : T.kCentral[n]
  const passos: Passo[] = [cmL]
  if (emFila && central) passos.push({ quando: { montagem: CENTRAIS }, soma: k - T.kCentral[n] })
  if (suprema) passos.push({ quando: { montante_lateral_movel: ['comum_sem_reforco'] }, soma: 24.4 })
  const LARGO = ['largo_sem_reforco', 'largo_reforco_interno', 'largo_reforco_externo', 'largo_reforco_interno_externo']
  // 65 mm em 3 encontros (medido na porta de 4 folhas em 21/12/2026).
  const porEncontro = 65 / 3
  if (suprema && emFila) passos.push({ quando: { montante_mao_amigo: LARGO, ...(central ? { montagem: EM_FILA } : {}) }, soma: -porEncontro * pares })
  if (suprema && central) passos.push({ quando: { montante_mao_amigo: LARGO, montagem: CENTRAIS }, soma: -porEncontro * (n - 2) })
  const larguras = (desconto: number) => combinar(4 - k - desconto * n, passos, v => `(LF${sinal(v)}) / ${n}`)
  const travessa = { ...larguras(0), arredondamento: 'truncar' as const }
  if (suprema) {
    p('L', 'SU053', 'Travessa superior da folha', n, travessa)
    p('L', { grupo: 'travessa_inferior', mapa_codigo: { '': 'SU225', perfil_su225: 'SU225', perfil_su246: 'SU246' }, variaveis_chave: ['largura_inferior_folha'] }, 'Travessa inferior da folha', n, travessa)
  } else {
    p('L', 'LG006', 'Travessa superior da folha', n, travessa)
    p('L', 'LG007', 'Travessa inferior da folha', n, travessa)
  }

  // Alturas. Na Gold, 6 folhas em fila tem o marco mais alto que a central.
  const [hf, hb, hv] = suprema ? [34, 185, 167] : emFila ? T.altura[n] : T.alturaCentral
  const troca = (i: number): Passo[] => !suprema && emFila && central ? [{ quando: { montagem: CENTRAIS }, soma: [hf, hb, hv][i] - T.alturaCentral[i] }] : []
  const alto = h(hf, ...troca(0)), lat = 'montante_lateral_movel', mao = 'montante_mao_amigo'
  const mapaLat: Record<string, string> = suprema
    ? { '': 'SU280', comum_sem_reforco: 'SU039', largo_sem_reforco: 'SU245', largo_reforco_aba: 'SU280', largo_reforco_aba_dupla: 'SU280D' }
    : { '': 'LG017', largo_sem_reforco: 'LG050', largo_reforco_aba: 'LG017', largo_reforco_aba_dupla: 'LG201' }
  const interna: Record<string, string> = suprema
    ? { '': 'SU040', comum_sem_reforco: 'SU040', comum_reforco_externo: 'SU040', comum_reforco_interno: 'SU047', comum_reforco_interno_externo: 'SU047', largo_sem_reforco: 'SU243', largo_reforco_externo: 'SU243', largo_reforco_interno: 'SU289', largo_reforco_interno_externo: 'SU289' }
    : { '': 'LG048', comum_sem_reforco: 'LG048', comum_reforco_externo: 'LG048', comum_reforco_interno: 'LG021', comum_reforco_interno_externo: 'LG018' }
  const externa: Record<string, string> = suprema
    ? { '': 'SU041', comum_sem_reforco: 'SU041', comum_reforco_interno: 'SU041', comum_reforco_externo: 'SU049', comum_reforco_interno_externo: 'SU049', largo_sem_reforco: 'SU242', largo_reforco_interno: 'SU242', largo_reforco_externo: 'SU290', largo_reforco_interno_externo: 'SU290' }
    : { '': 'LG049', comum_sem_reforco: 'LG049', comum_reforco_interno: 'LG049', comum_reforco_externo: 'LG052', comum_reforco_interno_externo: 'LG052' }
  const lateral = { grupo: 'montante_lateral', mapa_codigo: mapaLat, variaveis_chave: [lat] }
  if (emFila) p('H', lateral, 'Montante lateral da folha', 2, alto, soFila)
  if (central) {
    if (suprema) {
      p('H', lateral, 'Montante central da folha', 2, alto, soCentral)
      p('H', 'SU291', 'Mata-junta central', 1, alto, soCentral)
    } else {
      p('H', lateral, 'Montante central da folha', 1, alto, soCentral)
      p('H', 'LG020', 'Montante central com mata-junta', 1, alto, soCentral)
    }
    p('H', lateral, 'Montante lateral da folha', 2, alto, { montagem: ['abertura_central_lateral'] })
    p('H', suprema ? 'SU245' : 'LG050', 'Montante lateral da folha fixa', 2, alto, { montagem: ['abertura_central_fixas'] })
  }
  const maos = (q: number, cond: Quando | null) => {
    p('H', { grupo: 'mao_amiga_interna', mapa_codigo: interna, variaveis_chave: [mao] }, 'Mão de amigo interna', q, alto, cond)
    p('H', { grupo: 'mao_amiga_externa', mapa_codigo: externa, variaveis_chave: [mao] }, 'Mão de amigo externa', q, alto, cond)
  }
  if (emFila) maos(pares, soFila)
  if (central) maos(n - 2, soCentral)
  const su246 = { quando: { largura_inferior_folha: ['perfil_su246'] }, soma: suprema ? 35 : 0 }
  p('L', suprema ? 'SU102' : 'BG057', 'Baguete horizontal', 2 * n, travessa)
  p('H', suprema ? 'SU102' : 'BG057', 'Baguete vertical', 2 * n, h(hb, su246, ...troca(1)))
  if (suprema && n >= 6) {
    p('H', 'SU107', 'Vedação do montante, 21 mm', 4 * (n === 6 ? 5 : 6), { formula: '21' }, n === 6 ? soFila : null)
    p('H', 'SU107', 'Vedação do montante, 32 mm', n === 6 ? 4 : 8, { formula: '32' }, n === 6 ? soFila : null)
  }
  const vl = larguras(6), piso = (f: string) => f.replace(/^\((.*)\) \/ (\d)$/, 'FLOOR(($1) / $2)'), vh = h(hv, su246, ...troca(2))
  const vidro: VidroFormulaCorte = { quantidade: n, formula_largura: piso(vl.formula), condicoes_largura: (vl.condicoes || []).map(c => ({ ...c, formula: piso(c.formula) })), formula_altura: vh.formula, condicoes_altura: vh.condicoes || [] }

  // Acessórios
  const fix = 'CEIL(Largura / 500) + 2 * CEIL(Altura / 500)', mata = '2 * (CEIL(Altura / 500) + 1)'
  const semFech = { condicao_inativa: { fechadura: ['nao'] } }
  type Valor = string | number
  type Valores = [Valor, Valor, Valor, { fixaMovel?: number }?]
  const porMontagem = (fila: Valor, lateralQ: Valor, fixas: Valor, extra: { fixaMovel?: number } = {}) => {
    const regras: CondicaoFormula[] = []
    if (emFila && central) regras.push({ quando: { montagem: ['abertura_central_lateral'] }, formula: String(lateralQ) })
    if (central) regras.push({ quando: { montagem: ['abertura_central_fixas'] }, formula: String(fixas) })
    if (emFila && extra.fixaMovel !== undefined) regras.push({ quando: { montagem: FIXA_MOVEL }, formula: String(extra.fixaMovel) })
    return { formula: emFila ? fila : lateralQ, extra: regras.length ? { condicoes: regras } : {} }
  }
  const q = (codigo: string, descricao: string, valores: Valores, extra: Partial<AcessorioFormulaCorte> = {}, ...cond: (Quando | null)[]) => { const r = porMontagem(...valores); a(codigo, descricao, r.formula, { ...r.extra, ...extra }, ...cond) }
  const menos24 = (f: string) => ({ condicoes: [{ quando: { perfil_contramarco: COM_CM }, formula: f }] })
  const moveisFM = 2 * Math.floor(n / 2), cen = n - 2, planos = n / 2
  const reforcoExt = { montante_mao_amigo: ['comum_reforco_externo', 'comum_reforco_interno_externo', 'largo_reforco_externo', 'largo_reforco_interno_externo'] }
  if (suprema) {
    // 5 e 6 folhas em fila não trazem a vedação superior nos orçamentos do W.Vetro.
    if (central) q('NYL335', 'Vedação superior', [pares, 2 * (planos - 1), 2 * (planos - 1)], {}, n === 6 ? soCentral : null)
    else if (n < 5) a('NYL335', 'Vedação superior', pares)
    a('NYL332', 'Guia deslizante com placa', 4 * n)
    if (n > 2) q('NYL414', 'Batedeira BAT-FLEX', [4 * pares, 2 * cen, 2 * cen])
    q('FRA820', 'Fechadura bico de papagaio', [2, 3, 1, { fixaMovel: 1 }], semFech)
    q('CON409', 'Contrafecho lateral', [2, 3, 1, { fixaMovel: 1 }], semFech)
    q('RPCS100', 'Roldana 100 kg', [2 * n, 2 * n, 2 * cen, { fixaMovel: moveisFM }], { condicao_inativa: { roldana: ['200kg'] } })
    q('RPCS200', 'Roldana dupla 200 kg', [2 * n, 2 * n, 2 * cen, { fixaMovel: moveisFM }], {}, { roldana: ['200kg'] })
    q('FIT206', 'Fita 5 x 6 mm', [`montante_lateral * ${pares} / 1000`, `montante_lateral * ${cen} / 1000`, `montante_lateral * ${cen} / 1000`])
    q('FIT246', 'Fita 7,6 x 6 mm', ['montante_lateral * 4 / 1000', 'montante_lateral * 6 / 1000', 'montante_lateral * 6 / 1000'])
    a('FIT212', 'Fita 5 x 8 mm', 'Largura * 4 / 1000', menos24('(Largura - 24) * 4 / 1000'))
    a('GUA171', 'Guarnição espuma 11 x 3,2 mm', `travessa_inferior * ${2 * n} / 1000`)
    a('GUA258', 'Guarnição espuma 11 x 4,8 mm', `montante_lateral * ${2 * n} / 1000`)
    a('GUA259', 'Guarnição cunha do vidro', 'GUA258 + GUA171')
    const marcoPar = n === 6 ? 8 : n === 2 ? 8 : 2 * n
    q('PAR435', 'Parafuso de marco e montagem das folhas', [marcoPar + 6 * n, n + 6 * n, n + 6 * n])
    q('NYL042', 'Botão tampa-furo', [n === 2 ? 12 : n >= 5 ? 6 * n : 4 * n, 4 * n, 4 * n])
    if (central) {
      a('PAR1013', 'Parafuso da mata-junta central', 'CEIL(Altura / 500) + 1', { condicoes: [{ quando: { montagem: ['abertura_central_fixas'] }, formula: '3 * (CEIL(Altura / 500) + 1)' }] }, soCentral)
    }
    a('PAR1023', 'Parafuso mata-junta', mata)
    q('NYL357', 'Tampa da mão de amigo com reforço externo', [2 * pares, 2 * cen, 2 * cen], {}, reforcoExt)
    q('NYL357', 'Tampa da mão de amigo com reforço interno', [2 * pares, 2 * cen, 2 * cen], {}, { montante_mao_amigo: ['comum_reforco_interno_externo', 'comum_reforco_interno', 'largo_reforco_interno', 'largo_reforco_interno_externo'] })
  } else {
    if (central) q('CON381', 'Vedação superior', [pares, n === 4 ? 2 : 4, n === 4 ? 2 : 4], {}, n === 6 ? soCentral : null)
    else if (n < 5) a('CON381', 'Vedação superior', pares)
    a('NYL396', 'Guia limitador superior', 4 * n)
    a('CAL929', 'Calço de vedação do montante', 4 * n)
    q('NYL398', 'Batedeira da folha', [4 * pares, 2 * cen, 2 * cen])
    q('RPCG100', 'Roldana 100 kg', [2 * n, 2 * n, 2 * cen, { fixaMovel: moveisFM }], { condicao_inativa: { roldana: ['200kg'] } })
    q('RPCG200', 'Roldana 200 kg', [2 * n, 2 * n, 2 * cen, { fixaMovel: moveisFM }], {}, { roldana: ['200kg'] })
    q('FRA823', 'Fechadura bico de papagaio', [2, 3, 1, { fixaMovel: 1 }], semFech)
    const lados = [...(emFila ? EM_FILA : []), 'abertura_central_lateral']
    a('CON382', 'Contratesta lateral da fechadura', 2, semFech, central ? { montagem: lados } : null)
    if (central) { a('CON384', 'Contratesta central da fechadura', 1, semFech, soCentral); a('SUP622', 'Trava da folha fixa', mata, {}, { montagem: ['abertura_central_fixas'] }) }
    const M = 'montante_lateral', fita = (pr: number) => `${M} * ${pr} / 1000`, tub = ['comum_reforco_interno_externo']
    const seq = 2 * n + 2, ce = 2 * n + 1
    a('FIT206', 'Fita 5 x 6 mm', fita(emFila ? seq : ce), { condicoes: [
      ...(emFila && central ? [{ quando: { montagem: CENTRAIS }, formula: fita(ce) }] : []),
      { quando: { montante_mao_amigo: tub, ...(central ? { montagem: emFila ? EM_FILA : CENTRAIS } : {}) }, formula: fita(emFila ? seq - pares : ce - cen) },
      ...(emFila && central ? [{ quando: { montante_mao_amigo: tub, montagem: CENTRAIS }, formula: fita(ce - cen) }] : []),
    ] })
    if (n === 4 || n === 5) a('FIT223', 'Fita de vedação 7 x 8 mm', `LG006 * ${4 * n} / 1000`)
    else a('FIT223', 'Fita de vedação 7 x 8 mm', 'Largura * 4 / 1000', menos24('(Largura - 24) * 4 / 1000'))
    a('GUA304', 'Guarnição espuma 14 x 6,4', `${M} * ${2 * n} / 1000`)
    a('GUA306', 'Guarnição espuma 14 x 4,8', `LG006 * ${2 * n} / 1000`)
    a('GUA259', 'Guarnição cunha do vidro', 'GUA304 + GUA306')
    q('GUA309', 'Guarnição do engate', [`${M} * ${pares} / 1000`, `${M} * ${cen} / 1000`, `${M} * ${cen} / 1000`], {}, { montante_mao_amigo: tub })
    const m = ({ 2: 4, 3: 6, 4: 6, 5: 10, 6: 0 } as Record<number, number>)[n] ?? 6, mc = n === 4 ? 4 : 6
    q('PAR435', 'Parafuso de marco e montagem das folhas', [m + 6 * n, mc + 6 * n, mc + 6 * n])
    if (n === 6) a('PAR1024', 'Parafuso do trilho individual', '6 * CEIL(Largura / 500)', {}, soFila)
    q('NYL042', 'Botão tampa-furo', [n >= 5 ? 6 * n : 4 * n, 4 * n, 4 * n])
    a('PAR1031', 'Parafuso mata-junta', mata)
    for (const [cod, nome, vals] of ([['NYL399', 'Tampa do montante LG052', ['comum_reforco_externo', 'comum_reforco_interno_externo']], ['NYL400', 'Tampa do montante LG021', ['comum_reforco_interno']], ['NYL401', 'Tampa do montante LG018', tub]] as [string, string, string[]][]))
      q(cod, nome, [2 * pares, 2 * cen, 2 * cen], {}, { montante_mao_amigo: vals })
  }
  a('NYL190', 'Botão de fixação do arremate', fix, {}, { arremate: ARREMATE })
  a('PAR1025', 'Parafuso do arremate', fix, {}, { arremate: ARREMATE })
  a('CHU838', 'Chumbador de alumínio multiuso', fix, {}, { perfil_contramarco: COM_CM })
  a('NYL-10002', 'Conexão de nylon para contramarco CM200', 2, {}, { perfil_contramarco: ['cm200'], montagem_contramarco: ['conector_plastico'] })
  a('NYL-10005', 'Conexão de nylon para contramarco CM060', 2, {}, { perfil_contramarco: ['cm060'], montagem_contramarco: ['conector_plastico'] })
  a('PAR1037', 'Parafuso de fixação', fix, { condicao_inativa: { perfil_contramarco: COM_CM } })
  a('BUC755', 'Bucha S-8', fix, { condicao_inativa: { perfil_contramarco: COM_CM } })
  a('SIL-PU', 'Silicone PU', '(Largura * 2 + Altura * 2) / 6000', menos24('((Largura - 24) * 2 + (Altura - 24) * 2) / 6000'))
  return { variaveis: [{ chave: 'montagem', label: 'Montagem', opcoes: montagens }], pecas, vidro, acessorios }
}

