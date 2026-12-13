import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { acessoMetas } from '@/lib/metasAcesso'
import { conversaoEmpresa, lerMetaGeral, salvarMetaGeral } from '@/lib/metasSupabase'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const dataOk = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toISOString().slice(0, 10) === v

// Meta geral da empresa (independente das individuais). Somente Master.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (!(await acessoMetas(u).catch(() => ({ gestor: false }))).gestor) return r({ erro: 'Acesso negado' }, 403)
  const f = req.nextUrl.searchParams.get('frequencia'), ref = req.nextUrl.searchParams.get('referencia')
  if ((f !== 'semanal' && f !== 'mensal') || !dataOk(ref)) return r({ erro: 'Período inválido' }, 400)
  try { const [g, conversao] = await Promise.all([lerMetaGeral(u.empresa_id, f, ref), conversaoEmpresa(u.empresa_id, f, ref)]); return r({ ...g, conversao }) } catch { return r({ erro: 'Meta geral indisponível' }, 503) }
}
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (!(await acessoMetas(u).catch(() => ({ gestor: false }))).gestor) return r({ erro: 'Acesso negado' }, 403)
  let b: { frequencia?: unknown; inicio?: unknown; alvos?: unknown; revisaoEsperada?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  if ((b.frequencia !== 'semanal' && b.frequencia !== 'mensal') || typeof b.inicio !== 'string' || !dataOk(b.inicio) || !b.alvos || typeof b.alvos !== 'object' || Array.isArray(b.alvos) || !Number.isSafeInteger(b.revisaoEsperada) || (b.revisaoEsperada as number) < 0) return r({ erro: 'Entrada inválida' }, 400)
  try { await salvarMetaGeral(u.empresa_id, u.id, { frequencia: b.frequencia, inicio: b.inicio, alvos: b.alvos as Record<string, unknown>, revisaoEsperada: b.revisaoEsperada as number }); return r({ ok: true }) }
  catch (e) { const m = e instanceof Error ? e.message : ''; return r({ erro: m === 'Conflito de revisão' ? m : 'Não foi possível salvar' }, m === 'Conflito de revisão' ? 409 : 400) }
}
