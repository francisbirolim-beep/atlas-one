import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { sugerirTipologias, type HistoricoTipologia } from '@/lib/orcamentoSugestoes'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (d: unknown, status = 200) => NextResponse.json(d, { status, headers: { 'Cache-Control': 'private, no-store' } })
const medida = (v: string | null) => { const n = Number(v); return Number.isFinite(n) && n > 0 && n < 100000 ? n : null }

// Só consulta: usa o histórico da própria empresa e o catálogo técnico. Não chama IA paga.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Sessão inválida.' }, 401)
  const p = req.nextUrl.searchParams, texto = (p.get('texto') || '').slice(0, 300)
  if (!texto.trim()) return json({ sugestoes: [] })
  try {
    const [t, h] = await Promise.all([
      db.from('tipologias').select('*').eq('ativo', true).limit(1000),
      db.rpc('atlas_historico_tipologias', { p_empresa: u.empresa_id }),
    ])
    if (t.error || h.error) throw t.error || h.error
    const catalogo = (t.data || []).map((x: any) => ({ id: x.id as string, label: String(x.label || ''), chave: String(x.chave || ''), foto: x.foto_url || x.imagem_url || x.desenho_url || x.thumbnail_url || null }))
    return json({ sugestoes: sugerirTipologias({ texto, largura: medida(p.get('largura')), altura: medida(p.get('altura')) }, catalogo, (h.data || []) as HistoricoTipologia[]) })
  } catch (e) { console.error('sugestoes de tipologia', e); return json({ error: 'Não foi possível buscar sugestões.' }, 500) }
}
