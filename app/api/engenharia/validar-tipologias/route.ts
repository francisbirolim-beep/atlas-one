import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarTenant } from '@/lib/tenantServer'
import { ehMaster, temAcessoTotal } from '@/lib/perfilAcesso'
import { PADROES_TIPOLOGIA } from '@/lib/padroesTipologia'
import type { MetaFila } from '@/lib/validacaoTipologias'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const semCache = { headers: { 'Cache-Control': 'no-store' } }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const falha = (mensagem: string, status = 400) => NextResponse.json({ error: mensagem }, { status })
type Linha = { id: string; tipologia_id: string; configuracao_chave: string; ativo: boolean; metadados_editor: { fila?: MetaFila; padrao_revisao?: number } & Record<string, unknown> }

/** Coloca na fila os padrões que ainda não estão lá. Nada que já foi validado ou apontado é trocado. */
async function sincronizar() {
  const chaves = PADROES_TIPOLOGIA.map(p => p.chaveTipologia)
  const { data: tipologias, error } = await supabaseAdmin.from('tipologias').select('id,chave,ordem').in('chave', chaves)
  if (error) throw error
  const porChave = new Map((tipologias || []).map(t => [t.chave as string, t as { id: string; chave: string; ordem: number }]))
  for (const p of PADROES_TIPOLOGIA) {
    if (porChave.has(p.chaveTipologia)) continue
    const irma = porChave.get(p.irma)
    if (!irma) continue
    const { data: linhas } = await supabaseAdmin.from('linha_tipologias').select('linha_id').eq('tipologia_id', irma.id)
    const { data: nova, error: e } = await supabaseAdmin.from('tipologias').upsert({ chave: p.chaveTipologia, label: p.label, categoria: p.categoria, ordem: irma.ordem, ativo: false, origem_referencia: 'atlas', usa_vidro: true }, { onConflict: 'chave', ignoreDuplicates: true }).select('id,chave,ordem').maybeSingle()
    if (e) throw e
    if (!nova) continue
    if (linhas?.length) await supabaseAdmin.from('linha_tipologias').upsert(linhas.map(l => ({ linha_id: l.linha_id, tipologia_id: nova.id })), { onConflict: 'linha_id,tipologia_id', ignoreDuplicates: true })
    porChave.set(p.chaveTipologia, nova)
  }
  const ids = Array.from(porChave.values()).map(t => t.id)
  const { data: atuais, error: e2 } = await supabaseAdmin.from('engenharia_tipologia_formulas_corte').select('id,tipologia_id,configuracao_chave,ativo,metadados_editor').in('tipologia_id', ids)
  if (e2) throw e2
  for (const p of PADROES_TIPOLOGIA) {
    const t = porChave.get(p.chaveTipologia)
    if (!t) continue
    const atual = ((atuais || []) as Linha[]).find(f => f.tipologia_id === t.id && f.configuracao_chave === p.configuracaoChave)
    const fila = { ...p.fila, perguntas: p.perguntas }
    const dados = { configuracao_label: 'Padrão do orçamento', variaveis: p.receita?.variaveis || [], pecas: p.receita?.pecas || [], vidro: p.receita?.vidro || {}, acessorios: p.receita?.acessorios || [], status: p.receita ? 'em_validacao' : 'em_desenvolvimento', ativo: false }
    if (!atual) {
      const { error: e } = await supabaseAdmin.from('engenharia_tipologia_formulas_corte').upsert({ tipologia_id: t.id, configuracao_chave: p.configuracaoChave, versao: 1, observacoes: 'Padrão do Atlas na fila Validar tipologias.', metadados_editor: { folgas: { largura_mm: 4, altura_mm: 4 }, padrao_revisao: p.revisao, fila }, ...dados }, { onConflict: 'tipologia_id,configuracao_chave', ignoreDuplicates: true })
      if (e) throw e
    } else if (!atual.ativo && atual.metadados_editor.fila?.situacao !== 'liberada' && Number(atual.metadados_editor.padrao_revisao || 0) < p.revisao) {
      // Padrão corrigido no Atlas: atualiza a receita e guarda o histórico de apontamentos.
      const antes = atual.metadados_editor.fila
      const { error: e } = await supabaseAdmin.from('engenharia_tipologia_formulas_corte').update({ ...dados, metadados_editor: { ...atual.metadados_editor, padrao_revisao: p.revisao, fila: { ...fila, apontamentos: antes?.apontamentos, validacoes: antes?.validacoes } } }).eq('id', atual.id).eq('ativo', false)
      if (e) throw e
    }
  }
}

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u || !temAcessoTotal(u.role)) return falha('Acesso restrito ao Master e ao gerente.', 403)
  const id = req.nextUrl.searchParams.get('id') || ''
  try {
    if (id) {
      if (!uuid.test(id)) return falha('Tipologia inválida.')
      const [f, vs, os] = await Promise.all([
        supabaseAdmin.from('engenharia_tipologia_formulas_corte').select('id,tipologia_id,status,ativo,versao,variaveis,pecas,acessorios,vidro,metadados_editor,tipologia:tipologias(label)').eq('id', id).maybeSingle(),
        supabaseAdmin.from('engenharia_variaveis').select('id,chave,label').limit(500),
        supabaseAdmin.from('engenharia_variavel_opcoes').select('variavel_id,chave,label,ordem').order('ordem').limit(1000),
      ])
      if (f.error || vs.error || os.error) throw f.error || vs.error || os.error
      if (!f.data || !(f.data.metadados_editor as Linha['metadados_editor'])?.fila) return falha('Tipologia não encontrada na fila.', 404)
      return NextResponse.json({ item: f.data, variaveis: vs.data, opcoes: os.data, podeValidar: ehMaster(u.role) }, semCache)
    }
    if (ehMaster(u.role)) await sincronizar()
    const [{ data, error }, { data: outras }] = await Promise.all([
      supabaseAdmin.from('engenharia_tipologia_formulas_corte').select('id,ativo,updated_at,tipologia:tipologias(label,ordem),linha:metadados_editor->fila->>linha,grupo:metadados_editor->fila->>grupo,folhas:metadados_editor->fila->folhas,situacao:metadados_editor->fila->>situacao,iguais:metadados_editor->fila->iguais,comparados:metadados_editor->fila->comparados').not('metadados_editor->fila', 'is', null).limit(1000),
      supabaseAdmin.from('clone_wvetro_tipologias').select('nome,linha,amostras').eq('empresa_id', u.empresa_id).gte('amostras', 3).order('amostras', { ascending: false }).limit(500),
    ])
    if (error) throw error
    return NextResponse.json({ itens: data || [], proximas: outras || [], podeValidar: ehMaster(u.role) }, semCache)
  } catch (e) {
    console.error('validar-tipologias GET', e)
    return falha('Não foi possível carregar a fila de validação.', 500)
  }
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u || !ehMaster(u.role)) return falha('Somente o Master valida tipologias.', 403)
  const b = await req.json().catch(() => null) as { acao?: string; id?: string; opcoes?: Record<string, unknown>; texto?: string; largura?: number; altura?: number } | null
  if (!b?.id || !uuid.test(b.id)) return falha('Tipologia inválida.')
  const opcoes = Object.fromEntries(Object.entries(b.opcoes || {}).filter(([k, v]) => /^[a-z0-9_]{1,60}$/.test(k) && typeof v === 'string' && v.length <= 80).slice(0, 60)) as Record<string, string>
  try {
    if (b.acao === 'validar' || b.acao === 'reabrir') {
      const r = b.acao === 'validar'
        ? await supabaseAdmin.rpc('liberar_tipologia_validada_v1', { p_formula: b.id, p_opcoes: opcoes, p_usuario: u.id, p_nome: u.nome || 'Master' })
        : await supabaseAdmin.rpc('reabrir_tipologia_validada_v1', { p_formula: b.id, p_usuario: u.id, p_nome: u.nome || 'Master' })
      if (r.error) return falha(r.error.code === 'P0001' ? r.error.message : 'Não foi possível gravar a validação.')
      return NextResponse.json({ ok: true })
    }
    if (b.acao === 'apontar') {
      const texto = String(b.texto || '').trim().slice(0, 1000)
      if (!texto) return falha('Escreva o que está diferente.')
      const { data, error } = await supabaseAdmin.from('engenharia_tipologia_formulas_corte').select('id,versao,metadados_editor').eq('id', b.id).maybeSingle()
      const meta = data?.metadados_editor as Linha['metadados_editor'] | undefined
      if (error || !data || !meta?.fila) return falha('Tipologia não encontrada na fila.', 404)
      const apontamento = { por: u.nome || 'Master', em: new Date().toISOString(), texto, opcoes, largura: Number(b.largura) || undefined, altura: Number(b.altura) || undefined }
      const fila = { ...meta.fila, situacao: meta.fila.situacao === 'a_validar' ? 'ajustar' : meta.fila.situacao, apontamentos: [...(meta.fila.apontamentos || []), apontamento] }
      const { error: e } = await supabaseAdmin.from('engenharia_tipologia_formulas_corte').update({ metadados_editor: { ...meta, fila } }).eq('id', b.id).eq('versao', data.versao)
      if (e) throw e
      return NextResponse.json({ ok: true })
    }
    return falha('Ação inválida.')
  } catch (e) {
    console.error('validar-tipologias POST', e)
    return falha('Não foi possível gravar.', 500)
  }
}
