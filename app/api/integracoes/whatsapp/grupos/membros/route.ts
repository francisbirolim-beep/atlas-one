import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { conversaAcessivel } from '@/lib/whatsappServer'
import { membrosDoGrupo } from '@/lib/whatsappMembrosServer'

export const dynamic = 'force-dynamic'
const json = (c: unknown, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'private, no-store' } })

/** Quem está no grupo, para marcar com @. Só para quem já pode ver o grupo. */
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  try {
    const conversa = await conversaAcessivel(String(req.nextUrl.searchParams.get('conversaId') || ''), u, true)
    if (!conversa || conversa.whatsapp_chat_tipo !== 'grupo') return json({ error: 'Grupo não disponível.' }, 403)
    return json({ membros: await membrosDoGrupo(conversa) })
  } catch (e) { console.error('membros do grupo', e); return json({ error: 'Não foi possível listar o grupo.' }, 500) }
}
