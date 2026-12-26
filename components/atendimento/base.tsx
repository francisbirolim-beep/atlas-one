'use client'
import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import type { AcaoMacro, ConversaCentral, Filtro } from '@/lib/atendimentoCentral'

export type Item = { id: string; nome: string }
export type Etiqueta = Item & { cor: string }
export type Equipe = Item & { descricao: string | null; membros: string[] }
export type Macro = Item & { visibilidade: 'pessoal' | 'todos'; acoes: AcaoMacro[]; criado_por_id: string }
export type Rapida = { id: string; titulo: string; mensagem: string; atalho: string | null }
export type Dados = { eu: { id: string; nome: string; master: boolean }; conversas: ConversaCentral[]; etiquetas: Etiqueta[]; equipes: Equipe[]; usuarios: Item[]; canais: (Item & { principal: boolean })[]; macros: Macro[]; filtros: (Item & { condicoes: Filtro })[]; rapidas: Rapida[] }
export type Mensagem = { id: string; direcao: 'entrada' | 'saida'; tipo: string; texto?: string | null; media_url?: string | null; arquivo_nome?: string | null; payload?: any; whatsapp_message_id?: string | null; usuario_nome?: string | null; created_at: string }
export type Detalhe = { notas: { id: string; usuario_nome: string | null; texto: string; created_at: string }[]; eventos: { id: string; tipo: string; usuario_nome: string | null; dados: any; created_at: string }[]; sessoes: { id: string; status: string; responsavel_nome: string | null; queued_at: string | null; closed_at: string | null }[]; acompanhantes: string[] }
export type Agir = (acao: string, valor?: unknown, ids?: string[]) => Promise<boolean>

export async function api(url: string, corpo?: unknown) {
  const r = await fetch(url, { method: corpo ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + await tokenAtual(), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Não foi possível concluir. Tente de novo.')
  return j
}
export const CENTRAL = '/api/atendimento/central', WPP = '/api/integracoes/whatsapp'
export const erroDe = (e: unknown) => e instanceof Error ? e.message : 'Não foi possível concluir. Tente de novo.'
export const campo = 'min-h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-emerald-600'
export const botao = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50'
export const botaoForte = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50'
export const icone = 'grid h-10 w-10 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 disabled:opacity-40'
export const COR_PRIORIDADE = { urgente: 'bg-red-100 text-red-800', alta: 'bg-orange-100 text-orange-800', media: 'bg-amber-100 text-amber-800', baixa: 'bg-slate-100 text-slate-600' }
export const hora = (v?: string | null) => v ? new Date(v).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : ''
export const diaHora = (v?: string | null) => v ? new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''
export function haQuanto(v?: string | null) {
  if (!v) return ''; const m = Math.max(0, Math.floor((Date.now() - Date.parse(v)) / 60000))
  return m < 1 ? 'agora' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : m < 43200 ? `${Math.floor(m / 1440)} d` : new Date(v).toLocaleDateString('pt-BR')
}
export function Rosto({ nome, tamanho = 40 }: { nome: string; tamanho?: number }) {
  const l = nome.replace(new RegExp('[^\\p{L}\\s]', 'gu'), '').trim().split(/\s+/).filter(Boolean), t = ((l[0]?.[0] || '#') + (l.length > 1 ? l[l.length - 1][0] : '')).toUpperCase()
  return <span aria-hidden className="grid shrink-0 place-items-center rounded-full bg-slate-200 font-semibold text-slate-700" style={{ width: tamanho, height: tamanho, fontSize: tamanho * .36 }}>{t}</span>
}
export function Janela({ titulo, fechar, larga, children }: { titulo: string; fechar: () => void; larga?: boolean; children: ReactNode }) {
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [fechar])
  return <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) fechar() }}>
    <section role="dialog" aria-modal="true" aria-label={titulo} className={`flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white sm:rounded-2xl ${larga ? 'sm:max-w-4xl' : 'sm:max-w-md'}`}>
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 py-2 pl-4 pr-2"><h2 className="font-semibold text-slate-900">{titulo}</h2><button type="button" className={icone} onClick={fechar} aria-label="Fechar"><X size={18} /></button></header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">{children}</div>
    </section></div>
}
