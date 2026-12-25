import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { dataValida, hojeBrasil } from '@/lib/rhJornada'
import { autorizarRH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Registra a saída: sai das listas, para de bater ponto e o login só do ponto é bloqueado. Nada é apagado.
export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  const e = a.u.empresa_id
  try {
    const b = await req.json().catch(() => ({})), data = textoRH(b?.data, 10)
    if (!uuidRH(b?.rh_pessoa_id)) return erroRH('Colaborador inválido.')
    if (!dataValida(data)) return erroRH('Informe o último dia de trabalho.')
    if (data > hojeBrasil()) return erroRH('Registre a saída no último dia de trabalho ou depois dele.')
    const p = await supabaseAdmin.from('rh_pessoas').select('id,data_admissao,usuario_id').eq('empresa_id', e).eq('id', b.rh_pessoa_id).maybeSingle()
    if (p.error) throw p.error
    if (!p.data) return erroRH('Colaborador não encontrado.', 404)
    if (p.data.data_admissao && data < p.data.data_admissao) return erroRH('A saída não pode ser antes da admissão.')
    if (p.data.usuario_id === a.u.id) return erroRH('Você não pode registrar a sua própria saída.', 403)
    const agora = new Date().toISOString(), r = await supabaseAdmin.from('rh_pessoas').update({ ativo: false, data_desligamento: data, motivo_desligamento: textoRH(b.motivo, 300) || null, desligado_por_nome: a.u.nome, updated_at: agora }).eq('empresa_id', e).eq('id', p.data.id)
    if (r.error) throw r.error

    // O cadastro já está encerrado. Se o corte do ponto falhar, a tela avisa em vez de fingir que deu certo.
    let ponto = true
    // A folha vai até o último dia de trabalho, mesmo quando a saída é registrada depois.
    const ultimo = new Date(data + 'T23:59:59-03:00').toISOString(), fimPonto = ultimo < agora ? ultimo : agora
    try {
      const l = await supabaseAdmin.from('atlas_ponto_logins').update({ ativo: false, desativado_em: agora }).eq('empresa_id', e).eq('rh_pessoa_id', p.data.id).eq('ativo', true).select('usuario_id')
      if (l.error) throw l.error
      const q = await supabaseAdmin.from('rh_ponto_participantes').update({ ativo: false, encerrado_em: fimPonto }).eq('empresa_id', e).eq('rh_pessoa_id', p.data.id).eq('ativo', true).select('usuario_id')
      if (q.error) throw q.error
      const usuarios = [...new Set([...l.data!, ...q.data!].map(x => x.usuario_id))]
      if (usuarios.length) { const d = await supabaseAdmin.from('rh_ponto_aparelhos').update({ ativo: false, updated_at: agora }).eq('empresa_id', e).in('usuario_id', usuarios); if (d.error) throw d.error }
      for (const x of l.data!) { const s = await supabaseAdmin.auth.admin.updateUserById(x.usuario_id, { ban_duration: '876000h' }); if (s.error) throw s.error }
    } catch (x) { console.error('RH desligamento: ponto', x); ponto = false }
    const u = p.data.usuario_id ? await supabaseAdmin.from('usuarios').select('nome').eq('empresa_id', e).eq('id', p.data.usuario_id).maybeSingle() : null
    return okRH({ ponto, loginAtlas: u?.data?.nome || null })
  } catch (x) { console.error('RH desligamento POST', x); return erroRH('Não foi possível registrar a saída.', 500) }
}
