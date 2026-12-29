import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ehMaster } from '@/lib/perfilAcesso'
import { hojeBrasil } from '@/lib/rhJornada'
import { mesValido } from '@/lib/rhPonto'
import { bancoNaFolha } from '@/lib/rhBancoHorasServer'
import { autenticarPonto, COLUNAS_PARTICIPANTE, cpfVisivel, montarEspelho, podeAprovarPonto, type Participante } from '@/lib/rhPontoServer'
import { erroRH, okRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const mes = req.nextUrl.searchParams.get('mes') || hojeBrasil().slice(0, 7), pessoa = req.nextUrl.searchParams.get('pessoa')
  if (!mesValido(mes) || (pessoa && !uuidRH(pessoa))) return erroRH('Pedido inválido.')
  try {
    let q = supabaseAdmin.from('rh_ponto_participantes').select(COLUNAS_PARTICIPANTE).eq('empresa_id', a.u.empresa_id)
    q = pessoa ? q.eq('rh_pessoa_id', pessoa) : q.eq('usuario_id', a.u.id)
    const p = await q.order('desde', { ascending: false }).limit(50)
    if (p.error) throw p.error
    const lista = (p.data || []) as unknown as Participante[], atual = lista.find(x => x.ativo) || lista[0]
    const propria = atual?.usuario_id === a.u.id
    if (!atual || (!propria && !(await podeAprovarPonto(a.u)))) return erroRH('Folha não encontrada.', 404)
    const e = await montarEspelho(a.u.empresa_id, { ...atual, desde: lista.reduce((m, x) => x.desde < m ? x.desde : m, atual.desde) }, mes)
    return okRH({ ...e, banco: await bancoNaFolha(a.u.empresa_id, atual.rh_pessoa_id, mes), trabalhador: { ...e.trabalhador, cpf: cpfVisivel(e.trabalhador.cpf, propria || ehMaster(a.u.role)) } })
  } catch (e) { console.error('Ponto espelho', e); return erroRH('Não foi possível montar a folha.', 500) }
}
