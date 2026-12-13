import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import type { UsuarioTenant } from '@/lib/tenantServer'

// Gestor de metas = Master ou usuário autorizado pelo Master (ex.: gerente de vendas). Os demais veem só o próprio.
export async function acessoMetas(u: UsuarioTenant) {
  const master = u.role === 'master'
  if (master) return { master, gestor: true }
  const r = await db.from('metas_comerciais_gerentes').select('usuario_id').eq('empresa_id', u.empresa_id).eq('usuario_id', u.id).eq('ativo', true).maybeSingle()
  if (r.error) throw Error('Acesso indisponível')
  return { master, gestor: !!r.data }
}
