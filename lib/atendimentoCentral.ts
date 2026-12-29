// Regras da tela de Atendimento (filtros, adiar, prioridade, macros). Sem banco: serve para a tela, o servidor e os testes.
import { nomeDoContato } from './whatsappIdentidadeContato'
export type Prioridade = 'baixa' | 'media' | 'alta' | 'urgente'
export const PRIORIDADES: Record<Prioridade, string> = { urgente: 'Urgente', alta: 'Alta', media: 'Média', baixa: 'Baixa' }
export const ehPrioridade = (v: unknown): v is Prioridade => typeof v === 'string' && Object.prototype.hasOwnProperty.call(PRIORIDADES, v)
const PESO: Record<Prioridade, number> = { urgente: 4, alta: 3, media: 2, baixa: 1 }

export type ConversaCentral = {
  id: string; telefone: string; contato_nome?: string | null; grupo_nome?: string | null; cliente_id?: string | null
  whatsapp_canal_id?: string | null; whatsapp_chat_tipo?: 'contato' | 'grupo' | null; status: string
  responsavel_id?: string | null; responsavel_nome?: string | null; equipe_id?: string | null; prioridade?: Prioridade | null
  ultimo_preview?: string | null; nao_lidas?: number | null; ultima_mensagem_em?: string | null; ultima_entrada_em?: string | null; ultima_saida_em?: string | null
  adiada_em?: string | null; adiada_ate?: string | null; acompanhando?: boolean; grupo_pode_atender?: boolean | null; etiquetas?: string[]; created_at?: string
}
export type Situacao = 'aberta' | 'adiada' | 'resolvida'
const t = (v?: string | null) => (v ? Date.parse(v) || 0 : 0)
/** Adiada volta sozinha quando chega a hora ou quando o cliente escreve de novo. */
export const estaAdiada = (c: Pick<ConversaCentral, 'adiada_em' | 'adiada_ate' | 'ultima_entrada_em'>, agora = Date.now()) =>
  !!c.adiada_em && (!c.adiada_ate || t(c.adiada_ate) > agora) && t(c.ultima_entrada_em) <= t(c.adiada_em)
export const situacao = (c: ConversaCentral, agora = Date.now()): Situacao => c.status === 'finalizado' ? 'resolvida' : estaAdiada(c, agora) ? 'adiada' : 'aberta'
export const esperandoDesde = (c: ConversaCentral) => c.status !== 'finalizado' && t(c.ultima_entrada_em) > t(c.ultima_saida_em) ? c.ultima_entrada_em! : null
export const nomeConversa = (c: ConversaCentral) => c.whatsapp_chat_tipo === 'grupo' ? c.grupo_nome || c.contato_nome || 'Grupo WhatsApp' : nomeDoContato(c)

