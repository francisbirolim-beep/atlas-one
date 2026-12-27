import { tokenAtual } from '@/lib/auth'
export type Extra = { id: string; origem: 'rt' | 'premio'; beneficiario_id: string; descricao: string; base_centavos: number; percentual_bps: number | null; valor_centavos: number; vencimento: string | null; estado: string; motivo: string | null; conta: string | null; alerta: string | null }
export type Premio = { id: string; nome: string; linhas: string[]; beneficiario_id: string | null; meta_centavos: number; premio_centavos: number; repete: boolean; inicio: string; fim: string | null }
export type DadosPremios = { acesso: { master: boolean; aprovar: boolean }; diaRT: number | null; beneficiarios: { id: string; nome: string; tipo: string; ativo: boolean }[]; regras: { id: string; beneficiario_id: string; inicio: string; percentual_bps: number }[]; premios: Premio[]; linhas: { id: string; nome: string }[]; extras: Extra[] }
export const brl = (c: number) => (Number(c) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const dataBR = (d: string) => d.split('-').reverse().join('/')
export const campo = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border bg-white p-2 text-sm font-normal'
export async function apiPremios<T>(corpo?: unknown): Promise<T> {
  const t = await tokenAtual(); if (!t) throw Error('Sessão expirada. Entre de novo.')
  const r = await fetch('/api/comercial/premios-parceiros', { method: corpo ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Error(j.error || 'Não foi possível concluir.')
  return j
}
