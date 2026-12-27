// Por qual número sai cada aviso do Atlas. O Master pode escolher um número só de envio; sem escolha, tudo segue como sempre.
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { enviarRelatorioWhatsApp, normalizarTelefone } from '@/lib/whatsappServer'
import type { UsuarioTenant } from '@/lib/tenantServer'

export type Aviso = 'metas' | 'tributario'
export type CanalAviso = { id: string; envio: boolean; numero: string }
export async function canalDoAviso(empresa: string, aviso: Aviso): Promise<CanalAviso> {
  const c = await db.from('whatsapp_envio_config').select('metas_canal_id,tributario_canal_id').eq('empresa_id', empresa).maybeSingle()
  if (c.error) throw Error('Não foi possível conferir por qual número enviar.')
  const id = aviso === 'metas' ? c.data?.metas_canal_id : c.data?.tributario_canal_id
  if (id) {
    const n = await db.from('whatsapp_canais_envio').select('id,numero_conectado,gateway_status,ativo,conexao_pausada').eq('empresa_id', empresa).eq('id', id).maybeSingle()
    // Nunca volta para o número da empresa por conta própria: quem abre aquele celular leria o relatório.
    if (n.error || !n.data?.ativo || n.data.conexao_pausada || n.data.gateway_status !== 'connected') throw Error('O número particular escolhido para este aviso não está conectado. Nada foi enviado.')
    return { id: n.data.id, envio: true, numero: normalizarTelefone(n.data.numero_conectado) }
  }
  const r = await db.from('atendimento_whatsapp_canais').select('id,numero_declarado,principal').eq('empresa_id', empresa).eq('ativo', true).eq('gateway_status', 'connected').limit(20)
  const l = r.data || [], canal = l.length === 1 ? l[0] : l.find(x => x.principal)
  if (r.error || !canal) throw Error('Nenhum número de WhatsApp do Atlas está conectado.')
  return { id: canal.id, envio: false, numero: normalizarTelefone(canal.numero_declarado) }
}

/** Fila do número só de envio: não cria conversa na central. */
export async function enfileirarEnvio(empresa: string, canal: CanalAviso, d: { telefone: string; texto?: string | null; usuarioId?: string | null; arquivo?: { caminho: string; nome: string } }) {
  if (!canal.envio) throw Error('Este número não é só de envio.')
  if (d.arquivo && !d.arquivo.caminho.startsWith(`${empresa}/saida/`)) throw Error('Arquivo inválido para esta empresa.')
  const r = await db.from('whatsapp_envios').insert({ empresa_id: empresa, canal_envio_id: canal.id, origem: 'relatorio', usuario_id: d.usuarioId || null, telefone: normalizarTelefone(d.telefone), tipo: d.arquivo ? 'document' : 'text', texto: d.texto || '', payload: d.arquivo ? { mediaPath: d.arquivo.caminho, fileName: d.arquivo.nome, mimeType: 'application/pdf' } : {} })
  if (r.error) throw Error('Não foi possível colocar o envio na fila.')
}
export async function enviarPdfAviso(ator: UsuarioTenant, canal: CanalAviso, d: { telefone: string; nome?: string | null; caminho: string; arquivo: string; tamanho: number; legenda: string }) {
  if (canal.envio) return enfileirarEnvio(ator.empresa_id, canal, { telefone: d.telefone, texto: d.legenda, arquivo: { caminho: d.caminho, nome: d.arquivo } })
  await enviarRelatorioWhatsApp(ator, { canalId: canal.id, telefone: d.telefone, nome: d.nome, mediaPath: d.caminho, fileName: d.arquivo, tamanho: d.tamanho, legenda: d.legenda })
}
