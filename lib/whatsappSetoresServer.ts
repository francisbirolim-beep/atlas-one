// Setores do multiatendimento e quem pode atender o número principal. Tudo por empresa, editado pelo Master na tela.
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export type SetorAtendimento = { id: string; nome: string; responsavel_id: string | null; prazo_minutos: number | null }

const ok = <T extends { error: any }>(r: T) => { if (r.error) throw r.error; return r }

export async function listarSetores(empresa: string): Promise<SetorAtendimento[]> {
  return ok(await supabaseAdmin.from('atendimento_setores').select('id,nome,responsavel_id,prazo_minutos').eq('empresa_id', empresa).order('ordem').order('nome')).data as SetorAtendimento[]
}

/** Quem pode receber conversas do número principal: Master, dono do número, atendentes da distribuição ou quem tem permissão de atender. */
export async function quemPodeAtender(empresa: string): Promise<{ id: string; nome: string }[]> {
  const [u, c, d] = await Promise.all([
    supabaseAdmin.from('usuarios').select('id,nome,role').eq('empresa_id', empresa).order('nome'),
    supabaseAdmin.from('atendimento_whatsapp_canais').select('id,usuario_id').eq('empresa_id', empresa).eq('principal', true).eq('ativo', true).maybeSingle(),
    supabaseAdmin.from('atendimento_whatsapp_distribuicao').select('ativo,usuario_principal_id,secundarios_ids').eq('empresa_id', empresa).maybeSingle(),
  ])
  for (const r of [u, c, d]) ok(r)
  const p = c.data ? ok(await supabaseAdmin.from('atendimento_whatsapp_permissoes').select('usuario_id').eq('empresa_id', empresa).eq('canal_id', c.data.id).eq('pode_atender', true)).data! : []
  const pode = new Set<string | null>([c.data?.usuario_id || null, ...(d.data?.ativo ? [d.data.usuario_principal_id, ...(d.data.secundarios_ids || [])] : []), ...p.map(x => x.usuario_id)])
  return u.data!.filter(x => x.role === 'master' || pode.has(x.id)).map(x => ({ id: x.id, nome: x.nome }))
}
