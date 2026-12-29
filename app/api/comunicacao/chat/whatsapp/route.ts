import { randomInt } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { ehMaster } from '@/lib/perfilAcesso'
import { configVoz, gastoVozMes, salvarConfigVoz } from '@/lib/voz/relatorios'
import { LIMITE_MAXIMO_USD } from '@/lib/voz/base'

export const dynamic = 'force-dynamic'
const json = (c: any, status = 200) => NextResponse.json(c, { status, headers: { 'Cache-Control': 'private, no-store' } })
const ok = <T extends { error: any }>(r: T) => { if (r.error) throw r.error; return r }
class Erro extends Error { constructor(m: string, public status = 400) { super(m) } }
const falha = (e: any) => { if (e instanceof Erro) return json({ error: e.message }, e.status); console.error('whatsapp particular', e?.message || e); return json({ error: 'Não foi possível concluir. Tente de novo.' }, 500) }

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  const E = u.empresa_id, M = ehMaster(u)
  try {
    const [p, c, n, pr, d, a] = await Promise.all([
      db.from('whatsapp_pessoas').select('usuario_id,telefone,receber_chat,esperar_abertura,receber_plantao,receber_demora').eq('empresa_id', E),
      db.from('whatsapp_envio_config').select('chat_ativo,metas_canal_id,tributario_canal_id').eq('empresa_id', E).maybeSingle(),
      db.from('whatsapp_canais_envio').select('id,usuario_id,nome,numero_conectado,gateway_status,conexao_pausada,gateway_qr_data_url,gateway_last_seen_at').eq('empresa_id', E).eq('ativo', true).order('created_at'),
      db.from('atendimento_whatsapp_canais').select('numero_conectado,numero_declarado,gateway_status').eq('empresa_id', E).eq('principal', true).eq('ativo', true).maybeSingle(),
      db.from('atendimento_whatsapp_distribuicao').select('responsavel_fora_horario_id,fora_horario_ativo,ativo,particular_ativo,particular_prazo_minutos').eq('empresa_id', E).maybeSingle(),
      db.rpc('atlas_apelidos', { p_empresa: E }),
    ])
    for (const r of [p, c, n, pr, d, a]) ok(r)
    const us = ok(await db.from('usuarios').select('id,nome').eq('empresa_id', E).order('nome')).data!, nome = new Map(us.map(x => [x.id, x.nome])), eu = p.data!.find(x => x.usuario_id === u.id)
    const voz = M ? await Promise.all([configVoz(E), gastoVozMes(E)]).then(([v, gasto]) => ({ metas: v.ativo && v.metas && v.usuarioId === u.id, leis: v.ativo && v.leis && v.usuarioId === u.id, outro: v.ativo && (v.metas || v.leis) && v.usuarioId !== u.id ? nome.get(v.usuarioId || '') || 'outra pessoa' : null, limite: v.limiteUsd, gasto })).catch(e => { console.error('voz dos relatorios', e); return null }) : null
    return json({
      master: M, chatAtivo: !!c.data?.chat_ativo, plantao: !!(d.data?.ativo && d.data.fora_horario_ativo && d.data.responsavel_fora_horario_id === u.id),
      numeroEmpresa: String(pr.data?.numero_conectado || pr.data?.numero_declarado || '').replace(/\D/g, '') || null, empresaConectada: pr.data?.gateway_status === 'connected',
      eu: { telefone: eu?.telefone || null, receber_chat: !!eu?.receber_chat, esperar_abertura: eu?.esperar_abertura !== false, receber_plantao: !!eu?.receber_plantao, receber_demora: !!eu?.receber_demora },
      demora: { ativo: !!(d.data?.ativo && d.data.particular_ativo), prazo: d.data?.particular_prazo_minutos || 10 },
      // De cada colega, só o @ e se recebe por lá. O número particular não aparece para ninguém.
      pessoas: us.filter(x => x.id !== u.id).map(x => ({ id: x.id, nome: x.nome, apelido: (a.data as any[]).find(y => y.usuario_id === x.id)?.apelido || null, recebe: !!p.data!.find(y => y.usuario_id === x.id)?.receber_chat })),
      // O QR vincula o aparelho: só para o dono do número ou para o Master.
      canais: n.data!.filter(x => M || x.usuario_id === u.id).map(({ gateway_qr_data_url: qr, ...x }) => ({ ...x, dono: nome.get(x.usuario_id) || '', meu: x.usuario_id === u.id, qr: x.gateway_status === 'qr' && !x.conexao_pausada ? qr : null })),
      ...(M ? { usuarios: us, metasCanal: c.data?.metas_canal_id || null, tributarioCanal: c.data?.tributario_canal_id || null, voz } : {}),
    })
  } catch (e) { return falha(e) }
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return json({ error: 'Não autenticado.' }, 401)
  const E = u.empresa_id, agora = new Date().toISOString()
  try {
    const b = await req.json().catch(() => null) || {}, acao = String(b.acao || '')
    if (acao === 'codigo') {
      const codigo = String(randomInt(0, 1e8)).padStart(8, '0')
      ok(await db.from('whatsapp_pessoas').upsert({ usuario_id: u.id, empresa_id: E, codigo, codigo_ate: new Date(Date.now() + 15 * 60000).toISOString(), updated_at: agora }, { onConflict: 'usuario_id' }))
      return json({ ok: true, codigo })
    }
    if (acao === 'preferencia') {
      if (!['receber_chat', 'esperar_abertura', 'receber_plantao', 'receber_demora'].includes(b.campo) || typeof b.valor !== 'boolean') throw new Erro('Opção inválida.')
      const r = ok(await db.from('whatsapp_pessoas').update({ [b.campo]: b.valor, updated_at: agora }).eq('empresa_id', E).eq('usuario_id', u.id).not('telefone', 'is', null).select('usuario_id'))
      if (!r.data!.length) throw new Erro('Confirme seu número primeiro.', 409); return json({ ok: true })
    }
    if (acao === 'esquecer') { ok(await db.from('whatsapp_pessoas').delete().eq('empresa_id', E).eq('usuario_id', u.id)); return json({ ok: true }) }

    if (!ehMaster(u)) throw new Erro('Só o Master muda esta parte.', 403)
    if (acao === 'empresa') {
      const campos: Record<string, unknown> = {}
      if (typeof b.chatAtivo === 'boolean') campos.chat_ativo = b.chatAtivo
      for (const [k, col] of [['metasCanal', 'metas_canal_id'], ['tributarioCanal', 'tributario_canal_id']] as const) if (k in b) {
        if (b[k] && !ok(await db.from('whatsapp_canais_envio').select('id').eq('empresa_id', E).eq('id', String(b[k])).eq('ativo', true).maybeSingle()).data) throw new Erro('Número não encontrado.', 404)
        campos[col] = b[k] || null
      }
      ok(await db.from('whatsapp_envio_config').upsert({ empresa_id: E, ...campos, atualizado_por: u.id, updated_at: agora }, { onConflict: 'empresa_id' })); return json({ ok: true })
    }
    if (acao === 'voz') {
      const limite = Number(b.limite)
      if (typeof b.metas !== 'boolean' || typeof b.leis !== 'boolean' || !Number.isFinite(limite) || limite < 1 || limite > LIMITE_MAXIMO_USD) throw new Erro(`Escolha um limite de 1 a ${LIMITE_MAXIMO_USD} dólares.`)
      if ((b.metas || b.leis) && !ok(await db.from('whatsapp_pessoas').select('telefone').eq('empresa_id', E).eq('usuario_id', u.id).not('telefone', 'is', null).maybeSingle()).data) throw new Erro('Confirme seu número primeiro.', 409)
      const k = ok(await db.from('whatsapp_envio_config').select('metas_canal_id,tributario_canal_id').eq('empresa_id', E).maybeSingle()).data
      if (b.metas && !k?.metas_canal_id || b.leis && !k?.tributario_canal_id) throw new Erro('Escolha antes um número particular para esse relatório. O áudio não sai pelo número da empresa.', 409)
      await salvarConfigVoz(E, { ...await configVoz(E), ativo: b.metas || b.leis, metas: b.metas, leis: b.leis, limiteUsd: limite, usuarioId: u.id }); return json({ ok: true })
    }
    if (acao === 'canal_criar') {
      const dono = ok(await db.from('usuarios').select('id,nome').eq('empresa_id', E).eq('id', String(b.usuarioId || u.id)).maybeSingle()).data; if (!dono) throw new Erro('Pessoa não encontrada.', 404)
      const r = await db.from('whatsapp_canais_envio').insert({ empresa_id: E, usuario_id: dono.id, nome: `Particular de ${dono.nome}`.slice(0, 60), criado_por: u.id })
      if (r.error?.code === '23505') throw new Erro('Essa pessoa já tem um número só para enviar.', 409); ok(r); return json({ ok: true })
    }
    if (['canal_conectar', 'canal_desconectar', 'canal_retirar'].includes(acao)) {
      const id = String(b.id || '')
      if (acao === 'canal_retirar') {
        const c = ok(await db.from('whatsapp_envio_config').select('metas_canal_id,tributario_canal_id').eq('empresa_id', E).maybeSingle()).data
        if (c && [c.metas_canal_id, c.tributario_canal_id].includes(id)) throw new Erro('Este número está escolhido para um relatório. Troque a escolha antes.', 409)
      }
      const r = ok(await db.from('whatsapp_canais_envio').update({ updated_at: agora, gateway_qr_data_url: null, ...(acao === 'canal_retirar' ? { ativo: false, gateway_status: 'offline' } : acao === 'canal_desconectar' ? { conexao_pausada: true, gateway_status: 'paused' } : { conexao_pausada: false, gateway_status: 'disconnected', gateway_reconnect_requested_at: agora }) }).eq('empresa_id', E).eq('id', id).select('id'))
      if (!r.data!.length) throw new Erro('Número não encontrado.', 404); return json({ ok: true })
    }
    throw new Erro('Ação inválida.')
  } catch (e) { return falha(e) }
}
