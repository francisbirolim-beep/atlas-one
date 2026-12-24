// Motor tributário do Atlas One: ESTIMATIVA gerencial. Não substitui o contador, não gera guias
// e não recomenda troca de regime. Todas as alíquotas ficam em Premissas (editáveis, com vigência).
export type Atividade = 'industria' | 'comercio' | 'servico'
export type Anexo = 'I' | 'II' | 'III' | 'IV' | 'V'
export type Premissas = {
  ano: number              // ano-base da simulação (>=2027 usa CBS/IBS no lugar de PIS/Cofins)
  atividade: Atividade
  anexo: Anexo             // anexo do Simples (III/V: o motor aplica o Fator R quando 'servico')
  rbt12: number            // receita bruta dos últimos 12 meses (R$)
  folha12: number          // folha de salários dos últimos 12 meses (R$) p/ Fator R
  folhaMes: number         // salários do mês (R$), sem pró-labore
  proLaboreMes: number
  ratPct: number           // RAT x FAP (%)
  terceirosPct: number     // terceiros / Sistema S (%)
  inssPatronalPct: number  // 20%
  icmsPct: number          // alíquota ICMS média nas vendas (indústria/comércio)
  issPct: number           // ISS (serviços)
  creditoComprasPct: number// % das compras que dão crédito (fornecedores regulares)
  presuncaoIrpjPct: number // 8 (indústria/comércio) ou 32 (serviço)
  presuncaoCsllPct: number // 12 ou 32
  cbsPct: number           // cobrança em 2027: 10,4 (referência de 10,5 da Resolução do Senado 61/2026, menos 0,1)
  ibsPct: number           // referência 2027: 0,1
  pisCofinsPresumidoPct: number // 3,65 (cumulativo)
  pisCofinsRealPct: number // 9,25 (não cumulativo)
  avisoWhatsapp: number    // 1 = enviar o resumo diário ao WhatsApp do Master (opt-in)
  regimeAtual: 'simples' | 'hibrido' | 'presumido' | 'real'
  beneficiosMes: number    // vale-transporte, alimentação, plano etc. (R$ no mês)
  folhaNasDespesas: number // 1 = salários, FGTS e benefícios já estão nas despesas do DRE
  contadorSimplesMes: number
  contadorPresumidoMes: number
  contadorRealMes: number
  parcelaPisCofinsNoDas: number // fração da alíquota efetiva do DAS que é PIS/Cofins (aprox., a confirmar)
}
export type Dre = { receita: number; cmv: number; despesasOp: number; despesasFin: number; tributosPagos: number }
export type Retorno = { cbs: number; ibs: number; creditoCbs: number; creditoIbs: number; fonte: 'RFB' | 'tabela própria' }
export type Resultado = {
  regime: string; tributosReceita: number; irpjCsll: number; encargosFolha: number; total: number; cargaPct: number
  detalhe: Record<string, number>; observacoes: string[]
}

export const PREMISSAS_PADRAO: Premissas = {
  ano: 2027, atividade: 'industria', anexo: 'II', rbt12: 0, folha12: 0, folhaMes: 0, proLaboreMes: 0,
  ratPct: 3, terceirosPct: 5.8, inssPatronalPct: 20, icmsPct: 18, issPct: 3, creditoComprasPct: 100,
  presuncaoIrpjPct: 8, presuncaoCsllPct: 12, cbsPct: 10.4, ibsPct: 0.1,
  pisCofinsPresumidoPct: 3.65, pisCofinsRealPct: 9.25, parcelaPisCofinsNoDas: 0.15, avisoWhatsapp: 0,
  regimeAtual: 'simples', beneficiosMes: 0, folhaNasDespesas: 0, contadorSimplesMes: 0, contadorPresumidoMes: 0, contadorRealMes: 0
}

