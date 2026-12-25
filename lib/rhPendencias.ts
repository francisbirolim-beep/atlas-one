// O que falta no cadastro do funcionário. Só contas: nada é gravado, a pendência some quando o dado é preenchido.
export type ItemPendente = { chave: string; rotulo: string; onde: 'cadastro' | 'horario' | 'contrato' }
type PessoaPendencia = { id: string; tipo: string; ativo: boolean; cpf_cnpj?: string | null; telefone?: string | null; endereco?: string | null; cargo?: string | null; setor?: string | null; data_admissao?: string | null; salario_base?: number | string | null }

const CAMPOS: { chave: keyof PessoaPendencia; rotulo: string }[] = [
  { chave: 'cpf_cnpj', rotulo: 'CPF' }, { chave: 'telefone', rotulo: 'Telefone' }, { chave: 'endereco', rotulo: 'Endereço' },
  { chave: 'cargo', rotulo: 'Cargo' }, { chave: 'setor', rotulo: 'Setor' }, { chave: 'data_admissao', rotulo: 'Admissão' }, { chave: 'salario_base', rotulo: 'Salário' },
]
const vazio = (v: unknown) => v === null || v === undefined || String(v).trim() === ''

// Vale para funcionário ativo. comHorario e comContrato nulos significam "não foi possível consultar": não acusa falta sem saber.
export function pendenciasPessoa(p: PessoaPendencia, comHorario: Set<string> | null, comContrato: Set<string> | null): ItemPendente[] {
  if (!p.ativo || p.tipo !== 'funcionario') return []
  const itens: ItemPendente[] = []
  if (comHorario && !comHorario.has(p.id)) itens.push({ chave: 'horario', rotulo: 'Horário', onde: 'horario' })
  if (comContrato && !comContrato.has(p.id)) itens.push({ chave: 'contrato', rotulo: 'Contrato', onde: 'contrato' })
  for (const c of CAMPOS) if (vazio(p[c.chave]) || (c.chave === 'salario_base' && Number(p[c.chave]) === 0)) itens.push({ chave: c.chave, rotulo: c.rotulo, onde: 'cadastro' })
  return itens
}

// Sugere a data futura já lançada para outro colaborador. Sem nenhuma, devolve vazio e a pessoa informa a data.
export function inicioSugerido(jornadas: { vigente_desde: string; created_at?: string }[], hoje: string): string {
  return jornadas.filter(j => j.vigente_desde > hoje).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))[0]?.vigente_desde || ''
}

type JornadaResumo = { rh_pessoa_id: string; vigente_desde: string; turno_id: string | null }
/**
 * Quem ficou para trás na última mudança de horário por turno. Mudança é quando pelo menos duas pessoas que já
 * tinham horário passam para um turno na mesma data. Some quando o horário da pessoa é mantido ou alterado.
 */
export function ficaramParaTras(pessoas: PessoaPendencia[], jornadas: JornadaResumo[]): { data: string; ids: string[] } | null {
  const porPessoa = new Map<string, JornadaResumo[]>()
  for (const j of jornadas) porPessoa.set(j.rh_pessoa_id, [...(porPessoa.get(j.rh_pessoa_id) || []), j])
  const mudaram = new Map<string, number>()
  for (const lista of porPessoa.values()) {
    const primeira = lista.reduce((m, j) => j.vigente_desde < m ? j.vigente_desde : m, lista[0].vigente_desde)
    for (const j of lista) if (j.turno_id && j.vigente_desde > primeira) mudaram.set(j.vigente_desde, (mudaram.get(j.vigente_desde) || 0) + 1)
  }
  const data = [...mudaram].filter(([, n]) => n >= 2).map(([d]) => d).sort().pop()
  if (!data) return null
  const ids = pessoas.filter(p => p.ativo && p.tipo === 'funcionario' && porPessoa.has(p.id) && porPessoa.get(p.id)!.every(j => j.vigente_desde < data)).map(p => p.id)
  return ids.length ? { data, ids } : null
}
