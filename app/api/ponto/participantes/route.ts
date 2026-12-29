import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autorizarMaster, COLUNAS_PARTICIPANTE } from '@/lib/rhPontoServer'
import { hojeBrasil } from '@/lib/rhJornada'
import { textoLocal } from '@/lib/rhPonto'
import { erroRH, okRH, pessoaDaEmpresa, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await autorizarMaster(req); if (a.negado) return a.negado
  const e = a.u.empresa_id
  const [p, r, u, l, t, j] = await Promise.all([
    supabaseAdmin.from('rh_ponto_participantes').select(COLUNAS_PARTICIPANTE).eq('empresa_id', e).eq('ativo', true),
    supabaseAdmin.from('rh_pessoas').select('id,nome,telefone').eq('empresa_id', e).eq('tipo', 'funcionario').eq('ativo', true).order('nome'),
    supabaseAdmin.from('usuarios').select('id,nome').eq('empresa_id', e).order('nome'),
    supabaseAdmin.from('atlas_ponto_logins').select('usuario_id,login').eq('empresa_id', e).eq('ativo', true),
    supabaseAdmin.from('rh_ponto_testes').select('rh_pessoa_id,marcado_em,recebido_em,origem,local_situacao,local_nome,distancia_m,foto_path,endereco').eq('empresa_id', e),
    supabaseAdmin.from('rh_jornadas').select('rh_pessoa_id,vigente_desde').eq('empresa_id', e).is('cancelada_em', null).lte('vigente_desde', hojeBrasil()).limit(1000),
  ])
  const erro = p.error || r.error || u.error || l.error || t.error || j.error
  if (erro) { console.error('Ponto participantes GET', erro); return erroRH('Não foi possível carregar os participantes.', 500) }
  return okRH({ participantes: p.data, pessoas: r.data, usuarios: u.data, logins: l.data, comHorario: Array.from(new Set((j.data || []).map(x => x.rh_pessoa_id))),
    testes: (t.data || []).map(x => ({ rh_pessoa_id: x.rh_pessoa_id, marcado_em: x.marcado_em, offline: x.origem === 'offline', local: textoLocal(x) + (x.endereco ? `, perto de ${x.endereco}` : ''), foto: Boolean(x.foto_path) })) })
}

export async function POST(req: NextRequest) {
  const a = await autorizarMaster(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({}))
    if (!uuidRH(b?.rh_pessoa_id) || !uuidRH(b?.usuario_id)) return erroRH('Escolha o funcionário e o login dele.')
    const [pessoa, u] = await Promise.all([pessoaDaEmpresa(b.rh_pessoa_id, a.u.empresa_id), supabaseAdmin.from('usuarios').select('id').eq('empresa_id', a.u.empresa_id).eq('id', b.usuario_id).maybeSingle()])
    if (u.error) throw u.error
    if (!pessoa || pessoa.tipo !== 'funcionario' || !u.data) return erroRH('Funcionário ou login não encontrado.', 404)
    const { error } = await supabaseAdmin.from('rh_ponto_participantes').insert({ empresa_id: a.u.empresa_id, rh_pessoa_id: b.rh_pessoa_id, usuario_id: b.usuario_id, criado_por_id: a.u.id, criado_por_nome: a.u.nome })
    if (error) { if (error.code === '23505') return erroRH('Esse funcionário ou esse login já participa do teste.', 409); throw error }
    return okRH({}, 201)
  } catch (e) { console.error('Ponto participantes POST', e); return erroRH('Não foi possível incluir no teste.', 500) }
}

// Tira do teste. As batidas já feitas continuam guardadas.
export async function DELETE(req: NextRequest) {
  const a = await autorizarMaster(req, true); if (a.negado) return a.negado
  const id = req.nextUrl.searchParams.get('id')
  if (!uuidRH(id)) return erroRH('Participante inválido.')
  const { data, error } = await supabaseAdmin.from('rh_ponto_participantes').update({ ativo: false, encerrado_em: new Date().toISOString() }).eq('empresa_id', a.u.empresa_id).eq('id', id).eq('ativo', true).select('id').maybeSingle()
  if (error) { console.error('Ponto participantes DELETE', error); return erroRH('Não foi possível retirar do teste.', 500) }
  return data ? okRH({}) : erroRH('Participante não encontrado.', 404)
}
