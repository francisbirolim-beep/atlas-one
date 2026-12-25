import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { dataValida, jornadaNaData, type DiaJornada } from '@/lib/rhJornada'
import { autorizarRH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
type Linha = { id: string; rh_pessoa_id: string; vigente_desde: string; turno_id: string | null; turno_nome: string | null; dias: DiaJornada[]; tolerancia_min: number }
const partes = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))

// Lança o mesmo turno para vários funcionários ou, com manter, confirma o horário que cada um já tinha.
export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  const empresa = a.u.empresa_id
  try {
    const b = await req.json(), desde = textoRH(b.vigente_desde, 10), manter = b.manter === true
    const ids: string[] = Array.isArray(b.pessoas) ? [...new Set(b.pessoas as string[])] : []
    if (!ids.length || ids.length > 500 || !ids.every(uuidRH)) return erroRH('Escolha de 1 a 500 funcionários.')
    if (!dataValida(desde)) return erroRH('Informe a data em que o horário começa a valer.')
    if (!manter && !uuidRH(b.turno_id)) return erroRH('Turno inválido.')

    let achadas = 0; const atuais: Linha[] = []
    for (const p of partes(ids, 100)) {
      const r = await supabaseAdmin.from('rh_pessoas').select('id').eq('empresa_id', empresa).eq('tipo', 'funcionario').eq('ativo', true).in('id', p)
      if (r.error) throw r.error
      achadas += (r.data || []).length
    }
    if (achadas !== ids.length) return erroRH('Algum funcionário não foi encontrado ou está inativo. Atualize a tela.', 404)
    for (const p of partes(ids, 20)) {
      const r = await supabaseAdmin.from('rh_jornadas').select('id,rh_pessoa_id,vigente_desde,turno_id,turno_nome,dias,tolerancia_min').eq('empresa_id', empresa).is('cancelada_em', null).lte('vigente_desde', desde).in('rh_pessoa_id', p).order('vigente_desde', { ascending: false }).limit(1000)
      if (r.error) throw r.error
      atuais.push(...((r.data || []) as Linha[]))
    }
    const autor = { empresa_id: empresa, vigente_desde: desde, criado_por_id: a.u.id, criado_por_nome: a.u.nome }
    const mesmaData = atuais.filter(j => j.vigente_desde === desde)
    let novas: Record<string, unknown>[] = []
    if (manter) {
      // Quem já tem lançamento nesta data está decidido; quem nunca teve horário precisa de um, não há o que manter.
      for (const id of ids) {
        const j = jornadaNaData(atuais.filter(x => x.rh_pessoa_id === id), desde)
        if (!j) return erroRH('Há funcionário sem horário anterior. Defina o horário dele.', 409)
        if (j.vigente_desde !== desde) novas.push({ ...autor, rh_pessoa_id: id, turno_id: j.turno_id, turno_nome: j.turno_nome, dias: j.dias, tolerancia_min: j.tolerancia_min, motivo: 'Horário mantido' })
      }
    } else {
      const t = await supabaseAdmin.from('rh_turnos').select('id,nome,dias,tolerancia_min').eq('empresa_id', empresa).eq('id', b.turno_id).eq('ativo', true).maybeSingle()
      if (t.error) throw t.error
      if (!t.data) return erroRH('Turno não encontrado ou inativo.', 404)
      const turno = t.data
      novas = ids.map(id => ({ ...autor, rh_pessoa_id: id, turno_id: turno.id, turno_nome: turno.nome, dias: turno.dias, tolerancia_min: turno.tolerancia_min, motivo: textoRH(b.motivo, 300) || null }))
    }
    if (!novas.length) return okRH({ gravados: 0 })

    const trocar = manter ? [] : mesmaData.map(j => j.id), quando = new Date().toISOString(), trocados: string[] = []
    const desfazer = async () => { for (const p of partes(trocados, 100)) { const r = await supabaseAdmin.from('rh_jornadas').update({ cancelada_em: null, cancelada_por_id: null, cancelada_por_nome: null }).eq('empresa_id', empresa).in('id', p); if (r.error) console.error('RH jornadas lote: não desfez', r.error) } }
    for (const p of partes(trocar, 100)) {
      const r = await supabaseAdmin.from('rh_jornadas').update({ cancelada_em: quando, cancelada_por_id: a.u.id, cancelada_por_nome: a.u.nome }).eq('empresa_id', empresa).is('cancelada_em', null).in('id', p)
      if (r.error) { await desfazer(); throw r.error }
      trocados.push(...p)
    }
    // Um insert só: ou entram todos, ou nenhum.
    const { error } = await supabaseAdmin.from('rh_jornadas').insert(novas)
    if (error) {
      await desfazer()
      if (error.code === '23505') return erroRH('Alguém lançou horário para esta data agora mesmo. Atualize a tela e confira.', 409)
      throw error
    }
    return okRH({ gravados: novas.length }, 201)
  } catch (e) { console.error('RH jornadas lote POST', e); return erroRH('Não foi possível salvar os horários. Nenhum foi alterado.', 500) }
}
