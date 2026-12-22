import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenant } from '@/lib/tenantServer'
import { temAcessoTotal } from '@/lib/perfilAcesso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Master: vidros permitidos por linha (e por tipologia, quando precisar de lista própria), por empresa.
// Linha sem nenhum vidro cadastrado = todos os vidros aparecem no orçamento.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const semCache = { headers: { 'Cache-Control': 'no-store' } }
const faltaTabela = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42P01' || e.code === 'PGRST205' || /engenharia_vidros_permitidos/i.test(e.message || ''))

async function master(req: NextRequest) {
  const u = await autenticarTenant(req)
  return u && temAcessoTotal(u.role) ? u : null
}

export async function GET(req: NextRequest) {
  const u = await master(req)
  if (!u) return NextResponse.json({ error: 'Somente o Master configura os vidros por linha.' }, { status: 403 })
  const linhaId = req.nextUrl.searchParams.get('linhaId') || ''
  try {
    const [ls, lt, ts, vs] = await Promise.all([
      supabaseAdmin.from('linhas_tecnicas').select('id,nome,ordem').eq('ativo', true).order('ordem', { ascending: true }).limit(300),
      uuid.test(linhaId) ? supabaseAdmin.from('linha_tipologias').select('tipologia_id').eq('linha_id', linhaId).limit(1000) : Promise.resolve({ data: [], error: null }),
      supabaseAdmin.from('tipologias').select('id,label').eq('ativo', true).order('ordem', { ascending: true }).limit(500),
      supabaseAdmin.from('wvetro_referencias_vidros').select('id,especificacao,ocorrencias').order('especificacao', { ascending: true }).limit(300),
    ])
    if (ls.error || lt.error || ts.error || vs.error) throw ls.error || lt.error || ts.error || vs.error
    let permitidos: { tipologia_id: string | null; vidro_referencia_id: string; padrao: boolean; ordem: number }[] = []
    let tabelaDisponivel = true
    if (uuid.test(linhaId)) {
      const r = await supabaseAdmin.from('engenharia_vidros_permitidos').select('tipologia_id,vidro_referencia_id,padrao,ordem')
        .eq('empresa_id', u.empresa_id).eq('linha_id', linhaId).order('ordem', { ascending: true }).limit(2000)
      if (r.error && faltaTabela(r.error)) tabelaDisponivel = false
      else if (r.error) throw r.error
      else permitidos = r.data || []
    }
    const ids = new Set((lt.data || []).map(x => x.tipologia_id))
    return NextResponse.json({
      linhas: ls.data || [],
      tipologias: (ts.data || []).filter(t => ids.has(t.id)),
      vidros: (vs.data || []).filter(v => !!v.especificacao).map(v => ({ id: v.id, descricao: v.especificacao, ocorrencias: v.ocorrencias || 0 })),
      permitidos, tabelaDisponivel,
    }, semCache)
  } catch (e) {
    console.error('vidros-permitidos GET', e)
    return NextResponse.json({ error: 'Não foi possível carregar os vidros por linha.' }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  const u = await master(req)
  if (!u) return NextResponse.json({ error: 'Somente o Master configura os vidros por linha.' }, { status: 403 })
  const body = await req.json().catch(() => null) as { linhaId?: string; tipologiaId?: string | null; itens?: { vidroId: string; padrao?: boolean }[] } | null
  const linhaId = String(body?.linhaId || '')
  const tipologiaId = body?.tipologiaId ? String(body.tipologiaId) : null
  const itens = Array.isArray(body?.itens) ? body!.itens : []
  if (!uuid.test(linhaId) || (tipologiaId && !uuid.test(tipologiaId)) || itens.length > 300 || itens.some(i => !uuid.test(String(i.vidroId))))
    return NextResponse.json({ error: 'Dados inválidos.' }, { status: 400 })
  if (itens.filter(i => i.padrao).length > 1) return NextResponse.json({ error: 'Escolha só um vidro padrão.' }, { status: 400 })
  try {
    // Substitui a lista deste escopo (linha geral ou linha + tipologia) da empresa do Master.
    let del = supabaseAdmin.from('engenharia_vidros_permitidos').delete().eq('empresa_id', u.empresa_id).eq('linha_id', linhaId)
    del = tipologiaId ? del.eq('tipologia_id', tipologiaId) : del.is('tipologia_id', null)
    const d = await del
    if (d.error) {
      if (faltaTabela(d.error)) return NextResponse.json({ error: 'O cadastro de vidros por linha ainda não foi publicado no banco.' }, { status: 409 })
      throw d.error
    }
    if (itens.length) {
      const { error } = await supabaseAdmin.from('engenharia_vidros_permitidos').insert(itens.map((i, n) => ({
        empresa_id: u.empresa_id, linha_id: linhaId, tipologia_id: tipologiaId, vidro_referencia_id: i.vidroId, padrao: !!i.padrao, ordem: n + 1,
      })))
      if (error) throw error
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('vidros-permitidos POST', e)
    return NextResponse.json({ error: 'Não foi possível salvar os vidros por linha.' }, { status: 500 })
  }
}
