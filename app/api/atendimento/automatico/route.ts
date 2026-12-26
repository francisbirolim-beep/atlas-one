import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { autenticarTenantCentral } from '@/lib/atlasChatEntradaServer'
import { ehMaster } from '@/lib/perfilAcesso'
import { ehUuid } from '@/lib/atendimentoCentral'
import { AUTOMATICO_PADRAO, validarAutomatico, validarRegra } from '@/lib/atendimentoAutomatico'
import { listarAcessosCanaisAtendimento } from '@/lib/whatsappServer'

export const dynamic = 'force-dynamic'
const json = (c: any, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'no-store' } })
const ok = <T extends { error: any }>(r: T) => { if (r.error) throw r.error; return r }
const CAMPOS = Object.keys(AUTOMATICO_PADRAO).join(',') + ',rodizio_desde,encerrar_desde,avaliacao_desde'
async function entrar(req: NextRequest) {
  const u = await autenticarTenantCentral(req)
  return !u ? { r: json({ error: 'Não autenticado.' }, 401) } : !ehMaster(u) ? { r: json({ error: 'Só o Master muda o atendimento automático.' }, 403) } : { u }
}
export async function GET(req: NextRequest) {
  const { u, r } = await entrar(req); if (!u) return r!
  try {
    const [c, g] = await Promise.all([db.from('atendimento_automatico').select(CAMPOS).eq('empresa_id', u.empresa_id).maybeSingle(), db.from('atendimento_regras_automaticas').select('id,nome,ativo,condicoes,acoes').eq('empresa_id', u.empresa_id).order('created_at')]); ok(c); ok(g)
    const v = { ...AUTOMATICO_PADRAO, ...((c.data as any) || {}) }
    return json({ config: { ...v, encerrar_mensagem: v.encerrar_mensagem || '', avaliacao_mensagem: v.avaliacao_mensagem || AUTOMATICO_PADRAO.avaliacao_mensagem }, regras: g.data })
  } catch (e) { console.error('atendimento automatico', e); return json({ error: 'Não foi possível carregar.' }, 500) }
}
export async function POST(req: NextRequest) {
  const { u, r } = await entrar(req); if (!u) return r!
  const E = u.empresa_id, agora = new Date().toISOString(), b = await req.json().catch(() => null) || {}
  try {
    if (b.acao === 'config') {
      const { valor: v, erro } = validarAutomatico(b.config); if (!v) return json({ error: erro }, 400)
      if (v.rodizio_usuarios.length) {
        const [us, canal] = await Promise.all([db.from('usuarios').select('id,nome,role,empresa_id').eq('empresa_id', E).in('id', v.rodizio_usuarios), db.from('atendimento_whatsapp_canais').select('id,gateway_status').eq('empresa_id', E).eq('principal', true).eq('ativo', true).maybeSingle()]); ok(us); ok(canal)
        if (us.data!.length !== v.rodizio_usuarios.length) return json({ error: 'Há alguém no rodízio que não é da empresa.' }, 400)
        if (v.rodizio_ativo) {
          if (!canal.data || canal.data.gateway_status !== 'connected') return json({ error: 'Conecte o número principal antes de ligar o rodízio.' }, 409)
          // Quem não pode atender no número principal receberia conversa que não consegue responder.
          const sem: string[] = []
          for (const p of us.data!) { const a = await listarAcessosCanaisAtendimento(p as any) as any[]; if (!a.some(x => (x.canalId || x.canal_id || x.id) === canal.data!.id && x.atender)) sem.push(p.nome) }
          if (sem.length) return json({ error: `Sem permissão para atender no número principal: ${sem.join(', ')}. Libere em WhatsApp, Configurações.` }, 409)
        }
      }
      const antes = ok(await db.from('atendimento_automatico').select(CAMPOS).eq('empresa_id', E).maybeSingle()).data as any, desde = (k: string, campo: string, ligado: boolean) => ligado ? (antes?.[campo] && antes[k] || agora) : null
      ok(await db.from('atendimento_automatico').upsert({ ...v, empresa_id: E, rodizio_desde: desde('rodizio_desde', 'rodizio_ativo', v.rodizio_ativo), encerrar_desde: desde('encerrar_desde', 'encerrar_ativo', v.encerrar_ativo), avaliacao_desde: desde('avaliacao_desde', 'avaliacao_ativa', v.avaliacao_ativa), atualizado_por: u.id, updated_at: agora }, { onConflict: 'empresa_id' }))
      return json({ ok: true })
    }
    if (b.acao === 'regra_salvar') {
      const { regra, erro } = validarRegra(b); if (!regra) return json({ error: erro }, 400)
      const T = { atribuir: 'usuarios', equipe: 'atendimento_equipes', etiqueta_mais: 'atendimento_etiquetas' } as Record<string, string>
      for (const a of regra.acoes) if (T[a.tipo] && !ok(await db.from(T[a.tipo]).select('id').eq('empresa_id', E).eq('id', a.valor).maybeSingle()).data) return json({ error: 'Uma das ações aponta para algo que não existe mais.' }, 400)
      const campos = { ...regra, desde: regra.ativo ? agora : null, updated_at: agora }, t = db.from('atendimento_regras_automaticas')
      if (b.id && !ehUuid(b.id)) return json({ error: 'Regra inválida.' }, 400)
      const x = ok(await (b.id ? t.update(campos).eq('empresa_id', E).eq('id', b.id).select('id') : t.insert({ ...campos, empresa_id: E, criado_por: u.id }).select('id')))
      return x.data?.length ? json({ ok: true }) : json({ error: 'Regra não encontrada.' }, 404)
    }
    if (b.acao === 'regra_apagar' && ehUuid(b.id)) { ok(await db.from('atendimento_regras_automaticas').delete().eq('empresa_id', E).eq('id', b.id)); return json({ ok: true }) }
    return json({ error: 'Ação inválida.' }, 400)
  } catch (e) { console.error('atendimento automatico', e); return json({ error: 'Não foi possível salvar. Tente de novo.' }, 500) }
}