// Simples Nacional — LC 123/2006 (anexos vigentes): [limite RBT12, alíquota nominal %, parcela a deduzir]
const FAIXAS: Record<Anexo, [number, number, number][]> = {
  I: [[180000, 4, 0], [360000, 7.3, 5940], [720000, 9.5, 13860], [1800000, 10.7, 22500], [3600000, 14.3, 87300], [4800000, 19, 378000]],
  II: [[180000, 4.5, 0], [360000, 7.8, 5940], [720000, 10, 13860], [1800000, 11.2, 22500], [3600000, 14.7, 85500], [4800000, 30, 720000]],
  III: [[180000, 6, 0], [360000, 11.2, 9360], [720000, 13.5, 17640], [1800000, 16, 35640], [3600000, 21, 125640], [4800000, 33, 648000]],
  IV: [[180000, 4.5, 0], [360000, 9, 8100], [720000, 10.2, 12420], [1800000, 14, 39780], [3600000, 22, 183780], [4800000, 33, 828000]],
  V: [[180000, 15.5, 0], [360000, 18, 4500], [720000, 19.5, 9900], [1800000, 20.5, 17100], [3600000, 23, 62100], [4800000, 30.5, 540000]]
}
const r2 = (v: number) => Math.round((Number.isFinite(v) ? v : 0) * 100) / 100
const pos = (v: number) => (v > 0 ? v : 0)

export function anexoEfetivo(p: Premissas): Anexo {
  if (p.atividade !== 'servico') return p.anexo
  const fatorR = p.rbt12 > 0 ? p.folha12 / p.rbt12 : 0
  return fatorR >= 0.28 ? 'III' : 'V'
}
export function aliquotaEfetivaSimples(rbt12: number, anexo: Anexo): number {
  if (rbt12 <= 0) return FAIXAS[anexo][0][1] / 100
  const f = FAIXAS[anexo].find(x => rbt12 <= x[0]) || FAIXAS[anexo][FAIXAS[anexo].length - 1]
  return Math.max(0, (rbt12 * f[1] / 100 - f[2]) / rbt12)
}
export const LIMITE_SIMPLES = 4800000

function encargosFolha(p: Premissas) {
  const base = p.folhaMes + p.proLaboreMes
  const inss = base * p.inssPatronalPct / 100, rat = p.folhaMes * p.ratPct / 100, terc = p.folhaMes * p.terceirosPct / 100
  return { inss: r2(inss), rat: r2(rat), terceiros: r2(terc), total: r2(inss + rat + terc) }
}
function irpj(base: number) { return pos(base) * 0.15 + pos(base - 20000) * 0.10 } // base mensal (adicional sobre R$ 20 mil/mês)
function cbsIbs(p: Premissas, receita: number, compras: number, rfb?: Retorno) {
  const debCbs = rfb ? rfb.cbs : receita * p.cbsPct / 100, debIbs = rfb ? rfb.ibs : receita * p.ibsPct / 100
  const crCbs = rfb ? rfb.creditoCbs : compras * p.creditoComprasPct / 100 * p.cbsPct / 100
  const crIbs = rfb ? rfb.creditoIbs : compras * p.creditoComprasPct / 100 * p.ibsPct / 100
  return { cbs: pos(debCbs - crCbs), ibs: pos(debIbs - crIbs) }
}
function icmsIss(p: Premissas, receita: number, compras: number) {
  if (p.atividade === 'servico') return { icms: 0, iss: receita * p.issPct / 100 }
  return { icms: pos(receita - compras * p.creditoComprasPct / 100) * p.icmsPct / 100, iss: 0 }
}

export function simplesNacional(p: Premissas, d: Dre, rfb?: Retorno): Resultado {
  const anexo = anexoEfetivo(p), ef = aliquotaEfetivaSimples(p.rbt12 || d.receita * 12, anexo)
  const das = d.receita * ef
  const ench = anexo === 'IV' ? encargosFolha(p).total : 0
  const obs = ['DAS = receita × alíquota efetiva (LC 123, Anexo ' + anexo + ').']
  if (p.atividade === 'servico') obs.push('Fator R aplicado: ' + (p.rbt12 > 0 ? (p.folha12 / p.rbt12 * 100).toFixed(1) : '0') + '% (≥ 28% → Anexo III).')
  if ((p.rbt12 || d.receita * 12) > LIMITE_SIMPLES) obs.push('ATENÇÃO: receita acima do limite de R$ 4,8 milhões do Simples.')
  return fecha('Simples Nacional (DAS)', das, 0, ench, d.receita, { das, aliquotaEfetivaPct: ef * 100 }, obs)
}

