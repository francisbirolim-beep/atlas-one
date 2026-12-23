import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { dataValida, lerDias, lerTolerancia } from '@/lib/rhJornada'
import { autorizarRH, erroRH, okRH, pessoaDaEmpresa, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const COLUNAS = 'id,rh_pessoa_id,vigente_desde,turno_id,turno_nome,dias,tolerancia_min,motivo,criado_por_nome,created_at'

// Com ?pessoa= traz o histórico de um colaborador; sem, o de todos (para a lista).
export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, false); if (a.negado) return a.negado
  const pessoa = req.nextUrl.searchParams.get('pessoa')
  if (pessoa && !uuidRH(pessoa)) return erroRH('Colaborador inválido.')
  let q = supabaseAdmin.from('rh_jornadas').select(COLUNAS).eq('empresa_id', a.u.empresa_id).is('cancelada_em', null)
  if (pessoa) q = q.eq('rh_pessoa_id', pessoa)
  const { data, error } = await q.order('vigente_desde', { ascending: false }).limit(1000)
  if (error) { console.error('RH jornadas GET', error); return erroRH('Não foi possível carregar os horários.', 500) }
  return okRH({ jornadas: data || [] })
}

export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json(), desde = textoRH(b.vigente_desde, 10), tolerancia = lerTolerancia(b.tolerancia_min), { dias, erro } = lerDias(b.dias)
    if (!uuidRH(b.rh_pessoa_id)) return erroRH('Colaborador inválido.')
    if (!dataValida(desde)) return erroRH('Informe a data em que o horário começa a valer.')
    if (!dias) return erroRH(erro!)
    if (tolerancia === null) return erroRH('A tolerância deve ficar entre 0 e 15 minutos.')
    if (!(await pessoaDaEmpresa(b.rh_pessoa_id, a.u.empresa_id))) return erroRH('Colaborador não encontrado.', 404)
    let turno: { id: string; nome: string } | null = null
    if (b.turno_id) {
      if (!uuidRH(b.turno_id)) return erroRH('Turno inválido.')
      const t = await supabaseAdmin.from('rh_turnos').select('id,nome').eq('empresa_id', a.u.empresa_id).eq('id', b.turno_id).maybeSingle()
      if (t.error) throw t.error
      if (!t.data) return erroRH('Turno não encontrado.', 404)
      turno = t.data
    }
    const { data, error } = await supabaseAdmin.from('rh_jornadas').insert({
      empresa_id: a.u.empresa_id, rh_pessoa_id: b.rh_pessoa_id, vigente_desde: desde, turno_id: turno?.id ?? null, turno_nome: turno?.nome ?? null,
      dias, tolerancia_min: tolerancia, motivo: textoRH(b.motivo, 300) || null, criado_por_id: a.u.id, criado_por_nome: a.u.nome,
    }).select(COLUNAS).single()
    if (error) { if (error.code === '23505') return erroRH('Já existe um horário começando nessa data. Cancele o anterior antes de lançar outro.', 409); throw error }
    return okRH({ jornada: data }, 201)
  } catch (e) { console.error('RH jornadas POST', e); return erroRH('Não foi possível salvar o horário.', 500) }
}

// Cancela um lançamento errado. O registro fica guardado com quem cancelou e quando.
export async function DELETE(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  const id = req.nextUrl.searchParams.get('id')
  if (!uuidRH(id)) return erroRH('Horário inválido.')
  const { data, error } = await supabaseAdmin.from('rh_jornadas')
    .update({ cancelada_em: new Date().toISOString(), cancelada_por_id: a.u.id, cancelada_por_nome: a.u.nome })
    .eq('empresa_id', a.u.empresa_id).eq('id', id).is('cancelada_em', null).select('id').maybeSingle()
  if (error) { console.error('RH jornadas DELETE', error); return erroRH('Não foi possível cancelar o horário.', 500) }
  return data ? okRH({}) : erroRH('Horário não encontrado.', 404)
}
