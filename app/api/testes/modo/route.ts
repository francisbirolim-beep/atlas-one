// Modo teste: o Master marca o login de teste, confere o que ele gravou e desfaz tudo. A regra está no banco (migration 20261227110000).
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { mensagemModoTeste } from '@/lib/modoTeste'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const H = { 'Cache-Control': 'private, no-store' }
const erro = (error: string, status = 400) => NextResponse.json({ error }, { status, headers: H })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function master(req: NextRequest) {
  const u = await autenticarTenant(req)
  return !u ? { falha: erro('Sessão inválida.', 401) } : u.role !== 'master' ? { falha: erro('Só o Master usa o modo teste.', 403) } : { u }
}

export async function GET(req: NextRequest) {
  const { u, falha } = await master(req); if (!u) return falha!
  const [usuarios, marcados, sessoes] = await Promise.all([
    supabaseAdmin.from('usuarios').select('id,nome,role').eq('empresa_id', u.empresa_id).neq('role', 'master').order('nome'),
    supabaseAdmin.from('modo_teste_usuarios').select('usuario_id').eq('empresa_id', u.empresa_id),
    supabaseAdmin.from('modo_teste_sessoes').select('id,usuario_id,iniciada_em').eq('empresa_id', u.empresa_id).is('revertida_em', null),
  ])
  if (usuarios.error || marcados.error || sessoes.error) return erro('Não foi possível consultar o modo teste.', 503)
  const abertas = await Promise.all((sessoes.data || []).map(async s => {
    const { data, error } = await supabaseAdmin.rpc('modo_teste_previa', { p_sessao: s.id, p_empresa: u.empresa_id })
    return { ...s, previa: error ? null : data }
  }))
  return NextResponse.json({ usuarios: usuarios.data, marcados: (marcados.data || []).map(m => m.usuario_id), sessoes: abertas }, { headers: H })
}

export async function POST(req: NextRequest) {
  const { u, falha } = await master(req); if (!u) return falha!
  const b = await req.json().catch(() => null)
  if (!UUID.test(b?.id || '')) return erro('Pedido inválido.')

  if (b.acao === 'marcar') {
    const { data: alvo, error } = await supabaseAdmin.from('usuarios').select('id,role').eq('empresa_id', u.empresa_id).eq('id', b.id).maybeSingle()
    if (error) return erro('Não foi possível consultar o usuário.', 503)
    if (!alvo) return erro('Usuário não encontrado.', 404)
    if (alvo.role === 'master' || alvo.id === u.id) return erro('Um login Master não pode ser de teste.')
    // Tabela criada depois da migration também precisa ser anotada; sem isso a reversão ficaria incompleta.
    const cobrir = await supabaseAdmin.rpc('modo_teste_cobrir_tabelas')
    if (cobrir.error) return erro('Não foi possível preparar o modo teste. Tente de novo.', 503)
    const r = await supabaseAdmin.from('modo_teste_usuarios').upsert({ usuario_id: b.id, empresa_id: u.empresa_id, marcado_por: u.id }, { onConflict: 'usuario_id', ignoreDuplicates: true })
    if (r.error) return erro('Não foi possível marcar o login.', 500)
  } else if (b.acao === 'desmarcar') {
    const aberta = await supabaseAdmin.from('modo_teste_sessoes').select('id').eq('empresa_id', u.empresa_id).eq('usuario_id', b.id).is('revertida_em', null).limit(1)
    if (aberta.error) return erro('Não foi possível conferir o teste.', 503)
    if (aberta.data.length) return erro('Reverta o teste antes de tirar este login do modo teste.', 409)
    const r = await supabaseAdmin.from('modo_teste_usuarios').delete().eq('empresa_id', u.empresa_id).eq('usuario_id', b.id)
    if (r.error) return erro('Não foi possível desmarcar o login.', 500)
  } else if (b.acao === 'reverter') {
    const { data, error } = await supabaseAdmin.rpc('modo_teste_reverter', { p_sessao: b.id, p_empresa: u.empresa_id, p_por: u.id, p_incluir_outros: b.incluirOutros === true })
    if (error) { console.error('Reversão do teste', error); return erro(mensagemModoTeste(error.message), 409) }
    // Selfies e anexos do teste. Se algum falhar, sobra só o arquivo solto, sem registro nenhum apontando para ele.
    const porBucket = new Map<string, string[]>()
    for (const a of data.arquivos as { bucket: string; nome: string }[]) porBucket.set(a.bucket, [...(porBucket.get(a.bucket) || []), a.nome])
    let arquivosComFalha = 0
    for (const [bucket, nomes] of porBucket) { const r = await supabaseAdmin.storage.from(bucket).remove(nomes); if (r.error) arquivosComFalha += nomes.length }
    return NextResponse.json({ ok: true, desfeitos: data.desfeitos, outros: data.outros, conflitos: data.conflitos, arquivosComFalha }, { headers: H })
  } else return erro('Ação inválida.')
  return NextResponse.json({ ok: true }, { headers: H })
}
