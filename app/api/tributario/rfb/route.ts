import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { calcularCbsIbsRfb, RFB_URL } from '@/lib/tributario/rfb'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const H = { 'Cache-Control': 'private, no-store' }
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? x : 0 }
// Consulta a calculadora oficial da Receita para CBS/IBS. Se estiver fora do ar, o cliente usa a tabela própria.
export async function POST(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401, headers: H })
  if (u.role !== 'master') return NextResponse.json({ error: 'Acesso reservado ao Master.' }, { status: 403, headers: H })
  const b = await req.json().catch(() => ({}))
  try {
    const r = await calcularCbsIbsRfb({ ano: Math.round(n(b.ano)) || 2027, uf: String(b.uf || 'SP').slice(0, 2).toUpperCase(), municipio: Math.round(n(b.municipio)) || 3550308,
      receita: n(b.receita), compras: n(b.compras), cbsPct: n(b.cbsPct) || 10.4, ibsPct: n(b.ibsPct) || 0.1, ncm: b.ncm ? String(b.ncm).replace(/\D/g, '').slice(0, 8) : undefined })
    return NextResponse.json({ ok: true, retorno: r, origem: RFB_URL }, { headers: H })
  } catch (e) {
    console.error('tributario/rfb: falha', e)
    return NextResponse.json({ ok: false, error: 'Calculadora da Receita indisponível; usando tabela própria.' }, { status: 200, headers: H })
  }
}