export function simplesHibrido(p: Premissas, d: Dre, rfb?: Retorno): Resultado {
  const anexo = anexoEfetivo(p), ef = aliquotaEfetivaSimples(p.rbt12 || d.receita * 12, anexo)
  const dasCheio = d.receita * ef, dasSem = dasCheio * (1 - p.parcelaPisCofinsNoDas)
  const compras = d.cmv, v = cbsIbs(p, d.receita, compras, rfb)
  const ench = anexo === 'IV' ? encargosFolha(p).total : 0
  const obs = ['DAS sem a parcela de PIS/Cofins (aproximação: ' + (p.parcelaPisCofinsNoDas * 100).toFixed(1) + '% do DAS, a confirmar com o contador) + CBS/IBS apurados fora do DAS.',
    'Créditos de CBS/IBS só existem sobre compras de fornecedores no regime regular (premissa: ' + p.creditoComprasPct + '%).', 'Fonte CBS/IBS: ' + (rfb?.fonte || 'tabela própria') + '.']
  if (p.ano < 2027) obs.push('Antes de 2027 o regime híbrido ainda não existe; valor ilustrativo.')
  return fecha('Simples híbrido (IBS/CBS fora do DAS)', dasSem + v.cbs + v.ibs, 0, ench, d.receita, { dasSemPisCofins: dasSem, cbs: v.cbs, ibs: v.ibs }, obs)
}

function tributosConsumo(p: Premissas, d: Dre, cumulativo: boolean, rfb?: Retorno): { total: number; det: Record<string, number> } {
  const { icms, iss } = icmsIss(p, d.receita, d.cmv)
  if (p.ano >= 2027) { const v = cbsIbs(p, d.receita, d.cmv, rfb); return { total: icms + iss + v.cbs + v.ibs, det: { icms, iss, cbs: v.cbs, ibs: v.ibs } } }
  const pc = cumulativo ? d.receita * p.pisCofinsPresumidoPct / 100 : pos(d.receita - d.cmv * p.creditoComprasPct / 100) * p.pisCofinsRealPct / 100
  return { total: icms + iss + pc, det: { icms, iss, pisCofins: pc } }
}

export function lucroPresumido(p: Premissas, d: Dre, rfb?: Retorno): Resultado {
  const t = tributosConsumo(p, d, true, rfb), e = encargosFolha(p)
  const baseIr = d.receita * p.presuncaoIrpjPct / 100, baseCs = d.receita * p.presuncaoCsllPct / 100
  const ir = irpj(baseIr), cs = baseCs * 0.09
  return fecha('Lucro Presumido', t.total, ir + cs, e.total, d.receita, { ...t.det, irpj: ir, csll: cs, inssPatronal: e.inss, rat: e.rat, terceiros: e.terceiros },
    ['IRPJ/CSLL sobre presunção de ' + p.presuncaoIrpjPct + '%/' + p.presuncaoCsllPct + '% da receita (mês; adicional de 10% acima de R$ 20 mil/mês de base).',
     p.ano >= 2027 ? 'CBS/IBS não cumulativos com créditos; PIS/Cofins extintos.' : 'PIS/Cofins cumulativos 3,65%.', 'IPI não incluído. Fonte CBS/IBS: ' + (rfb?.fonte || 'tabela própria') + '.'])
}

export function lucroReal(p: Premissas, d: Dre, rfb?: Retorno): Resultado {
  const t = tributosConsumo(p, d, false, rfb), e = encargosFolha(p)
  const lucro = d.receita - d.cmv - d.despesasOp - d.despesasFin - e.total
  const ir = irpj(lucro), cs = pos(lucro) * 0.09
  return fecha('Lucro Real', t.total, ir + cs, e.total, d.receita, { ...t.det, lucroAntesIr: lucro, irpj: ir, csll: cs, inssPatronal: e.inss, rat: e.rat, terceiros: e.terceiros },
    ['IRPJ/CSLL sobre o lucro contábil do DRE (mês), sem ajustes (LALUR), sem compensar prejuízos anteriores.', lucro < 0 ? 'Mês com prejuízo: IRPJ/CSLL zerados.' : 'Despesas do DRE consideradas 100% dedutíveis (a confirmar).',
     'Fonte CBS/IBS: ' + (rfb?.fonte || 'tabela própria') + '.'])
}

