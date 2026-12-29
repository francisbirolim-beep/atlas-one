import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { listarConversasAtendimento } from '@/lib/whatsappServer'

export const dynamic = 'force-dynamic'
const json = (c: unknown, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'private, no-store' } })

/** Trecho da mensagem mais recente que casa com a busca, só das conversas que a pessoa já vê na caixa dela. */
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  const q = String(req.nextUrl.searchParams.get('q') || '').trim().slice(0, 100)
  if (q.length < 3) return json({ trechos: {} })
  try {
    const { data, error } = await supabaseAdmin.rpc('atlas_atendimento_buscar', { p_empresa: u.empresa_id, p_texto: q })
    if (error) throw error
    if (!data?.length) return json({ trechos: {} })
    const minhas = new Set((await listarConversasAtendimento(u, { modo: 'minhas' })).map(c => c.id))
    return json({ trechos: Object.fromEntries((data as { conversa_id: string; trecho: string }[]).filter(x => minhas.has(x.conversa_id)).map(x => [x.conversa_id, x.trecho])) })
  } catch (e) { console.error('busca nas mensagens', e); return json({ error: 'Não foi possível buscar.' }, 500) }
}
