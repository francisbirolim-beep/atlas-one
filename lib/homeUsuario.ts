import { temAcessoTotal } from './perfilAcesso'
import { supabase } from './supabase'
import type { Usuario } from './tipos'
import { normalizarAtalhosInicio } from './homeAtalhos'

export const HOME_MODULOS = [
  { id: 'orcamentos', label: 'Orçamentos', descricao: 'Atalho para novo orçamento e bloco de últimos orçamentos.' },
  { id: 'clientes', label: 'Clientes', descricao: 'Atalho rápido para cadastrar cliente.' },
  { id: 'kanban', label: 'Kanban comercial', descricao: 'Resumo das etapas do funil comercial e acesso ao Kanban.' },
  { id: 'tarefas', label: 'Minhas tarefas', descricao: 'Tarefas do próprio usuário e criação rápida.' },
  { id: 'calendario', label: 'Calendário', descricao: 'Agenda do usuário e criação de compromissos.' },
  { id: 'notificacoes', label: 'Notificações', descricao: 'Alertas e notificações operacionais do usuário.' },
  { id: 'assistencias', label: 'Assistências', descricao: 'Abertura e acompanhamento de chamados de assistência.' },
  { id: 'indicadores', label: 'Indicadores', descricao: 'Cards de acompanhamento geral da operação.' },
] as const

export type HomeModuloId = typeof HOME_MODULOS[number]['id']
export type EscopoAssistencias = 'proprias' | 'todas'
export type PaginaInicialAtlas = 'padrao' | 'visao-geral-projetos' | 'relatorios-instalacoes'
export type DashboardId = 'geral' | 'comercial' | 'orcamentos' | 'engenharia' | 'producao' | 'instalacao' | 'financeiro' | 'pessoal' | 'assistencias'

export const DASHBOARDS = [
  { id: 'geral', label: 'Geral' },
  { id: 'comercial', label: 'Comercial' },
  { id: 'orcamentos', label: 'Orçamentos' },
  { id: 'engenharia', label: 'Engenharia' },
  { id: 'producao', label: 'Produção' },
  { id: 'instalacao', label: 'Instalação' },
  { id: 'financeiro', label: 'Financeiro' },
  { id: 'pessoal', label: 'Pessoal' },
  { id: 'assistencias', label: 'Assistências' },
] as const

export interface HomeUsuarioConfig {
  modulos: HomeModuloId[]
  assistenciasEscopo: EscopoAssistencias
  dashboards?: DashboardId[]
  dashboardPrincipal?: DashboardId
  paginaInicial?: PaginaInicialAtlas
  /** Apenas atalhos de navegação escolhidos pelo próprio usuário; não concede permissões. */
  atalhosInicio?: string[]
}

const MODULOS_VALIDOS = new Set<HomeModuloId>(HOME_MODULOS.map(m => m.id))
const MODULOS_MASTER = HOME_MODULOS.map(m => m.id) as HomeModuloId[]
const MODULOS_FUNCIONARIO: HomeModuloId[] = [
  'orcamentos',
  'kanban',
  'tarefas',
  'calendario',
  'notificacoes',
  'assistencias',
]

function chave(usuarioId: string) {
  return `home_usuario:${usuarioId}`
}

export function homeConfigPadrao(role: Usuario['role'] = 'funcionario'): HomeUsuarioConfig {
  return {
    modulos: temAcessoTotal(role) ? [...MODULOS_MASTER] : [...MODULOS_FUNCIONARIO],
    assistenciasEscopo: temAcessoTotal(role) ? 'todas' : 'proprias',
    dashboards: temAcessoTotal(role) ? DASHBOARDS.map(d => d.id) : ['comercial', 'pessoal'],
    dashboardPrincipal: temAcessoTotal(role) ? 'geral' : 'comercial',
    paginaInicial: 'padrao',
  }
}

function normalizarConfig(valor: unknown, role: Usuario['role']): HomeUsuarioConfig {
  const padrao = homeConfigPadrao(role)
  if (!valor || typeof valor !== 'object') return padrao

  const bruto = valor as Partial<HomeUsuarioConfig>
  const modulos = Array.isArray(bruto.modulos)
    ? bruto.modulos.filter((id): id is HomeModuloId => typeof id === 'string' && MODULOS_VALIDOS.has(id as HomeModuloId))
    : padrao.modulos

  const assistenciasEscopo: EscopoAssistencias = bruto.assistenciasEscopo === 'todas' ? 'todas' : 'proprias'
  const validos = new Set<DashboardId>(DASHBOARDS.map(d => d.id))
  const dashboards = Array.isArray(bruto.dashboards) ? bruto.dashboards.filter((id): id is DashboardId => typeof id === 'string' && validos.has(id as DashboardId)) : padrao.dashboards
  const dashboardPrincipal = bruto.dashboardPrincipal && validos.has(bruto.dashboardPrincipal) && dashboards?.includes(bruto.dashboardPrincipal) ? bruto.dashboardPrincipal : dashboards?.[0] || padrao.dashboardPrincipal

  return {
    modulos: Array.from(new Set(modulos)),
    assistenciasEscopo: temAcessoTotal(role) ? 'todas' : assistenciasEscopo,
    dashboards: temAcessoTotal(role) ? DASHBOARDS.map(d => d.id) : dashboards,
    dashboardPrincipal: temAcessoTotal(role) && !dashboardPrincipal ? 'geral' : dashboardPrincipal,
    paginaInicial: bruto.paginaInicial === 'visao-geral-projetos' || bruto.paginaInicial === 'relatorios-instalacoes' ? bruto.paginaInicial : 'padrao',
    ...(Array.isArray(bruto.atalhosInicio) ? { atalhosInicio: normalizarAtalhosInicio(bruto.atalhosInicio) } : {}),
  }
}

