// O que a empresa é (regime, ramo, exporta, tem funcionários) e se cada publicação pode afetar ela. Sem IA e sem banco.
// É uma triagem por regras, não um parecer: na dúvida o resultado é "conferir", nunca "não afeta".
import type { Area, Regime } from './fontes'
export type Perfil = { regime: Regime; ramo: string; cnae: string; uf: string; exporta: boolean; importa: boolean; funcionarios: boolean }
export type Efeito = 'afeta' | 'conferir' | 'nao_afeta'
export type Analise = { efeito: Efeito; porque: string }
export type AlertaAnalise = { titulo: string; resumo?: string | null; areas: Area[]; regimes?: Regime[] | null }
export const PERFIL_PADRAO: Perfil = { regime: 'simples', ramo: '', cnae: '', uf: '', exporta: false, importa: false, funcionarios: true }
export const chavePerfil = (empresa: string) => `vigia_perfil:${empresa}`
export const NOME_REGIME: Record<Regime, string> = { simples: 'Simples Nacional', hibrido: 'Simples com CBS e IBS por fora', presumido: 'Lucro Presumido', real: 'Lucro Real' }
const REGIMES = Object.keys(NOME_REGIME)
export const UFS = 'AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO'.split(' ')
export function lerPerfil(valor: unknown, regime?: unknown): Perfil {
  let v: any = null; try { v = typeof valor === 'string' ? JSON.parse(valor) : valor } catch { /* ilegível vale como não preenchido */ }
  const r = regime ?? v?.regime, uf = String(v?.uf || '').toUpperCase()
  return { regime: REGIMES.includes(r) ? r : 'simples', ramo: String(v?.ramo || '').trim().slice(0, 120), cnae: String(v?.cnae || '').replace(/[^\d./-]/g, '').slice(0, 12), uf: UFS.includes(uf) ? uf : '', exporta: v?.exporta === true, importa: v?.importa === true, funcionarios: v?.funcionarios !== false }
}
const simples = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const COMUNS = new Set('empresa industria comercio fabrica fabricacao servico servicos produtos geral para com das dos'.split(' '))
const lista = (l: string[]) => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]

export function analisar(a: AlertaAnalise, p: Perfil): Analise {
  const t = simples(a.titulo), tudo = t + ' ' + simples(a.resumo || ''), regimes = a.regimes?.length ? a.regimes : REGIMES as Regime[], nao = (porque: string): Analise => ({ efeito: 'nao_afeta', porque })
  // 1. Notícia que não muda regra, ou que é para outro público.
  if (/\b(reuniao|premiam?|recorde|balancos|teste piloto|comissao de etica|empresariado|levantamento|seminario|webinar|posse d[eo]|edicao especial)\b/.test(t)) return nao('é notícia do órgão, não muda nenhuma regra.')
  const estado = /\(([A-Z]{2})\)/.exec(a.titulo)?.[1]
  if (estado && UFS.includes(estado) && p.uf && estado !== p.uf) return nao(`vale só para ${estado}.`)
  if (/\b(tempestade|enchentes?|calamidade|municipios atingidos)\b/.test(t)) return nao('é medida de socorro para uma região específica.')
  if (/\b(mei|simei|microempreendedor\w*)\b/.test(t) && !/\b(microempresas?|pequeno porte|empresas do simples)\b/.test(t)) return nao('é para MEI.')
  if (/\bexporta\w+\b/.test(t) && !p.exporta) return nao('é para empresa que exporta.')
  if (/\bimporta(dor|dora|dores|doras|cao|coes)\b/.test(t) && !p.importa) return nao('é para empresa que importa.')
  if (/\b(domestic[oa]s?|produtor(es)? rura(l|is)|servidor(es)? public\w+|pessoas? fisicas?)\b/.test(t) && !/\bempresas?\b/.test(t)) return nao('é para outro tipo de contribuinte, não para empresa.')
  if (/\b(abono salarial|seguro-desemprego)\b/.test(t)) return nao('é benefício que o governo paga direto ao trabalhador.')
  if (/\b(api|webservice)\b/.test(t)) return nao('é assunto técnico, para quem faz o programa de imposto.')
  if (!p.funcionarios && a.areas.length === 1 && a.areas[0] === 'rh') return nao('é sobre funcionários, e a empresa não tem.')
  // 2. Regime de imposto diferente. Só vale para assunto de imposto.
  if (a.areas.includes('tributario') && !regimes.includes(p.regime)) return nao(`vale para ${lista(regimes.map(r => NOME_REGIME[r]))}, e a empresa está no ${NOME_REGIME[p.regime]}.`)
  // 3. O que pega a empresa.
  if (/\b(ingressarao|ingressar|ingresso|que vao entrar|novos optantes)\b/.test(tudo) && /simples/.test(tudo)) return { efeito: 'conferir', porque: 'fala de quem está entrando no Simples. Só confirme se a empresa ficou no regime o ano todo.' }
  const ramo = simples(p.ramo).split(/[^a-z]+/).filter(x => x.length > 4 && !COMUNS.has(x)).find(x => tudo.includes(x.slice(0, Math.max(5, x.length - 2))))
  if (ramo) return { efeito: 'afeta', porque: `cita o ramo da empresa (${p.ramo}).` }
  if (a.areas.includes('rh') && p.funcionarios && /\b(jornada|escala|salario minimo|fgts|esocial|ferias|decimo terceiro|folha|nr-?\s?\d+|psicossocia\w+|seguranca e saude|registro de ponto|vale-\w+|rescis\w+)\b/.test(t)) return { efeito: 'afeta', porque: 'mexe com regra de funcionário, e isso vale em qualquer regime de imposto.' }
  if (a.areas.includes('tributario') && regimes.length < 4) return { efeito: 'afeta', porque: `é do regime da empresa, ${NOME_REGIME[p.regime]}.` }
  if (/\b(cbs|ibs|reforma tributaria|imposto seletivo)\b/.test(t)) return p.regime === 'simples' ? { efeito: 'conferir', porque: 'é da reforma dos impostos. No Simples o efeito é menor, mas pode mexer na guia do DAS e na nota fiscal.' } : { efeito: 'afeta', porque: `é da reforma dos impostos, e no ${NOME_REGIME[p.regime]} ela muda a conta.` }
  return { efeito: 'conferir', porque: 'não diz para qual regime ou ramo vale. Uma olhada do contador resolve.' }
}
