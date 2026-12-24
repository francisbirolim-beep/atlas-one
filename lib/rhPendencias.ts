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
