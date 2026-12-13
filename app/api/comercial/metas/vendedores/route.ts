import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  const [v, us] = await Promise.all([
    db.from('metas_comerciais_vendedores').select('usuario_id').eq('empresa_id', u.empresa_id).eq('ativo', true),
    db.from('usuarios').select('id,nome').eq('empresa_id', u.empresa_id).order('nome'),
  ])
  if (v.error || us.error) return r({ erro: 'Consulta indisponível' }, 503)
  return r({ vendedores: (v.data || []).map(x => x.usuario_id), usuarios: us.data })
}

// Somente o Master adiciona ou inativa vendedores com meta. Não exclui o usuário nem as metas já gravadas.
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  let b: { acao?: string; usuarioId?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  if ((b.acao !== 'adicionar' && b.acao !== 'inativar') || typeof b.usuarioId !== 'string') return r({ erro: 'Entrada inválida' }, 400)
  try {
    const v = await db.from('usuarios').select('id').eq('empresa_id', u.empresa_id).eq('id', b.usuarioId).maybeSingle()
    if (v.error || !v.data) return r({ erro: 'Usuário inválido' }, 400)
    const w = await db.from('metas_comerciais_vendedores').upsert({ empresa_id: u.empresa_id, usuario_id: b.usuarioId, ativo: b.acao === 'adicionar', updated_by: u.id, updated_at: new Date().toISOString() })
    if (w.error) throw Error()
    return r({ ok: true })
  } catch { return r({ erro: 'Não foi possível salvar' }, 500) }
}
