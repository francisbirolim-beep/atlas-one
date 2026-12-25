// Tempo sem uso para o Atlas sair sozinho. Todos os usuários leem; só o Master muda.
// Guarda em configuracoes_gerais, com a empresa na chave (a chave da tabela é única entre empresas).
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { lerConfigSessao, minutosValidos, MINUTOS_MAX, MINUTOS_MIN } from '@/lib/inatividade'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const erro = (message: string, status = 400) => NextResponse.json({ error: message }, { status })
const chaveDa = (empresaId: string) => `sessao_inatividade:${empresaId}`

export async function GET(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return erro('Sessão inválida.', 401)
  const { data, error } = await supabaseAdmin.from('configuracoes_gerais').select('valor')
    .eq('empresa_id', usuario.empresa_id).eq('chave', chaveDa(usuario.empresa_id)).maybeSingle()
  if (error) return erro('Não foi possível ler a configuração.', 500)
  return NextResponse.json(lerConfigSessao(data?.valor), { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return erro('Sessão inválida.', 401)
  if (usuario.role !== 'master') return erro('Só o Master pode mudar o fechamento automático.', 403)
  const body = await req.json().catch(() => null)
  if (!minutosValidos(body?.minutos) || typeof body?.incluirCelular !== 'boolean') {
    return erro(`Informe 0 para desligar ou um tempo entre ${MINUTOS_MIN} e ${MINUTOS_MAX} minutos.`)
  }
  const config = { minutos: body.minutos, incluirCelular: body.incluirCelular }
  const { error } = await supabaseAdmin.from('configuracoes_gerais').upsert(
    { chave: chaveDa(usuario.empresa_id), valor: JSON.stringify(config), empresa_id: usuario.empresa_id, updated_at: new Date().toISOString() },
    { onConflict: 'chave' },
  )
  if (error) return erro('Não foi possível salvar.', 500)
  return NextResponse.json(config)
}
