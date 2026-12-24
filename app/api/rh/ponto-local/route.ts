import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autorizarRH, erroRH, okRH, pessoaDaEmpresa, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, false); if (a.negado) return a.negado
  const pessoa = req.nextUrl.searchParams.get('pessoa')
  if (!uuidRH(pessoa)) return erroRH('Colaborador inválido.')
  const [l, r] = await Promise.all([
    supabaseAdmin.from('rh_ponto_locais').select('id,nome,latitude,longitude,raio_m').eq('empresa_id', a.u.empresa_id).eq('ativo', true).order('nome'),
    supabaseAdmin.from('rh_ponto_regras_local').select('modo,local_id').eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).maybeSingle(),
  ])
  if (l.error || r.error) { console.error('Ponto local GET', l.error || r.error); return erroRH('Não foi possível carregar o local do ponto.', 500) }
  return okRH({ locais: l.data, regra: r.data })
}

export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({})), empresa_id = a.u.empresa_id
    if (b.acao === 'local') {
      const nome = textoRH(b.nome, 80), numero = (v: unknown) => v === '' || v === null || v === undefined ? NaN : Number(v)
      const latitude = numero(b.latitude), longitude = numero(b.longitude), raio_m = numero(b.raio_m)
      if (nome.length < 2) return erroRH('Dê um nome ao local.')
      if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) return erroRH('Informe a posição do local.')
      if (!Number.isInteger(raio_m) || raio_m < 50 || raio_m > 2000) return erroRH('O raio deve ficar entre 50 e 2.000 metros.')
      const { data, error } = await supabaseAdmin.from('rh_ponto_locais').insert({ empresa_id, nome, latitude, longitude, raio_m, criado_por_id: a.u.id, criado_por_nome: a.u.nome }).select('id').single()
      if (error) throw error
      return okRH({ id: data.id }, 201)
    }
    if (!uuidRH(b.rh_pessoa_id) || !(await pessoaDaEmpresa(b.rh_pessoa_id, empresa_id))) return erroRH('Colaborador não encontrado.', 404)
    if (b.modo !== 'empresa' && b.modo !== 'externo') return erroRH('Escolha onde a pessoa bate o ponto.')
    if (b.modo === 'empresa') {
      if (!uuidRH(b.local_id)) return erroRH('Escolha o local da empresa.')
      const l = await supabaseAdmin.from('rh_ponto_locais').select('id').eq('empresa_id', empresa_id).eq('id', b.local_id).eq('ativo', true).maybeSingle()
      if (l.error) throw l.error
      if (!l.data) return erroRH('Local não encontrado.', 404)
    }
    const { error } = await supabaseAdmin.from('rh_ponto_regras_local').upsert({ empresa_id, rh_pessoa_id: b.rh_pessoa_id, modo: b.modo, local_id: b.modo === 'empresa' ? b.local_id : null, atualizado_por_id: a.u.id, atualizado_por_nome: a.u.nome, updated_at: new Date().toISOString() })
    if (error) throw error
    return okRH({})
  } catch (e) { console.error('Ponto local POST', e); return erroRH('Não foi possível salvar o local do ponto.', 500) }
}
