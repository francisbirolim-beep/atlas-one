import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenant } from '@/lib/tenantServer'
import { temAcessoTotal } from '@/lib/perfilAcesso'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Master: ordem das perguntas de cada tipologia, liga/desliga (aparece sim/não) e pergunta nova.
// As perguntas e tipologias são cadastro técnico compartilhado; nada aqui é fixo de uma empresa.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const semCache = { headers: { 'Cache-Control': 'no-store' } }
const faltaMigration = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === '42703' || e.code === 'PGRST204' || /ativo/i.test(e.message || ''))

async function master(req: NextRequest) {
  const u = await autenticarTenant(req)
  return u && temAcessoTotal(u.role) ? u : null
}

const chaveDe = (txt: string) => txt.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'pergunta'

export async function GET(req: NextRequest) {
  if (!(await master(req))) return NextResponse.json({ error: 'Somente o Master configura as perguntas.' }, { status: 403 })
  const tipologiaId = req.nextUrl.searchParams.get('tipologiaId') || ''
  try {
    const [ts, vs, os] = await Promise.all([
      supabaseAdmin.from('tipologias').select('id,label,categoria,ordem').eq('ativo', true).order('ordem', { ascending: true }).limit(500),
      supabaseAdmin.from('engenharia_variaveis').select('id,chave,label,ordem').order('ordem', { ascending: true }).limit(300),
      supabaseAdmin.from('engenharia_variavel_opcoes').select('id,variavel_id,chave,label,ordem').order('ordem', { ascending: true }).limit(2000),
    ])
    if (ts.error || vs.error || os.error) throw ts.error || vs.error || os.error
    let vinculos: { id: string; variavel_id: string; ordem: number; obrigatorio: boolean; ativo: boolean }[] = []
    let flagDisponivel = true
    if (uuid.test(tipologiaId)) {
      const r = await supabaseAdmin.from('engenharia_tipologia_variaveis').select('id,variavel_id,ordem,obrigatorio,ativo')
        .eq('tipologia_id', tipologiaId).order('ordem', { ascending: true }).limit(300)
      if (r.error && faltaMigration(r.error)) {
        flagDisponivel = false
        const r2 = await supabaseAdmin.from('engenharia_tipologia_variaveis').select('id,variavel_id,ordem,obrigatorio')
          .eq('tipologia_id', tipologiaId).order('ordem', { ascending: true }).limit(300)
        if (r2.error) throw r2.error
        vinculos = (r2.data || []).map(v => ({ ...v, ativo: true }))
      } else if (r.error) throw r.error
      else vinculos = (r.data || []).map(v => ({ ...v, ativo: v.ativo !== false }))
    }
    return NextResponse.json({
      tipologias: ts.data || [],
      variaveis: (vs.data || []).map(v => ({ ...v, opcoes: (os.data || []).filter(o => o.variavel_id === v.id) })),
      vinculos, flagDisponivel,
    }, semCache)
  } catch (e) {
    console.error('perguntas-tipologia GET', e)
    return NextResponse.json({ error: 'Não foi possível carregar as perguntas.' }, { status: 500 })
  }
}

type Item = { variavelId: string; ordem: number; ativo: boolean; obrigatorio: boolean }

