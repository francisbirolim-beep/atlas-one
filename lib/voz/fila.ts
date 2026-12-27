import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { MODELOS_VOZ, cabeNoLimite, chaveVoz, inicioDoMes, lerLimiteVoz, wavParaMp3 } from './base'

const BUCKET = 'whatsapp-midia', URL_VOZ = 'https://ai-gateway.vercel.sh/v4/ai/speech-model', MIN = 60_000
class SemAcesso extends Error {}

async function gerar(a: { roteiro: string; modelo: string; voz: string; instrucoes: string | null }, token: string) {
  const m = MODELOS_VOZ[a.modelo]
  const r = await fetch(URL_VOZ, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(150_000),
    headers: { Authorization: `Bearer ${token}`, 'ai-gateway-protocol-version': '0.0.1', 'ai-speech-model-specification-version': '4', 'ai-model-id': a.modelo, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: a.roteiro, voice: a.voz, outputFormat: m.formato, ...(m.instrucoes && a.instrucoes ? { instructions: a.instrucoes } : {}), ...(m.idioma ? { language: 'pt' } : {}) }),
  })
  if (!r.ok) {
    const t = (await r.text().catch(() => '')).slice(0, 300)
    // Sem crédito, sem permissão ou limite de uso: nada foi cobrado, dá para tentar depois.
    if ([401, 402, 403, 429].includes(r.status)) throw new SemAcesso(`HTTP ${r.status}: ${t}`)
    throw Error(`HTTP ${r.status}: ${t}`)
  }
  const j = await r.json(), b = Buffer.from(String(j?.audio || ''), 'base64')
  if (b.length < 500) throw Error('A voz não devolveu áudio.')
  return m.formato === 'wav' ? wavParaMp3(b) : { mp3: b, segundos: null }
}

/** Um áudio por vez. Cada um é gerado uma vez só: falha depois de chamar a voz não repete sozinha, para não cobrar de novo. */
export async function processarFilaVoz(token: string, agora = new Date()) {
  const iso = agora.toISOString(), antes = (min: number) => new Date(agora.getTime() - min * MIN).toISOString()
  await db.from('audios_voz').update({ status: 'erro', erro: 'Interrompido durante a geração.' }).eq('status', 'gerando').lt('iniciado_em', antes(10))
  await db.from('audios_voz').update({ status: 'erro', erro: 'Venceu sem conseguir gerar.' }).eq('status', 'pendente').lt('created_at', antes(3 * 24 * 60))
  const { data: a, error } = await db.from('audios_voz').select('*').eq('status', 'pendente').lte('tentar_em', iso).order('created_at').limit(1).maybeSingle()
  if (error) throw error
  if (!a) return { feito: 0 }
  const fechar = (v: Record<string, unknown>) => db.from('audios_voz').update(v).eq('id', a.id)
  const m = MODELOS_VOZ[a.modelo]
  if (!m) { await fechar({ status: 'erro', erro: 'Voz não permitida.' }); return { feito: 0 } }
  const [cfg, gastos] = await Promise.all([
    db.from('configuracoes_gerais').select('valor').eq('empresa_id', a.empresa_id).eq('chave', chaveVoz(a.empresa_id)).maybeSingle(),
    db.from('audios_voz').select('custo_usd').eq('empresa_id', a.empresa_id).gte('iniciado_em', inicioDoMes(agora)).limit(1000),
  ])
  if (cfg.error || gastos.error) throw cfg.error || gastos.error
  const custo = m.custo(a.roteiro.length), gasto = (gastos.data || []).reduce((s, x) => s + Number(x.custo_usd), 0)
  if (!cabeNoLimite(lerLimiteVoz(cfg.data?.valor), gasto, custo)) { await fechar({ status: 'erro', erro: 'Passaria do limite de gasto do mês.' }); return { feito: 0 } }
  // O custo entra antes da chamada: conta mesmo se algo falhar no meio.
  const t = await db.from('audios_voz').update({ status: 'gerando', iniciado_em: iso, custo_usd: custo, erro: null }).eq('id', a.id).eq('status', 'pendente').select('id')
  if (t.error) throw t.error
  if (!t.data?.length) return { feito: 0 }
  try {
    const { mp3, segundos } = await gerar(a, token)
    const caminho = `${a.empresa_id}/saida/${iso.slice(0, 7)}/voz/${a.id}.mp3`
    const up = await db.storage.from(BUCKET).upload(caminho, mp3, { contentType: 'audio/mpeg', upsert: true })
    if (up.error) throw Error('Não foi possível guardar o áudio.')
    const fila = [...(a.legenda ? [{ tipo: 'text', texto: a.legenda, payload: {} }] : []), { tipo: 'audio', texto: '', payload: { mediaPath: caminho, mimeType: 'audio/mpeg', ptt: false } }]
    const e = await db.from('whatsapp_envios').insert(fila.map((x, i) => ({ ...x, empresa_id: a.empresa_id, canal_envio_id: a.canal_envio_id, origem: 'relatorio', usuario_id: a.usuario_id, telefone: a.telefone, created_at: new Date(Date.now() + i * 1000).toISOString() })))
    if (e.error) throw Error('Não foi possível colocar o áudio na fila de envio.')
    await fechar({ status: 'pronto', segundos, media_path: caminho })
    return { feito: 1 }
  } catch (e) {
    const erro = (e instanceof Error ? e.message : 'Falha').slice(0, 400)
    if (e instanceof SemAcesso) await fechar({ status: 'pendente', custo_usd: 0, iniciado_em: null, tentar_em: new Date(agora.getTime() + 5 * MIN).toISOString(), erro })
    else await fechar({ status: 'erro', erro })
    console.error('voz dos relatorios', erro)
    return { feito: 0 }
  }
}
