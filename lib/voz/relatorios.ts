import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { canalDoAviso } from '@/lib/whatsappAvisos'
import { MODELOS_VOZ, chaveVoz, inicioDoMes, lerConfigVoz, type ConfigVoz } from './base'

export type AvisoVoz = 'metas' | 'leis'
export async function configVoz(empresa: string): Promise<ConfigVoz> {
  const { data, error } = await db.from('configuracoes_gerais').select('valor').eq('empresa_id', empresa).eq('chave', chaveVoz(empresa)).maybeSingle()
  if (error) throw error
  return lerConfigVoz(data?.valor)
}
export async function salvarConfigVoz(empresa: string, c: ConfigVoz) {
  const { error } = await db.from('configuracoes_gerais').upsert({ chave: chaveVoz(empresa), empresa_id: empresa, valor: JSON.stringify(c), updated_at: new Date().toISOString() }, { onConflict: 'chave' })
  if (error) throw error
}
export async function gastoVozMes(empresa: string, agora = new Date()): Promise<number> {
  const { data, error } = await db.from('audios_voz').select('custo_usd').eq('empresa_id', empresa).gte('iniciado_em', inicioDoMes(agora)).limit(1000)
  if (error) throw error
  return (data || []).reduce((s, x) => s + Number(x.custo_usd), 0)
}
/** Quem recebe em áudio e por onde. Só para o Master que ligou, no número que ele confirmou, e nunca pelo número da empresa. */
export async function destinoVoz(empresa: string, aviso: AvisoVoz) {
  const c = await configVoz(empresa)
  if (!c.ativo || !c[aviso] || !c.usuarioId) return null
  const [u, p] = await Promise.all([
    db.from('usuarios').select('nome,role').eq('empresa_id', empresa).eq('id', c.usuarioId).maybeSingle(),
    db.from('whatsapp_pessoas').select('telefone').eq('empresa_id', empresa).eq('usuario_id', c.usuarioId).maybeSingle(),
  ])
  if (u.error || p.error) throw u.error || p.error
  if (u.data?.role !== 'master' || !p.data?.telefone) return null
  const canal = await canalDoAviso(empresa, aviso === 'metas' ? 'metas' : 'tributario')
  return canal.envio ? { config: c, usuarioId: c.usuarioId, nome: String(u.data.nome || ''), telefone: String(p.data.telefone), canal } : null
}
export type DestinoVoz = NonNullable<Awaited<ReturnType<typeof destinoVoz>>>
export async function pedirAudio(empresa: string, d: DestinoVoz, roteiro: string, legenda = '') {
  if (!MODELOS_VOZ[d.config.modelo]) throw Error('Voz não permitida.')
  const { error } = await db.from('audios_voz').insert({ empresa_id: empresa, usuario_id: d.usuarioId, canal_envio_id: d.canal.id, telefone: d.telefone, roteiro: roteiro.slice(0, 2000), legenda, modelo: d.config.modelo, voz: d.config.voz })
  if (error) throw error
}
