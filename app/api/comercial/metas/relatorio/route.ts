import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { acessoMetas } from '@/lib/metasAcesso'
import { relatorioPeriodo } from '@/lib/metasPeriodo'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const dia = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toISOString().slice(0, 10) === v

// Relatório comercial por período: visitas, orçamentos, vendas, conversão e meta do mês. Gestor vê todos; vendedor só o próprio.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  const inicio = req.nextUrl.searchParams.get('inicio'), fim = req.nextUrl.searchParams.get('fim')
  if (!dia(inicio) || !dia(fim) || inicio > fim || (Date.parse(fim) - Date.parse(inicio)) / 86400_000 > 366) return r({ erro: 'Período inválido (máximo de 1 ano)' }, 400)
  try {
    const a = await acessoMetas(u)
    return r(await relatorioPeriodo(u.empresa_id, inicio, fim, a.gestor ? undefined : u.id))
  } catch { return r({ erro: 'Relatório indisponível' }, 503) }
}
