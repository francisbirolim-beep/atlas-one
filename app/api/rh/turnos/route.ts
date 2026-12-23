import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { lerDias, lerTolerancia } from '@/lib/rhJornada'
import { autorizarRH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const COLUNAS = 'id,nome,dias,tolerancia_min,ativo'

export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, false); if (a.negado) return a.negado
  const { data, error } = await supabaseAdmin.from('rh_turnos').select(COLUNAS).eq('empresa_id', a.u.empresa_id).order('nome').limit(200)
  if (error) { console.error('RH turnos GET', error); return erroRH('Não foi possível carregar os turnos.', 500) }
  return okRH({ turnos: data || [], podeEditar: a.podeEditar })
}

// Sem id cria; com id altera. O horário já gravado nos colaboradores não muda.
export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json(), nome = textoRH(b.nome, 80), { dias, erro } = lerDias(b.dias), tolerancia = lerTolerancia(b.tolerancia_min)
    if (nome.length < 2) return erroRH('Dê um nome para o turno.')
    if (!dias) return erroRH(erro!)
    if (tolerancia === null) return erroRH('A tolerância deve ficar entre 0 e 15 minutos.')
    if (b.id && !uuidRH(b.id)) return erroRH('Turno inválido.')
    const dados = { nome, dias, tolerancia_min: tolerancia, ativo: b.ativo !== false, updated_at: new Date().toISOString() }
    const r = b.id
      ? await supabaseAdmin.from('rh_turnos').update(dados).eq('empresa_id', a.u.empresa_id).eq('id', b.id).select(COLUNAS).maybeSingle()
      : await supabaseAdmin.from('rh_turnos').insert({ ...dados, empresa_id: a.u.empresa_id, criado_por_id: a.u.id, criado_por_nome: a.u.nome }).select(COLUNAS).single()
    if (r.error) { if (r.error.code === '23505') return erroRH('Já existe um turno ativo com esse nome.', 409); throw r.error }
    if (!r.data) return erroRH('Turno não encontrado.', 404)
    return okRH({ turno: r.data }, b.id ? 200 : 201)
  } catch (e) { console.error('RH turnos POST', e); return erroRH('Não foi possível salvar o turno.', 500) }
}
