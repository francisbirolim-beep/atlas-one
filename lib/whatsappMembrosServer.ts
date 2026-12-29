import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { nomeDePessoa, telefoneLegivel } from '@/lib/whatsappIdentidadeContato'
import type { MembroGrupo } from '@/lib/whatsappMencoes'

const digitos = (v: unknown) => String(v || '').replace(/\D/g, '')
const chave = (v: unknown) => { const n = digitos(v), s = n.startsWith('55') ? n : '55' + n; return n.length < 10 ? '' : s.slice(0, 4) + s.slice(-8) } // com ou sem o nono dígito

/** Quem está no grupo, com o melhor nome conhecido: usuário do Atlas, agenda do número ou perfil de quem já escreveu. */
export async function membrosDoGrupo(conversa: { id: string; empresa_id: string; whatsapp_canal_id?: string | null; whatsapp_chat_jid?: string | null }): Promise<MembroGrupo[]> {
  const E = conversa.empresa_id
  const { data: g, error } = await db.from('atendimento_whatsapp_grupos').select('membros').eq('empresa_id', E).eq('whatsapp_canal_id', conversa.whatsapp_canal_id!).eq('grupo_jid', conversa.whatsapp_chat_jid!).eq('ativo', true).maybeSingle()
  if (error) throw error
  const membros = (Array.isArray(g?.membros) ? g!.membros : []) as { jid?: string; telefone?: string }[]
  if (!membros.length) return []
  const tels = membros.map(m => digitos(m.telefone)).filter(Boolean)
  const [us, ps, ag, ms, canal] = await Promise.all([
    db.from('usuarios').select('id,nome,whatsapp').eq('empresa_id', E),
    db.from('whatsapp_pessoas').select('usuario_id,telefone').eq('empresa_id', E).not('telefone', 'is', null),
    tels.length ? db.from('atendimento_whatsapp_contatos').select('telefone,nome').eq('empresa_id', E).eq('whatsapp_canal_id', conversa.whatsapp_canal_id!).in('telefone', tels) : Promise.resolve({ data: [], error: null } as any),
    db.from('atendimento_mensagens').select('payload').eq('empresa_id', E).eq('conversa_id', conversa.id).eq('direcao', 'entrada').order('created_at', { ascending: false }).limit(300),
    db.from('atendimento_whatsapp_canais').select('numero_conectado,numero_declarado').eq('id', conversa.whatsapp_canal_id!).maybeSingle(),
  ])
  for (const r of [us, ps, ag, ms, canal]) if (r.error) throw r.error
  const proprio = chave(canal.data?.numero_conectado || canal.data?.numero_declarado), usuario = new Map<string, { id: string; nome: string }>(), agenda = new Map<string, string>(), perfil = new Map<string, string>()
  for (const u of us.data!) if (chave(u.whatsapp)) usuario.set(chave(u.whatsapp), u)
  for (const p of ps.data!) { const u = us.data!.find(x => x.id === p.usuario_id); if (u) usuario.set(chave(p.telefone), u) } // o confirmado vale mais
  for (const a of ag.data || []) if (nomeDePessoa(a.nome)) agenda.set(chave(a.telefone), nomeDePessoa(a.nome))
  for (const m of ms.data!) { const p = m.payload as any, k = chave(p?.participanteTelefone), n = nomeDePessoa(p?.participanteNome); if (k && n && !perfil.has(k)) perfil.set(k, n) }
  const vistos = new Map<string, number>()
  return membros.filter(m => m.jid && chave(m.telefone) !== proprio).map(m => {
    const k = chave(m.telefone), u = usuario.get(k), nome = u?.nome || agenda.get(k) || perfil.get(k) || telefoneLegivel(digitos(m.telefone)) || 'Participante'
    // Dois com o mesmo nome: o final do telefone diferencia.
    const vez = vistos.get(nome.toLowerCase()) || 0; vistos.set(nome.toLowerCase(), vez + 1)
    return { jid: String(m.jid), nome: vez ? `${nome} ${digitos(m.telefone).slice(-4)}` : nome, telefone: digitos(m.telefone) || null, usuarioId: u?.id || null }
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
}
