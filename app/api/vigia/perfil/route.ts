import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { salvarPerfil } from '@/lib/vigia/avisosServidor'
import { NOME_REGIME, lerPerfil } from '@/lib/vigia/perfil'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (d: unknown, status = 200) => NextResponse.json(d, { status, headers: { 'Cache-Control': 'private, no-store' } })
// O perfil é lido junto com os alertas. Aqui o Master grava.
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return json({ error: 'Sessão inválida.' }, 401)
  if (u.role !== 'master') return json({ error: 'Acesso reservado ao Master.' }, 403)
  const b = await req.json().catch(() => null)
  if (!b || !Object.keys(NOME_REGIME).includes(b.regime)) return json({ error: 'Escolha o regime da empresa.' }, 400)
  const perfil = lerPerfil(b)
  try { await salvarPerfil(u.empresa_id, u.id, perfil); return json({ ok: true, perfil }) } catch (e) { console.error('vigia perfil', e); return json({ error: 'Não foi possível salvar.' }, 500) }
}
