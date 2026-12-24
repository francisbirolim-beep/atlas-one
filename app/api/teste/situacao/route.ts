import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin, usuarioDoTokenSemPrazo } from '@/lib/supabaseAdmin'
import { MARCA_TESTE, situacaoTeste, type Teste } from '@/lib/testeLogin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Diz à própria pessoa se o teste dela ainda vale. Não devolve nada da empresa.
export async function GET(req: NextRequest) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  const { data } = token ? await usuarioDoTokenSemPrazo(token) : { data: null }
  if (!data?.user) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401 })
  if (!data.user.app_metadata?.[MARCA_TESTE]) return NextResponse.json({ situacao: 'definitivo', apps: [], expira_em: '' })
  const { data: t, error } = await supabaseAdmin.from('usuarios_teste').select('expira_em,apps,encerrado_em,convertido_em').eq('usuario_id', data.user.id).maybeSingle()
  if (error) return NextResponse.json({ error: 'Não foi possível conferir o teste.' }, { status: 503 })
  if (!t) return NextResponse.json({ situacao: 'encerrado', apps: [], expira_em: '' })
  return NextResponse.json({ situacao: situacaoTeste(t as Teste), apps: t.apps, expira_em: t.expira_em }, { headers: { 'Cache-Control': 'private, no-store' } })
}
