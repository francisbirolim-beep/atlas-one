import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { normalizarTelefone } from '@/lib/whatsappServer'
import { gerarTesteMetas } from '@/lib/metasRelatoriosServer'
import { gerarPdfsPeriodo, enviarTesteParaContato, reenviarFalhaMetas, enviarPdfsParaMaster, gerarPdfsMetas } from '@/lib/metasPdfEnvio'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  const [c, d, e, us, ct] = await Promise.all([
    db.from('metas_relatorios_config').select('dias_semana,ativo,hora,quinzenal_ativo,quinzenal_hora,mensal_ativo,mensal_hora').eq('empresa_id', u.empresa_id).maybeSingle(),
    db.from('metas_relatorios_destinatarios').select('usuario_id,ativo').eq('empresa_id', u.empresa_id),
    db.from('metas_relatorios_envios').select('chave,usuario_id,tipo,teste,data,conteudo,estado').eq('empresa_id', u.empresa_id).order('criado_em', { ascending: false }).limit(20),
    db.from('usuarios').select('id,nome').eq('empresa_id', u.empresa_id).order('nome'),
    db.from('metas_relatorios_contatos').select('id,nome,telefone').eq('empresa_id', u.empresa_id).eq('ativo', true).order('nome'),
  ])
  if (c.error || d.error || e.error || us.error || ct.error) return r({ erro: 'Consulta indisponível' }, 503)
  return r({ diasSemana: c.data?.dias_semana ?? [1, 3, 5], ativo: c.data?.ativo ?? false, hora: c.data?.hora ?? 8, quinzenalAtivo: c.data?.quinzenal_ativo ?? false, quinzenalHora: c.data?.quinzenal_hora ?? 8, mensalAtivo: c.data?.mensal_ativo ?? false, mensalHora: c.data?.mensal_hora ?? 8, destinatarios: (d.data || []).filter(x => x.ativo).map(x => x.usuario_id), usuarios: us.data, contatos: ct.data, envios: e.data })
}