export type Filtro = { situacao: Situacao | 'todas'; dono: 'minhas' | 'sem' | 'todas'; tipo: 'contato' | 'grupo' | 'todos'; responsavel: string; equipe: string; etiqueta: string; prioridade: Prioridade | ''; canal: string; ordem: Ordem; acompanhando: boolean; semResposta: boolean }
export type Ordem = 'recentes' | 'antigas' | 'espera' | 'prioridade' | 'nao_lidas'
export const ORDENS: Record<Ordem, string> = { recentes: 'Última atividade, mais recente', antigas: 'Última atividade, mais antiga', espera: 'Esperando há mais tempo', prioridade: 'Prioridade, maior primeiro', nao_lidas: 'Não lidas primeiro' }
export const FILTRO_PADRAO: Filtro = { situacao: 'aberta', dono: 'minhas', tipo: 'contato', responsavel: '', equipe: '', etiqueta: '', prioridade: '', canal: '', ordem: 'recentes', acompanhando: false, semResposta: false }
export function lerFiltro(v: any): Filtro {
  const um = <T extends string>(x: unknown, l: readonly T[], p: T) => l.includes(x as T) ? x as T : p, txt = (x: unknown) => typeof x === 'string' && x.length <= 60 ? x : ''
  return { situacao: um(v?.situacao, ['aberta', 'adiada', 'resolvida', 'todas'], 'aberta'), dono: um(v?.dono, ['minhas', 'sem', 'todas'], 'minhas'), tipo: um(v?.tipo, ['contato', 'grupo', 'todos'], 'contato'), responsavel: txt(v?.responsavel), equipe: txt(v?.equipe), etiqueta: txt(v?.etiqueta), prioridade: ehPrioridade(v?.prioridade) ? v.prioridade : '', canal: txt(v?.canal), ordem: um(v?.ordem, Object.keys(ORDENS) as Ordem[], 'recentes'), acompanhando: v?.acompanhando === true, semResposta: v?.semResposta === true }
}
const limpo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function combina(c: ConversaCentral, f: Filtro, eu: string, busca = '', agora = Date.now(), ignorarDono = false) {
  if (!c.ultima_mensagem_em) return false
  if (f.situacao !== 'todas' && situacao(c, agora) !== f.situacao) return false
  if (f.tipo !== 'todos' && (c.whatsapp_chat_tipo === 'grupo' ? 'grupo' : 'contato') !== f.tipo) return false
  if (!ignorarDono && (f.dono === 'minhas' ? c.responsavel_id !== eu : f.dono === 'sem' && !!c.responsavel_id)) return false
  if (f.responsavel && c.responsavel_id !== f.responsavel || f.equipe && c.equipe_id !== f.equipe || f.canal && c.whatsapp_canal_id !== f.canal) return false
  if (f.etiqueta && !c.etiquetas?.includes(f.etiqueta) || f.prioridade && c.prioridade !== f.prioridade) return false
  if (f.acompanhando && !c.acompanhando || f.semResposta && !esperandoDesde(c)) return false
  const b = limpo(busca.trim()); if (!b) return true
  const n = b.replace(/\D/g, '')
  return limpo(`${nomeConversa(c)} ${c.ultimo_preview || ''}`).includes(b) || n.length >= 3 && String(c.telefone).includes(n)
}
export function ordenar<T extends ConversaCentral>(l: T[], o: Ordem): T[] {
  const rec = (a: T, b: T) => t(b.ultima_mensagem_em) - t(a.ultima_mensagem_em), esp = (c: T) => t(esperandoDesde(c)) || Infinity
  const f: Record<Ordem, (a: T, b: T) => number> = { recentes: rec, antigas: (a, b) => -rec(a, b), prioridade: (a, b) => (b.prioridade ? PESO[b.prioridade] : 0) - (a.prioridade ? PESO[a.prioridade] : 0) || rec(a, b), nao_lidas: (a, b) => Number(!!b.nao_lidas) - Number(!!a.nao_lidas) || rec(a, b), espera: (a, b) => { const x = esp(a), y = esp(b); return x === y ? rec(a, b) : x - y } }
  return [...l].sort(f[o])
}

export type Adiar = 'resposta' | 'hora' | 'amanha' | 'semana' | 'mes'
export const OPCOES_ADIAR: Record<Adiar, string> = { resposta: 'Até o cliente responder', hora: 'Por uma hora', amanha: 'Até amanhã, às 9h', semana: 'Até segunda-feira, às 9h', mes: 'Até o mês que vem, às 9h' }
/** Conta no fuso de quem adia (fuso = getTimezoneOffset do aparelho). null = até o cliente responder. */
export function quandoVolta(o: Adiar, agora = new Date(), fuso = agora.getTimezoneOffset()): Date | null {
  if (o === 'resposta') return null
  if (o === 'hora') return new Date(agora.getTime() + 3600000)
  const d = new Date(agora.getTime() - fuso * 60000), segunda = () => (8 - d.getUTCDay()) % 7
  d.setUTCHours(9, 0, 0, 0)
  if (o === 'amanha') d.setUTCDate(d.getUTCDate() + 1)
  else if (o === 'semana') d.setUTCDate(d.getUTCDate() + (segunda() || 7))
  else { d.setUTCMonth(d.getUTCMonth() + 1, 1); d.setUTCDate(1 + segunda()) }
  return new Date(d.getTime() + fuso * 60000)
}
export function validarAdiar(v: unknown, agora = Date.now()): { ate: string | null } | { erro: string } {
  if (v === null || v === undefined || v === '') return { ate: null }
  const x = typeof v === 'string' ? Date.parse(v) : NaN
  if (!Number.isFinite(x) || x <= agora + 30000) return { erro: 'Escolha um horário que ainda não passou.' }
  return x > agora + 366 * 86400000 ? { erro: 'Escolha uma data de até um ano.' } : { ate: new Date(x).toISOString() }
}

