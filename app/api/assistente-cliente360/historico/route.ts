import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { chaveFrequente, rotuloIntencao } from '@/lib/assistenteHistorico'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Histórico do Assistente do Cliente 360 — só o Master (regra do Francis, 21/12/2026).
// Mostra, por usuário, o que perguntou, para qual cliente, e as perguntas que mais repete.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const json = (r: unknown, status = 200) => NextResponse.json(r, { status, headers: { 'Cache-Control': 'private, no-store' } })

export async function GET(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return json({ error: 'Não autenticado.' }, 401)
  if (usuario.role !== 'master') return json({ error: 'Somente o Master vê o histórico do assistente.' }, 403)
  const sp = req.nextUrl.searchParams
  const dias = Math.min(365, Math.max(1, Number(sp.get('dias')) || 90))
  const usuarioId = uuid.test(sp.get('usuarioId') || '') ? String(sp.get('usuarioId')) : ''
  const clienteId = uuid.test(sp.get('clienteId') || '') ? String(sp.get('clienteId')) : ''
  const desde = new Date(Date.now() - dias * 86400000).toISOString()
  try {
    let q = supabaseAdmin.from('assistente_cliente360_mensagens')
      .select('id,usuario_id,usuario_nome,cliente_id,cliente_nome,pergunta,pergunta_normalizada,intencao,origem,resposta,created_at')
      .eq('empresa_id', usuario.empresa_id).gte('created_at', desde).order('created_at', { ascending: false }).limit(5000)
    if (usuarioId) q = q.eq('usuario_id', usuarioId)
    if (clienteId) q = q.eq('cliente_id', clienteId)
    const { data, error } = await q
    if (error) throw error
    const linhas = (data || []) as any[]

    type Freq = { chave: string; rotulo: string; exemplo: string; vezes: number; clientes: Set<string>; ultima: string }
    type Resumo = { usuario_id: string; nome: string; total: number; ia: number; bloqueadas: number; sem_resposta: number; clientes: Set<string>; ultima: string; freq: Map<string, Freq> }
    const porUsuario = new Map<string, Resumo>()
    for (const m of linhas) {
      const u = porUsuario.get(m.usuario_id) || { usuario_id: m.usuario_id, nome: m.usuario_nome || 'Usuário', total: 0, ia: 0, bloqueadas: 0, sem_resposta: 0, clientes: new Set<string>(), ultima: m.created_at, freq: new Map<string, Freq>() }
      u.total++
      if (m.origem === 'ia') u.ia++
      if (m.origem === 'bloqueada') u.bloqueadas++
      if (m.origem === 'sem_resposta') u.sem_resposta++
      if (m.cliente_nome) u.clientes.add(m.cliente_nome)
      const chave = chaveFrequente(m.intencao, m.pergunta_normalizada)
      const f = u.freq.get(chave) || { chave, rotulo: rotuloIntencao(m.intencao) || m.pergunta, exemplo: m.pergunta, vezes: 0, clientes: new Set<string>(), ultima: m.created_at }
      f.vezes++
      if (m.cliente_nome) f.clientes.add(m.cliente_nome)
      u.freq.set(chave, f)
      porUsuario.set(m.usuario_id, u)
    }
    const usuarios = [...porUsuario.values()].sort((a, b) => b.total - a.total).map(u => ({
      usuario_id: u.usuario_id, nome: u.nome, total: u.total, ia: u.ia, bloqueadas: u.bloqueadas, sem_resposta: u.sem_resposta,
      clientes: u.clientes.size, ultima: u.ultima,
      frequentes: [...u.freq.values()].sort((a, b) => b.vezes - a.vezes).slice(0, 10).map(f => ({ rotulo: f.rotulo, exemplo: f.exemplo, vezes: f.vezes, clientes: [...f.clientes].slice(0, 8), ultima: f.ultima })),
    }))
    const mensagens = linhas.slice(0, 300).map(m => ({ id: m.id, usuario_id: m.usuario_id, usuario_nome: m.usuario_nome, cliente_id: m.cliente_id, cliente_nome: m.cliente_nome, pergunta: m.pergunta, origem: m.origem, intencao: rotuloIntencao(m.intencao), resposta: String(m.resposta?.texto || '').slice(0, 600), created_at: m.created_at }))
    return json({ ok: true, dias, total: linhas.length, limitado: linhas.length >= 5000, usuarios, mensagens })
  } catch (e) {
    console.error('Histórico do assistente (Master)', e)
    return json({ error: 'Não foi possível carregar o histórico.' }, 500)
  }
}
