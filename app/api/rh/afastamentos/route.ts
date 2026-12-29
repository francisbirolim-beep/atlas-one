import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server'
import { ehMaster } from '@/lib/perfilAcesso'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ehTipoAfastamento, erroPeriodo, somarDias } from '@/lib/rhAfastamento'
import { hojeBrasil } from '@/lib/rhJornada'
import { autorizarAprovador } from '@/lib/rhPontoServer'
import { autorizarRH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const COLUNAS = 'id,rh_pessoa_id,tipo,inicio,fim,observacao,lote_id,criado_por_nome'
const partes = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))

// Quem edita o cadastro do RH ou quem aprova o ponto. Só aprovar não deixa mexer nos próprios dias.
async function autorizar(req: NextRequest) {
  const r = await autorizarRH(req, true)
  if (!r.negado) return { u: r.u, soAprova: false }
  if (r.negado.status !== 403) return { negado: r.negado }
  const p = await autorizarAprovador(req, true)
  return p.negado ? { negado: r.negado } : { u: p.u, soAprova: true }
}
async function propriaPessoa(u: { id: string; empresa_id: string; role: string }, ids: string[]) {
  if (ehMaster(u.role)) return false
  const r = await supabaseAdmin.from('rh_ponto_participantes').select('rh_pessoa_id').eq('empresa_id', u.empresa_id).eq('usuario_id', u.id).limit(50)
  if (r.error) throw r.error
  return (r.data || []).some(x => ids.includes(x.rh_pessoa_id))
}

// ?pessoa= traz todos os de um funcionário; sem, os da empresa que ainda valem ou terminaram há pouco.
export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, false); if (a.negado) return a.negado
  const pessoa = req.nextUrl.searchParams.get('pessoa')
  if (pessoa && !uuidRH(pessoa)) return erroRH('Colaborador inválido.')
  let q = supabaseAdmin.from('rh_afastamentos').select(COLUNAS).eq('empresa_id', a.u.empresa_id).is('cancelado_em', null)
  q = pessoa ? q.eq('rh_pessoa_id', pessoa) : q.gte('fim', somarDias(hojeBrasil(), -60))
  const { data, error } = await q.order('inicio', { ascending: false }).limit(1000)
  if (error) { console.error('RH afastamentos GET', error); return erroRH('Não foi possível carregar férias e folgas.', 500) }
  return okRH({ afastamentos: data || [] })
}

// Uma pessoa ou várias. Quem já tem dia parado no período não é alterado: a tela mostra os nomes e pode seguir com os outros (pular).
export async function POST(req: NextRequest) {
  const a = await autorizar(req); if (a.negado) return a.negado
  const empresa = a.u.empresa_id
  try {
    const b = await req.json().catch(() => ({})), inicio = textoRH(b?.inicio, 10), fim = textoRH(b?.fim, 10)
    const ids: string[] = Array.isArray(b?.pessoas) ? [...new Set(b.pessoas as string[])] : []
    if (!ehTipoAfastamento(b?.tipo)) return erroRH('Escolha férias, folga, feriado, atestado, falta justificada ou falta.')
    if (!ids.length || ids.length > 500 || !ids.every(uuidRH)) return erroRH('Escolha de 1 a 500 funcionários.')
    const erro = erroPeriodo(inicio, fim); if (erro) return erroRH(erro)
    if (b.tipo === 'falta' && fim > hojeBrasil()) return erroRH('Falta só pode ser lançada depois que o dia chegou.')
    if (a.soAprova && await propriaPessoa(a.u, ids)) return erroRH('Você não pode lançar os seus próprios dias. Peça para outra pessoa do RH.', 403)

    const nomes = new Map<string, string>(), ocupados = new Set<string>()
    for (const p of partes(ids, 100)) {
      const r = await supabaseAdmin.from('rh_pessoas').select('id,nome').eq('empresa_id', empresa).eq('tipo', 'funcionario').eq('ativo', true).in('id', p)
      if (r.error) throw r.error
      for (const x of r.data || []) nomes.set(x.id, x.nome)
      const o = await supabaseAdmin.from('rh_afastamentos').select('rh_pessoa_id').eq('empresa_id', empresa).is('cancelado_em', null).lte('inicio', fim).gte('fim', inicio).in('rh_pessoa_id', p).limit(1000)
      if (o.error) throw o.error
      for (const x of o.data || []) ocupados.add(x.rh_pessoa_id)
    }
    if (nomes.size !== ids.length) return erroRH('Algum funcionário não foi encontrado ou está inativo. Atualize a tela.', 404)
    const livres = ids.filter(id => !ocupados.has(id)), jaTem = [...ocupados].map(id => nomes.get(id)!).sort((x, y) => x.localeCompare(y, 'pt-BR'))
    if (jaTem.length && (b.pular !== true || !livres.length)) return okRH({ ok: false, jaTem, livres: livres.length, gravados: 0 })
    const lote_id = randomUUID()
    const { error } = await supabaseAdmin.from('rh_afastamentos').insert(livres.map(id => ({ empresa_id: empresa, rh_pessoa_id: id, tipo: b.tipo, inicio, fim, observacao: textoRH(b.observacao, 300) || null, lote_id, criado_por_id: a.u.id, criado_por_nome: a.u.nome })))
    if (error) { if (error.code === '23505') return erroRH('Alguém lançou esses dias agora mesmo. Atualize a tela e confira.', 409); throw error }
    return okRH({ gravados: livres.length, jaTem }, 201)
  } catch (e) { console.error('RH afastamentos POST', e); return erroRH('Não foi possível salvar. Nada foi lançado.', 500) }
}

// Cancela um lançamento ou, com ?lote=, todos os que foram lançados juntos. Fica guardado quem cancelou e quando.
export async function DELETE(req: NextRequest) {
  const a = await autorizar(req); if (a.negado) return a.negado
  const id = req.nextUrl.searchParams.get('id'), lote = req.nextUrl.searchParams.get('lote'), alvo = lote || id
  if (!uuidRH(alvo)) return erroRH('Lançamento inválido.')
  try {
    const coluna = lote ? 'lote_id' : 'id'
    if (a.soAprova) {
      const r = await supabaseAdmin.from('rh_afastamentos').select('rh_pessoa_id').eq('empresa_id', a.u.empresa_id).eq(coluna, alvo).is('cancelado_em', null).limit(1000)
      if (r.error) throw r.error
      if (await propriaPessoa(a.u, (r.data || []).map(x => x.rh_pessoa_id))) return erroRH('Você não pode cancelar os seus próprios dias. Peça para outra pessoa do RH.', 403)
    }
    const { data, error } = await supabaseAdmin.from('rh_afastamentos').update({ cancelado_em: new Date().toISOString(), cancelado_por_id: a.u.id, cancelado_por_nome: a.u.nome }).eq('empresa_id', a.u.empresa_id).eq(coluna, alvo).is('cancelado_em', null).select('id')
    if (error) throw error
    return data?.length ? okRH({ cancelados: data.length }) : erroRH('Lançamento não encontrado.', 404)
  } catch (e) { console.error('RH afastamentos DELETE', e); return erroRH('Não foi possível cancelar.', 500) }
}
