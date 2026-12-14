import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import type { UsuarioTenant } from '@/lib/tenantServer'
import { enviarTextoWhatsApp, iniciarConversaWhatsApp, normalizarTelefone } from '@/lib/whatsappServer'
import type { Alerta } from './diagnostico'

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export function montarResumo(resultado: { mes: string; regimes: { regime: string; total: number; cargaPct: number }[] }, alertas: Alerta[]) {
  const l = ['*Atlas · Resumo tributário diário* (competência ' + resultado.mes + ')', '']
  for (const r of resultado.regimes) l.push('• ' + r.regime + ': ' + brl(r.total) + ' (' + r.cargaPct.toFixed(2) + '%)')
  l.push('', alertas.length ? '*Alertas:*' : 'Sem alertas hoje.')
  for (const a of alertas) l.push((a.nivel === 'critico' ? '🔴 ' : a.nivel === 'atencao' ? '🟠 ' : '• ') + a.texto)
  l.push('', '_Estimativa; não substitui o contador._')
  return l.join('\n')
}

// Envia o resumo SOMENTE para o WhatsApp do Master que salvou as Premissas (opt-in), pelo único canal conectado.
export async function enviarResumoTributarioMaster(empresaId: string, masterId: string, texto: string): Promise<string> {
  const { data: u } = await db.from('usuarios').select('id,nome,role,empresa_id,whatsapp').eq('id', masterId).eq('empresa_id', empresaId).maybeSingle()
  if (!u || u.role !== 'master') return 'sem Master responsável'
  const telefone = normalizarTelefone(u.whatsapp as string)
  if (telefone.length < 12) return 'Master sem WhatsApp cadastrado'
  const canal = await db.from('atendimento_whatsapp_canais').select('id,numero_declarado').eq('empresa_id', empresaId).eq('ativo', true).eq('gateway_status', 'connected').limit(2)
  if (canal.error || (canal.data || []).length !== 1) return 'canal WhatsApp indisponível'
  if (normalizarTelefone(canal.data![0].numero_declarado as string) === telefone) return 'número conectado igual ao do Master'
  const ator = { id: u.id, nome: u.nome, role: u.role, empresa_id: u.empresa_id } as UsuarioTenant
  const conversa = await iniciarConversaWhatsApp(ator, { canalId: canal.data![0].id as string, tipo: 'contato', jid: `${telefone}@s.whatsapp.net`, telefone, nome: u.nome })
  await enviarTextoWhatsApp((conversa as { id: string }).id, texto, ator)
  return 'enviado'
}