export async function POST(req: NextRequest) {
  if (!(await master(req))) return NextResponse.json({ error: 'Somente o Master configura as perguntas.' }, { status: 403 })
  const body = await req.json().catch(() => null) as Record<string, unknown> | null
  const tipologiaId = String(body?.tipologiaId || '')
  if (!uuid.test(tipologiaId)) return NextResponse.json({ error: 'Tipologia inválida.' }, { status: 400 })
  try {
    if (body?.acao === 'salvar') {
      const itens = (Array.isArray(body.itens) ? body.itens : []) as Item[]
      if (!itens.length || itens.length > 300 || itens.some(i => !uuid.test(String(i.variavelId))))
        return NextResponse.json({ error: 'Lista de perguntas inválida.' }, { status: 400 })
      for (const [i, item] of itens.entries()) {
        const { error } = await supabaseAdmin.from('engenharia_tipologia_variaveis')
          .update({ ordem: i + 1, ativo: item.ativo !== false, obrigatorio: !!item.obrigatorio })
          .eq('tipologia_id', tipologiaId).eq('variavel_id', item.variavelId)
        if (error) {
          if (faltaMigration(error)) return NextResponse.json({ error: 'A opção liga/desliga ainda não foi publicada no banco.' }, { status: 409 })
          throw error
        }
      }
      return NextResponse.json({ ok: true })
    }
    if (body?.acao === 'vincular') {
      const variavelId = String(body.variavelId || '')
      if (!uuid.test(variavelId)) return NextResponse.json({ error: 'Pergunta inválida.' }, { status: 400 })
      const existe = await supabaseAdmin.from('engenharia_tipologia_variaveis').select('id').eq('tipologia_id', tipologiaId).eq('variavel_id', variavelId).maybeSingle()
      if (existe.error) throw existe.error
      if (!existe.data) {
        const max = await supabaseAdmin.from('engenharia_tipologia_variaveis').select('ordem').eq('tipologia_id', tipologiaId).order('ordem', { ascending: false }).limit(1)
        const { error } = await supabaseAdmin.from('engenharia_tipologia_variaveis')
          .insert({ tipologia_id: tipologiaId, variavel_id: variavelId, ordem: (max.data?.[0]?.ordem || 0) + 1, obrigatorio: false })
        if (error) throw error
      }
      return NextResponse.json({ ok: true })
    }
    if (body?.acao === 'criar') {
      const label = String(body.label || '').trim().slice(0, 90)
      const opcoes = Array.from(new Set((Array.isArray(body.opcoes) ? body.opcoes : []).map(o => String(o).trim().slice(0, 90)).filter(Boolean))).slice(0, 30)
      if (label.length < 2) return NextResponse.json({ error: 'Escreva a pergunta.' }, { status: 400 })
      if (opcoes.length === 1) return NextResponse.json({ error: 'Cadastre pelo menos duas opções (ou nenhuma, para valor numérico).' }, { status: 400 })
      const base = chaveDe(label)
      const existentes = await supabaseAdmin.from('engenharia_variaveis').select('chave,ordem').like('chave', base + '%').limit(200)
      if (existentes.error) throw existentes.error
      const usadas = new Set((existentes.data || []).map(v => v.chave))
      let chave = base, n = 2
      while (usadas.has(chave)) chave = `${base}_${n++}`
      const ord = await supabaseAdmin.from('engenharia_variaveis').select('ordem').order('ordem', { ascending: false }).limit(1)
      const nova = await supabaseAdmin.from('engenharia_variaveis').insert({ chave, label, ordem: (ord.data?.[0]?.ordem || 0) + 1 }).select('id').single()
      if (nova.error) throw nova.error
      if (opcoes.length) {
        const vistas = new Set<string>()
        const linhas = opcoes.map((o, i) => {
          let c = chaveDe(o), k = 2
          while (vistas.has(c)) c = `${chaveDe(o)}_${k++}`
          vistas.add(c)
          return { variavel_id: nova.data.id, chave: c, label: o, ordem: i }
        })
        const { error } = await supabaseAdmin.from('engenharia_variavel_opcoes').insert(linhas)
        if (error) throw error
      }
      const max = await supabaseAdmin.from('engenharia_tipologia_variaveis').select('ordem').eq('tipologia_id', tipologiaId).order('ordem', { ascending: false }).limit(1)
      const { error } = await supabaseAdmin.from('engenharia_tipologia_variaveis')
        .insert({ tipologia_id: tipologiaId, variavel_id: nova.data.id, ordem: (max.data?.[0]?.ordem || 0) + 1, obrigatorio: !!body.obrigatorio })
      if (error) throw error
      return NextResponse.json({ ok: true, variavelId: nova.data.id, chave })
    }
    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  } catch (e) {
    console.error('perguntas-tipologia POST', e)
    return NextResponse.json({ error: 'Não foi possível salvar as perguntas.' }, { status: 500 })
  }
}
