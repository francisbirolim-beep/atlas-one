import { supabase } from './supabase'
import { Cor } from './tipos'

export async function listarCores(somenteAtivas = false): Promise<Cor[]> {
  let query = supabase.from('cores').select('*').order('nome')
  if (somenteAtivas) query = query.eq('ativo', true)
  // A lista é compartilhada; o adicional que a empresa pratica entra por cima.
  const [{ data }, { data: daEmpresa }] = await Promise.all([query, supabase.from('cores_adicional_empresa').select('cor_id,adicional_kg')])
  const meu = new Map(((daEmpresa || []) as { cor_id: string; adicional_kg: number }[]).map(x => [x.cor_id, Number(x.adicional_kg)]))
  return ((data as Cor[]) || []).map(c => meu.has(c.id) ? { ...c, adicional_kg: meu.get(c.id)! } : c)
}

/** Adicional por quilo desta empresa para a cor. Só quem valida preço grava. */
export async function salvarAdicionalDaCor(corId: string, adicional: number, porNome?: string | null) {
  const dados = { adicional_kg: Math.round(adicional * 10000) / 10000, atualizado_por_nome: porNome || null, updated_at: new Date().toISOString() }
  const { data, error } = await supabase.from('cores_adicional_empresa').update(dados).eq('cor_id', corId).select('cor_id')
  if (error) return { error }
  return data?.length ? { error: null } : supabase.from('cores_adicional_empresa').insert({ cor_id: corId, ...dados })
}

export async function criarCor(nome: string, pesoKgMetro?: number | null, adicionalKg?: number) {
  const adicional = adicionalKg ?? 0
  return supabase.from('cores').insert({
    nome: nome.trim(),
    peso_kg_metro: pesoKgMetro ?? null,
    adicional_kg: adicional,
    pintura: adicional > 0,
    ativo: true,
  })
}

export async function atualizarCor(id: string, dados: Partial<{ nome: string; peso_kg_metro: number | null; adicional_kg: number; pintura: boolean; ativo: boolean }>) {
  return supabase.from('cores').update({ ...dados, updated_at: new Date().toISOString() }).eq('id', id)
}

export async function alternarAtivoCor(id: string, ativo: boolean) {
  return supabase.from('cores').update({ ativo, updated_at: new Date().toISOString() }).eq('id', id)
}

export async function excluirCor(id: string) {
  return supabase.from('cores').delete().eq('id', id)
}
