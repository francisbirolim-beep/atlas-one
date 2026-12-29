import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { listarSetores, quemPodeAtender } from '@/lib/whatsappSetoresServer'

export const dynamic = 'force-dynamic'
const json = (c: unknown, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const prazo = (v: unknown) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 240 ? n : null }

// Qualquer pessoa do atendimento vê os setores (para transferir e cadastrar); só o Master muda.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  try {
    const [setores, pessoas] = await Promise.all([listarSetores(u.empresa_id), quemPodeAtender(u.empresa_id)])
    if (u.role !== 'master') return json({ setores, pessoas })
    const [d, w] = await Promise.all([
      db.from('atendimento_whatsapp_distribuicao').select('ativo,particular_ativo,particular_prazo_minutos').eq('empresa_id', u.empresa_id).maybeSingle(),
      db.from('whatsapp_pessoas').select('usuario_id,receber_demora').eq('empresa_id', u.empresa_id).not('telefone', 'is', null),
    ])
    if (d.error || w.error) throw d.error || w.error
    // Só se a pessoa confirmou e ligou. O número particular não aparece para ninguém.
    const estado = (id: string) => { const x = w.data!.find(y => y.usuario_id === id); return !x ? 'sem_numero' : x.receber_demora ? 'recebe' : 'desligado' }
    return json({ setores, pessoas: pessoas.map(p => ({ ...p, particular: estado(p.id) })), distribuicao: !!d.data?.ativo, particular: { ativo: !!d.data?.particular_ativo, prazo: d.data?.particular_prazo_minutos || 10 } })
  } catch (e) { console.error('setores do atendimento', e); return json({ error: 'Não foi possível carregar os setores.' }, 500) }
}

export async function PUT(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  if (u.role !== 'master') return json({ error: 'Só o Master muda os setores.' }, 403)
  try {
    const b = await req.json().catch(() => null), E = u.empresa_id, agora = new Date().toISOString()
    if (!b || !Array.isArray(b.setores) || b.setores.length > 20) return json({ error: 'Lista de setores inválida.' }, 400)
    const nomes = new Set<string>(), atuais = await listarSetores(E), pessoas = new Set((await quemPodeAtender(E)).map(p => p.id)), linhas: any[] = []
    for (const [ordem, s] of b.setores.entries()) {
      const nome = String(s?.nome || '').trim().replace(/\s+/g, ' '), responsavel = s?.responsavel_id ? String(s.responsavel_id) : null
      if (nome.length < 2 || nome.length > 40) return json({ error: 'Cada setor precisa de um nome, com até 40 letras.' }, 400)
      if (nomes.has(nome.toLowerCase())) return json({ error: `O setor ${nome} está repetido.` }, 400)
      nomes.add(nome.toLowerCase())
      if (responsavel && !pessoas.has(responsavel)) return json({ error: `Quem você escolheu em ${nome} ainda não pode atender o número principal. Libere em "Equipe e permissões".` }, 400)
      const p = s?.prazo_minutos == null || s.prazo_minutos === '' ? null : prazo(s.prazo_minutos)
      if (s?.prazo_minutos != null && s.prazo_minutos !== '' && !p) return json({ error: `O prazo de ${nome} deve ser de 1 a 240 minutos.` }, 400)
      if (s?.id && !atuais.some(a => a.id === s.id)) return json({ error: 'Os setores mudaram em outra tela. Recarregue a página.' }, 409)
      linhas.push({ id: s?.id && uuid.test(s.id) ? s.id : crypto.randomUUID(), empresa_id: E, nome, responsavel_id: responsavel, prazo_minutos: p, ordem, updated_at: agora })
    }
    const minutos = prazo(b.particular?.prazo)
    if (!minutos) return json({ error: 'O prazo deve ser de 1 a 240 minutos.' }, 400)
    const sobra = atuais.filter(a => !linhas.some(l => l.id === a.id)).map(a => a.id)
    if (sobra.length) { const r = await db.from('atendimento_setores').delete().eq('empresa_id', E).in('id', sobra); if (r.error) throw r.error }
    if (linhas.length) { const r = await db.from('atendimento_setores').upsert(linhas, { onConflict: 'id' }); if (r.error) throw r.error }
    // Sem mexer em updated_at: ele marca desde quando as outras regras valem.
    const d = await db.from('atendimento_whatsapp_distribuicao').update({ particular_ativo: b.particular?.ativo === true, particular_prazo_minutos: minutos }).eq('empresa_id', E).select('empresa_id')
    if (d.error) throw d.error
    if (!d.data!.length && b.particular?.ativo === true) return json({ error: 'Setores salvos. Para ligar o aviso no particular, antes escolha e salve o primeiro atendimento, acima.' }, 409)
    return json({ ok: true })
  } catch (e) { console.error('salvar setores do atendimento', e); return json({ error: 'Não foi possível salvar os setores.' }, 500) }
}