function fecha(regime: string, tributosReceita: number, irpjCsll: number, encargos: number, receita: number, detalhe: Record<string, number>, observacoes: string[]): Resultado {
  const total = tributosReceita + irpjCsll + encargos
  const det: Record<string, number> = {}
  for (const k of Object.keys(detalhe)) det[k] = r2(detalhe[k])
  return { regime, tributosReceita: r2(tributosReceita), irpjCsll: r2(irpjCsll), encargosFolha: r2(encargos), total: r2(total), cargaPct: receita > 0 ? r2(total / receita * 100) : 0, detalhe: det, observacoes }
}

export function compararRegimes(p: Premissas, d: Dre, rfb?: Retorno): Resultado[] {
  return [simplesNacional(p, d, rfb), simplesHibrido(p, d, rfb), lucroPresumido(p, d, rfb), lucroReal(p, d, rfb)]
}
export const AVISO_ESTIMATIVA = 'Estimativa gerencial: não substitui o contador, não gera guias, créditos ou recomendação de troca de regime. Confirme premissas e elegibilidade com o contador.'

// Fase 2: custo mensal de um colaborador por regime (CLT). Provisões: 13º (1/12) + férias com 1/3 (1/12 × 4/3).
export type CustoColaborador = { salario: number; provisoes: number; fgts: number; inssPatronal: number; rat: number; terceiros: number; totalSimples: number; totalRegular: number; diferenca: number; difPct: number }
export function custoColaborador(p: Premissas, salario: number): CustoColaborador {
  const prov = salario * (1 / 12 + (1 / 12) * (4 / 3)), base = salario + prov, fgts = base * 0.08
  const inss = base * p.inssPatronalPct / 100, rat = base * p.ratPct / 100, terc = base * p.terceirosPct / 100
  const totalSimples = base + fgts + (anexoEfetivo(p) === 'IV' ? inss + rat + terc : 0), totalRegular = base + fgts + inss + rat + terc
  return { salario: r2(salario), provisoes: r2(prov), fgts: r2(fgts), inssPatronal: r2(inss), rat: r2(rat), terceiros: r2(terc), totalSimples: r2(totalSimples), totalRegular: r2(totalRegular),
    diferenca: r2(totalRegular - totalSimples), difPct: totalSimples > 0 ? r2((totalRegular - totalSimples) / totalSimples * 100) : 0 }
}

// Início da cobrança da CBS e da nova alíquota do IBS (acordo homologado no STF em 21/12/2026). Antes disso valem PIS e Cofins.
export const INICIO_CBS = '2027-03'
export const anoRegra = (mes: string): number => (mes >= INICIO_CBS ? Number(mes.slice(0, 4)) : 2026)

// Empresa completa: o que sobra de lucro em cada regime depois de compras, despesas, pessoal, contador e impostos.
export type EmpresaCompleta = { regime: string; receita: number; compras: number; despesas: number; pessoal: number; encargosExtras: number; contador: number; impostos: number; lucro: number; margemPct: number }
export function empresaCompleta(p: Premissas, d: Dre, rfb?: Retorno): EmpresaCompleta[] {
  // Por mês: 12 salários + 13º + 1/3 de férias = 13,33 salários no ano. FGTS de 8% em qualquer regime.
  const folha = p.folhaMes * (12 + 1 + 1 / 3) / 12
  const pessoal = p.folhaNasDespesas === 1 ? 0 : folha * 1.08 + p.proLaboreMes + p.beneficiosMes
  const contador = [p.contadorSimplesMes, p.contadorSimplesMes, p.contadorPresumidoMes || p.contadorSimplesMes, p.contadorRealMes || p.contadorSimplesMes]
  return [simplesNacional, simplesHibrido, lucroPresumido, lucroReal].map((calcular, i) => {
    const r = calcular({ ...p, folhaMes: folha }, { ...d, despesasOp: d.despesasOp + pessoal + contador[i] }, rfb)
    const impostos = r.tributosReceita + r.irpjCsll, despesas = d.despesasOp + d.despesasFin
    const lucro = d.receita - d.cmv - despesas - pessoal - contador[i] - r.encargosFolha - impostos
    return { regime: r.regime, receita: r2(d.receita), compras: r2(d.cmv), despesas: r2(despesas), pessoal: r2(pessoal), encargosExtras: r2(r.encargosFolha), contador: r2(contador[i]), impostos: r2(impostos), lucro: r2(lucro), margemPct: d.receita > 0 ? r2(lucro / d.receita * 100) : 0 }
  })
}
