// Limite mensal das perguntas livres com IA (Cliente 360). Só o Master vê e muda.
// Guarda em configuracoes_gerais.assistente_ia_limite_mensal; 0 desliga a pergunta livre.
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { limiteMensalIA, usoMensalIA } from '@/lib/assistenteObraIA'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const erro = (message: string, status = 400) => NextResponse.json({ error: message }, { status })

export async function GET(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return erro('Sessão inválida.', 401)
  if (usuario.role !== 'master') return erro('Só o Master pode ver o limite de IA.', 403)
  const [limite, usados] = await Promise.all([limiteMensalIA(usuario.empresa_id), usoMensalIA(usuario.empresa_id)])
  return NextResponse.json({ ok: true, limite, usados })
}

export async function POST(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return erro('Sessão inválida.', 401)
  if (usuario.role !== 'master') return erro('Só o Master pode mudar o limite de IA.', 403)
  const body = await req.json().catch(() => ({}))
  const n = Number(body?.limite)
  if (!Number.isInteger(n) || n < 0 || n > 10000) return erro('Informe um número inteiro entre 0 e 10000.')
  const { error } = await supabaseAdmin.from('configuracoes_gerais').upsert(
    { chave: 'assistente_ia_limite_mensal', valor: String(n), empresa_id: usuario.empresa_id, updated_at: new Date().toISOString() },
    { onConflict: 'chave' },
  )
  if (error) return erro('Não foi possível salvar o limite.', 500)
  const usados = await usoMensalIA(usuario.empresa_id)
  return NextResponse.json({ ok: true, limite: n, usados })
}