export async function PUT(req: NextRequest) {
  // Baixa a prévia dos PDFs (somente Master), sem enviar nada.
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  try {
    const modo = req.nextUrl.searchParams.get('modo')
    const pdfs = modo === 'quinzenal' || modo === 'mensal' ? await gerarPdfsPeriodo(u.empresa_id, modo) : await gerarPdfsMetas(u.empresa_id)
    return r({ pdfs: pdfs.map(p => ({ tipo: p.tipo, nome: p.nome, arquivo: p.arquivo, base64: Buffer.from(p.bytes).toString('base64') })) })
  } catch { return r({ erro: 'Não foi possível gerar os PDFs' }, 503) }
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Acesso negado' }, 403)
  let b: { confirmar?: unknown; acao?: string; diasSemana?: unknown; ativo?: unknown; destinatarios?: unknown; nome?: unknown; whatsapp?: unknown; id?: unknown; hora?: unknown; chave?: unknown; quinzenalAtivo?: unknown; quinzenalHora?: unknown; mensalAtivo?: unknown; mensalHora?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  try {
    if (b.acao === 'enviar_pdf_master') {
      if (b.confirmar !== true) return r({ erro: 'Confirmação necessária' }, 400)
      try { return r(await enviarPdfsParaMaster(u)) } catch (e) { return r({ erro: e instanceof Error ? e.message : 'Falha no envio' }, 422) }
    }
    if (b.acao === 'contato_adicionar') {
      const nome = typeof b.nome === 'string' ? b.nome.trim() : ''
      const tel = normalizarTelefone(typeof b.whatsapp === 'string' ? b.whatsapp : '')
      if (!nome || nome.length > 80) return r({ erro: 'Informe o nome.' }, 400)
      if (!/^55\d{10,11}$/.test(tel)) return r({ erro: 'WhatsApp inválido. Use DDD + número, ex.: (11) 91234-5678.' }, 400)
      const ins = await db.from('metas_relatorios_contatos').insert({ empresa_id: u.empresa_id, nome, telefone: tel, updated_by: u.id })
      if (ins.error) return r({ erro: ins.error.code === '23505' ? 'Esse WhatsApp já está na lista.' : 'Não foi possível salvar' }, ins.error.code === '23505' ? 409 : 500)
      return r({ ok: true })
    }
    if (b.acao === 'contato_testar') {
      if (b.confirmar !== true || typeof b.id !== 'string') return r({ erro: 'Confirmação necessária' }, 400)
      try { return r(await enviarTesteParaContato(u, b.id)) } catch (e) { return r({ erro: e instanceof Error ? e.message : 'Falha no envio' }, 422) }
    }
    if (b.acao === 'reenviar') {
      if (b.confirmar !== true || typeof b.chave !== 'string') return r({ erro: 'Confirmação necessária' }, 400)
      try { return r(await reenviarFalhaMetas(u, b.chave)) } catch (e) { return r({ erro: e instanceof Error ? e.message : 'Falha no reenvio' }, 422) }
    }
    if (b.acao === 'contato_remover') {
      if (typeof b.id !== 'string') return r({ erro: 'Entrada inválida' }, 400)
      const off = await db.from('metas_relatorios_contatos').update({ ativo: false, updated_by: u.id, updated_at: new Date().toISOString() }).eq('empresa_id', u.empresa_id).eq('id', b.id)
      if (off.error) throw Error()
      return r({ ok: true })
    }
    if (b.acao === 'teste') return r(await gerarTesteMetas(u.empresa_id))
    if (b.acao !== 'salvar') return r({ erro: 'Ação inválida' }, 400)
    const dias = b.diasSemana, dest = b.destinatarios
    if (!Array.isArray(dias) || !dias.length || dias.some(x => !Number.isInteger(x) || x < 1 || x > 7) || typeof b.ativo !== 'boolean' || !Number.isInteger(b.hora) || typeof b.quinzenalAtivo !== 'boolean' || typeof b.mensalAtivo !== 'boolean' || !Number.isInteger(b.quinzenalHora) || !Number.isInteger(b.mensalHora) || (b.quinzenalHora as number) < 0 || (b.quinzenalHora as number) > 23 || (b.mensalHora as number) < 0 || (b.mensalHora as number) > 23 || (b.hora as number) < 0 || (b.hora as number) > 23 || !Array.isArray(dest) || dest.some(x => typeof x !== 'string')) return r({ erro: 'Entrada inválida' }, 400)
    const us = await db.from('usuarios').select('id').eq('empresa_id', u.empresa_id).in('id', dest.length ? dest : ['00000000-0000-0000-0000-000000000000'])
    if (us.error || (us.data || []).length !== new Set(dest).size) return r({ erro: 'Destinatário inválido' }, 400)
    const a = await db.from('metas_relatorios_config').upsert({ empresa_id: u.empresa_id, dias_semana: [...new Set(dias as number[])].sort(), ativo: b.ativo, hora: b.hora, quinzenal_ativo: b.quinzenalAtivo, quinzenal_hora: b.quinzenalHora, mensal_ativo: b.mensalAtivo, mensal_hora: b.mensalHora, updated_by: u.id, updated_at: new Date().toISOString() })
    if (a.error) throw Error()
    const off = await db.from('metas_relatorios_destinatarios').update({ ativo: false, updated_at: new Date().toISOString() }).eq('empresa_id', u.empresa_id)
    if (off.error) throw Error()
    if (dest.length) {
      const on = await db.from('metas_relatorios_destinatarios').upsert([...new Set(dest as string[])].map(id => ({ empresa_id: u.empresa_id, usuario_id: id, ativo: true, updated_at: new Date().toISOString() })))
      if (on.error) throw Error()
    }
    return r({ ok: true })
  } catch { return r({ erro: 'Não foi possível concluir' }, 500) }
}
