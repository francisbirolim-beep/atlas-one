// Histórico do Assistente do Cliente 360 (regra do Francis, 21/12/2026).
// Cada usuário mantém a própria conversa por cliente; o Master vê todas e as perguntas que cada usuário mais repete.
// Só usado no servidor (service role). A tabela tem RLS ligado e nenhuma política.
import { supabaseAdmin } from './supabaseAdmin'

export type OrigemMensagem = 'pronta' | 'ia' | 'sem_resposta' | 'bloqueada'
export type RespostaGuardada = { texto: string; linhas?: string[]; links?: { rotulo: string; href: string }[]; relatorio_titulo?: string | null }

export function normalizarPergunta(p: string): string {
  return String(p || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300)
}

export function resumoResposta(r: any): RespostaGuardada {
  return {
    texto: String(r?.texto || r?.error || '').slice(0, 4000),
    linhas: Array.isArray(r?.linhas) ? r.linhas.slice(0, 30).map((l: unknown) => String(l).slice(0, 400)) : undefined,
    links: Array.isArray(r?.links) ? r.links.slice(0, 15).map((l: any) => ({ rotulo: String(l?.rotulo || '').slice(0, 200), href: String(l?.href || '').slice(0, 300) })) : undefined,
    relatorio_titulo: r?.relatorio?.titulo ? String(r.relatorio.titulo).slice(0, 200) : null,
  }
}

export function origemDaResposta(intencao: string | null, r: any): OrigemMensagem {
  const texto = String(r?.texto || '')
  if (/^Seu usu[aá]rio n[aã]o (est[aá] liberado|tem acesso)/.test(texto)) return 'bloqueada'
  if (!intencao) return Array.isArray(r?.linhas) && String(r.linhas[0] || '').startsWith('Resposta da IA') ? 'ia' : 'sem_resposta'
  return 'pronta'
}

export async function registrarMensagemAssistente(m: {
  empresaId: string; usuarioId: string; usuarioNome?: string | null; clienteId: string; clienteNome?: string | null
  orcamentoId?: string | null; pergunta: string; intencao: string | null; resposta: any
}): Promise<void> {
  try {
    await supabaseAdmin.from('assistente_cliente360_mensagens').insert({
      empresa_id: m.empresaId, usuario_id: m.usuarioId, usuario_nome: m.usuarioNome || null,
      cliente_id: m.clienteId, cliente_nome: m.clienteNome || null, orcamento_id: m.orcamentoId || null,
      pergunta: m.pergunta.slice(0, 500), pergunta_normalizada: normalizarPergunta(m.pergunta),
      intencao: m.intencao, origem: origemDaResposta(m.intencao, m.resposta), resposta: resumoResposta(m.resposta),
    })
  } catch (e) {
    console.error('Histórico do assistente (gravar)', e)
  }
}

// Conversa do próprio usuário com este cliente (mais antigas primeiro), para reabrir de onde parou.
export async function historicoDoUsuario(empresaId: string, usuarioId: string, clienteId: string, limite = 30) {
  const { data, error } = await supabaseAdmin.from('assistente_cliente360_mensagens')
    .select('pergunta,resposta,created_at').eq('empresa_id', empresaId).eq('usuario_id', usuarioId).eq('cliente_id', clienteId)
    .order('created_at', { ascending: false }).limit(limite)
  if (error) { console.error('Histórico do assistente (ler)', error); return [] }
  return (data || []).reverse().map((r: any) => ({ pergunta: String(r.pergunta || ''), resposta: (r.resposta || { texto: '' }) as RespostaGuardada, em: r.created_at as string }))
}

const ROTULO_INTENCAO: Record<string, string> = {
  em_aberto: 'Quanto está em aberto', ultimo_pagamento: 'Último pagamento', pagamentos: 'Datas de pagamento', recibo: 'Recibo de pagamento',
  primeiro_orcamento: 'Primeiro orçamento', orcamentos: 'Orçamentos do cliente', etapa_obra: 'Etapa da obra', prazo_entrega: 'Prazo de entrega', vidros: 'Pedido de vidro',
  tipologias: 'Tipologias da obra', kg_perfil: 'Quilos de perfil', lista_compra: 'Lista de compra de perfis', acessorios: 'Acessórios', perfis: 'Perfis',
  lista_corte: 'Lista de corte', plano_corte: 'Plano de corte', sobras: 'Sobras', cmv: 'CMV / custo da obra', ajuda: 'Ajuda', saudacao: 'Saudação',
}
export const rotuloIntencao = (i: string | null) => (i && ROTULO_INTENCAO[i]) || null

// Agrupa perguntas iguais ou parecidas: pronta -> pela intenção; livre -> pelas palavras principais.
const PALAVRAS_VAZIAS = new Set(['o', 'a', 'os', 'as', 'de', 'da', 'do', 'das', 'dos', 'e', 'que', 'qual', 'quais', 'quanto', 'quantos', 'quantas', 'um', 'uma', 'esse', 'essa', 'este', 'esta', 'desse', 'dessa', 'deste', 'desta', 'para', 'pra', 'por', 'no', 'na', 'nos', 'nas', 'em', 'com', 'me', 'ele', 'ela', 'cliente', 'obra', 'foi', 'vai', 'ser', 'eh', 'e', 'tem', 'ta', 'esta'])
export function chaveFrequente(intencao: string | null, normalizada: string | null): string {
  if (intencao && intencao !== 'ajuda' && intencao !== 'saudacao') return 'i:' + intencao
  const palavras = String(normalizada || '').split(' ').filter(p => p.length > 2 && !PALAVRAS_VAZIAS.has(p))
  return 'p:' + [...new Set(palavras)].sort().slice(0, 6).join(' ')
}