export async function lerHomeUsuarioConfig(usuario: Pick<Usuario, 'id' | 'role'>): Promise<HomeUsuarioConfig> {
  const chaveLocal = `atlas_home_config:${usuario.id}:v1`

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    try {
      const salvo = window.localStorage.getItem(chaveLocal)
      if (salvo) return normalizarConfig(JSON.parse(salvo), usuario.role)
    } catch {}
    return homeConfigPadrao(usuario.role)
  }

  try {
    const { data, error } = await supabase
      .from('configuracoes_gerais')
      .select('valor')
      .eq('chave', chave(usuario.id))
      .maybeSingle()

    if (error || !data?.valor) return homeConfigPadrao(usuario.role)
    const parsed = typeof data.valor === 'string' ? JSON.parse(data.valor) : data.valor
    const config = normalizarConfig(parsed, usuario.role)
    try { window.localStorage.setItem(chaveLocal, JSON.stringify(config)) } catch {}
    return config
  } catch {
    try {
      const salvo = window.localStorage.getItem(chaveLocal)
      if (salvo) return normalizarConfig(JSON.parse(salvo), usuario.role)
    } catch {}
    return homeConfigPadrao(usuario.role)
  }
}

export async function salvarHomeUsuarioConfig(usuarioId: string, config: HomeUsuarioConfig): Promise<boolean> {
  const normalizada: HomeUsuarioConfig = {
    modulos: Array.from(new Set(config.modulos.filter(id => MODULOS_VALIDOS.has(id)))),
    assistenciasEscopo: config.assistenciasEscopo === 'todas' ? 'todas' : 'proprias',
    dashboards: config.dashboards || ['comercial', 'pessoal'],
    dashboardPrincipal: config.dashboardPrincipal || config.dashboards?.[0] || 'comercial',
    paginaInicial: config.paginaInicial === 'visao-geral-projetos' || config.paginaInicial === 'relatorios-instalacoes' ? config.paginaInicial : 'padrao',
    ...(Array.isArray(config.atalhosInicio) ? { atalhosInicio: normalizarAtalhosInicio(config.atalhosInicio) } : {}),
  }

  const { error } = await supabase
    .from('configuracoes_gerais')
    .upsert({
      chave: chave(usuarioId),
      valor: JSON.stringify(normalizada),
      updated_at: new Date().toISOString(),
    })

  if (error) console.error('Erro ao salvar personalização da Home:', error)
  return !error
}

export function temModulo(config: HomeUsuarioConfig, modulo: HomeModuloId) {
  return config.modulos.includes(modulo)
}

/**
 * Salva somente a preferência visual na configuração já existente do usuário.
 * Reconsulta o servidor antes de alterar para preservar módulos, dashboard e escopos
 * que a administração possa ter ajustado depois da abertura da Home.
 * Sem conexão ou sem empresa identificada, não afirma que a gravação foi concluída.
 */
export async function salvarAtalhosInicio(
  usuario: Pick<Usuario, 'id' | 'role' | 'empresa_id'>,
  atalhos: string[],
): Promise<boolean> {
  if (!usuario.empresa_id || (typeof navigator !== 'undefined' && !navigator.onLine)) return false

  try {
    const { data, error } = await supabase
      .from('configuracoes_gerais')
      .select('valor')
      .eq('empresa_id', usuario.empresa_id)
      .eq('chave', chave(usuario.id))
      .maybeSingle()
    if (error) return false

    const atual = data?.valor
      ? normalizarConfig(typeof data.valor === 'string' ? JSON.parse(data.valor) : data.valor, usuario.role)
      : homeConfigPadrao(usuario.role)
    const nova: HomeUsuarioConfig = {
      ...atual,
      atalhosInicio: normalizarAtalhosInicio(atalhos) || [],
    }

    const { error: erroSalvar } = await supabase.from('configuracoes_gerais').upsert({
      empresa_id: usuario.empresa_id,
      chave: chave(usuario.id),
      valor: JSON.stringify(nova),
      updated_at: new Date().toISOString(),
    }, { onConflict: 'empresa_id,chave' })
    if (erroSalvar) {
      console.error('Erro ao salvar atalhos da Home:', erroSalvar)
      return false
    }
    try { window.localStorage.setItem(`atlas_home_config:${usuario.id}:v1`, JSON.stringify(nova)) } catch {}
    return true
  } catch (error) {
    console.error('Erro ao atualizar atalhos da Home:', error)
    return false
  }
}
