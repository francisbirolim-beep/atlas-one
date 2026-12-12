import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { acessoMetas } from '@/lib/metasAcesso'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  try {
    const a = await acessoMetas(u)
    if (!a.master) return r(a)
    const [g, us] = await Promise.all([
      db.from('metas_comerciais_gerentes').select('usuario_id').eq('empresa_id', u.empresa_id).eq('ativo', true),
      db.from('usuarios').select('id,nome,role').eq('empresa_id', u.empresa_id).order('nome'),
    ])
    if (g.error || us.error) throw Error()
    return r({ ...a, gerentes: (g.data || []).map(x => x.usuario_id), usuarios: (us.data || []).filter(x => x.role !== 'master') })
  } catch { return r({ erro: 'Acesso indisponível' }, 503) }
}

// Somente o Master define quem pode ver e editar todas as metas.
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  let b: { gerentes?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  if (!Array.isArray(b.gerentes) || b.gerentes.some(x => typeof x !== 'string')) return r({ erro: 'Entrada inválida' }, 400)
  const ids = [...new Set(b.gerentes as string[])]
  try {
    if (ids.length) { const v = await db.from('usuarios').select('id').eq('empresa_id', u.empresa_id).in('id', ids); if (v.error || (v.data || []).length !== ids.length) return r({ erro: 'Usuário inválido' }, 400) }
    const off = await db.from('metas_comerciais_gerentes').update({ ativo: false, updated_by: u.id, updated_at: new Date().toISOString() }).eq('empresa_id', u.empresa_id)
    if (off.error) throw Error()
    if (ids.length) { const on = await db.from('metas_comerciais_gerentes').upsert(ids.map(id => ({ empresa_id: u.empresa_id, usuario_id: id, ativo: true, updated_by: u.id, updated_at: new Date().toISOString() }))); if (on.error) throw Error() }
    return r({ ok: true })
  } catch { return r({ erro: 'Não foi possível salvar' }, 500) }
}
