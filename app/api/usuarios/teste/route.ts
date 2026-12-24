// Master vê e administra os logins de teste da própria empresa.
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { lerPrazo, MARCA_TESTE, MAX_DIAS_TESTE, novoVencimento, situacaoTeste, type Teste } from '@/lib/testeLogin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const erro = (error: string, status = 400) => NextResponse.json({ error }, { status })
const COLUNAS = 'usuario_id,expira_em,apps,encerrado_em,convertido_em,created_at'

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return erro('Sessão inválida.', 401)
  if (u.role !== 'master') return erro('Só o Master vê os logins de teste.', 403)
  const { data, error } = await supabaseAdmin.from('usuarios_teste').select(COLUNAS).eq('empresa_id', u.empresa_id).is('convertido_em', null)
  if (error) return erro('Não foi possível consultar os logins de teste.', 503)
  return NextResponse.json({ testes: data || [] }, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return erro('Sessão inválida.', 401)
  if (u.role !== 'master') return erro('Só o Master altera os logins de teste.', 403)
  const body = await req.json().catch(() => null)
  const id = typeof body?.usuarioId === 'string' ? body.usuarioId : ''
  if (!/^[0-9a-f-]{36}$/i.test(id)) return erro('Usuário inválido.')
  const atual = await supabaseAdmin.from('usuarios_teste').select(COLUNAS).eq('empresa_id', u.empresa_id).eq('usuario_id', id).maybeSingle()
  if (atual.error) return erro('Não foi possível consultar o login de teste.', 503)
  // Repetir "definitivo" é permitido: conclui a etiqueta se ela falhou antes.
  if (!atual.data || (body.acao !== 'definitivo' && situacaoTeste(atual.data as Teste) === 'definitivo')) return erro('Este login não é de teste.', 404)

  const agora = new Date().toISOString()
  let mudanca: Record<string, unknown>
  if (body.acao === 'prorrogar') {
    const ms = lerPrazo(body.quantidade, body.unidade)
    if (!ms) return erro(`Informe o prazo, de 1 hora até ${MAX_DIAS_TESTE} dias.`)
    mudanca = { expira_em: novoVencimento(atual.data as Teste, ms), encerrado_em: null }
  } else if (body.acao === 'encerrar') mudanca = { encerrado_em: agora }
  else if (body.acao === 'definitivo') mudanca = { convertido_em: agora, encerrado_em: null }
  else return erro('Ação inválida.')

  const { data, error } = await supabaseAdmin.from('usuarios_teste').update({ ...mudanca, atualizado_por_id: u.id, updated_at: agora })
    .eq('empresa_id', u.empresa_id).eq('usuario_id', id).select(COLUNAS).single()
  if (error) return erro('Não foi possível salvar.', 500)
  if (body.acao === 'definitivo') {
    // Tira a etiqueta. Se falhar, o acesso já está liberado pela tabela.
    const { error: e } = await supabaseAdmin.auth.admin.updateUserById(id, { app_metadata: { [MARCA_TESTE]: null } })
    if (e) { console.error('Etiqueta de teste', e); return erro('O login já é definitivo, mas faltou concluir uma etapa. Tente "Tornar definitivo" de novo mais tarde.', 500) }
  }
  return NextResponse.json({ ok: true, teste: data })
}