export type TipoAcao = 'mensagem' | 'nota' | 'etiqueta_mais' | 'etiqueta_menos' | 'atribuir' | 'equipe' | 'prioridade' | 'adiar' | 'resolver'
export type AcaoMacro = { tipo: TipoAcao; valor: string }
export const ACOES_MACRO: Record<TipoAcao, string> = { mensagem: 'Enviar mensagem ao cliente', nota: 'Escrever nota interna', etiqueta_mais: 'Colocar etiqueta', etiqueta_menos: 'Tirar etiqueta', atribuir: 'Passar para', equipe: 'Colocar na equipe', prioridade: 'Mudar prioridade', adiar: 'Adiar', resolver: 'Resolver a conversa' }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const ehUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v)
export function validarMacro(b: any): { macro?: { nome: string; visibilidade: 'pessoal' | 'todos'; acoes: AcaoMacro[] }; erro?: string } {
  const nome = String(b?.nome ?? '').trim(), l = Array.isArray(b?.acoes) ? b.acoes : []
  if (nome.length < 2 || nome.length > 80) return { erro: 'Dê um nome para a macro.' }
  if (!l.length || l.length > 15) return { erro: 'Coloque de 1 a 15 ações.' }
  const acoes: AcaoMacro[] = []
  for (const a of l) {
    const tipo = a?.tipo as TipoAcao, valor = String(a?.valor ?? '').trim()
    if (!Object.prototype.hasOwnProperty.call(ACOES_MACRO, tipo)) return { erro: 'Há uma ação desconhecida.' }
    const ok = tipo === 'mensagem' || tipo === 'nota' ? valor.length > 0 && valor.length <= 4000 : tipo === 'prioridade' ? valor === '' || ehPrioridade(valor) : tipo === 'adiar' ? Object.prototype.hasOwnProperty.call(OPCOES_ADIAR, valor) : tipo === 'resolver' ? true : tipo === 'atribuir' ? valor === 'eu' || ehUuid(valor) : ehUuid(valor)
    if (!ok) return { erro: `Complete a ação "${ACOES_MACRO[tipo]}".` }
    acoes.push({ tipo, valor: tipo === 'resolver' ? '' : valor })
  }
  // Depois de resolver ou passar adiante, quem clicou pode não ter mais acesso à conversa.
  const fecha = acoes.findIndex(a => a.tipo === 'resolver' || a.tipo === 'atribuir' && a.valor !== 'eu')
  if (fecha >= 0 && fecha < acoes.length - 1) return { erro: `"${ACOES_MACRO[acoes[fecha].tipo]}" precisa ser a última ação.` }
  return { macro: { nome, visibilidade: b?.visibilidade === 'todos' ? 'todos' : 'pessoal', acoes } }
}
/** {{contato}}, {{primeiro_nome}} e {{atendente}} nas mensagens prontas e macros. */
export function preencher(texto: string, d: { contato?: string | null; atendente?: string | null }) {
  // Contato sem nome aparece como telefone: nesse caso o campo fica vazio.
  const c = d.contato && /[a-zà-ú]/i.test(d.contato) ? d.contato.trim() : ''
  return texto.replace(/\{\{\s*(contato|primeiro_nome|atendente)\s*\}\}/gi, (_, k: string) => ({ contato: c, primeiro_nome: c.split(/\s+/)[0] || '', atendente: d.atendente || '' })[k.toLowerCase() as 'contato']).replace(/ +([,.!?])/g, '$1').replace(/,([.!?])/g, '$1')
}
export function duracao(seg: number | null | undefined) {
  if (seg == null || !Number.isFinite(Number(seg))) return '—'
  const m = Math.round(Number(seg) / 60); if (m < 1) return 'menos de 1 min'; if (m < 60) return `${m} min`
  const h = Math.floor(m / 60); return h < 48 ? `${h}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${Math.round(h / 24)} dias`
}
