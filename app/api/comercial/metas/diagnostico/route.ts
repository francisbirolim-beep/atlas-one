import { NextRequest, NextResponse } from 'next/server'
import { createHash, timingSafeEqual } from 'node:crypto'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { rodarDiagnosticos } from '@/lib/diagnosticoComercial'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const hash = (v: string) => createHash('sha256').update(v).digest()
const cron = (req: NextRequest) => { const s = process.env.CRON_SECRET || ''; return !!s && timingSafeEqual(hash('Bearer ' + s), hash(req.headers.get('authorization') || '')) }

// GET: Master lê o último diagnóstico. Cron (Bearer CRON_SECRET) gera o diário para as empresas com metas.
export async function GET(req: NextRequest) {
  if (cron(req)) {
    const [a, b] = await Promise.all([db.from('metas_comerciais_vendedores').select('empresa_id').eq('ativo', true), db.from('metas_relatorios_config').select('empresa_id')])
    const empresas = [...new Set([...(a.data || []), ...(b.data || [])].map(x => x.empresa_id as string))]
    const out: Record<string, string> = {}
    for (const e of empresas) { try { await rodarDiagnosticos(e); out[e] = 'ok' } catch { out[e] = 'falha' } }
    return r(out)
  }
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  const d = await db.from('metas_diagnosticos').select('data,tipo,itens,criado_em').eq('empresa_id', u.empresa_id).order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(2)
  if (d.error) return r({ erro: 'Diagnóstico indisponível' }, 503)
  return r({ diagnosticos: d.data })
}

// POST: o Master gera o diagnóstico agora (somente leitura; nada é enviado).
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  try { return r(await rodarDiagnosticos(u.empresa_id)) } catch { return r({ erro: 'Não foi possível gerar o diagnóstico' }, 500) }
}
