import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { hojeBrasil } from '@/lib/rhJornada'
import { limitesMes, mesValido } from '@/lib/rhPonto'
import { ehMaster } from '@/lib/perfilAcesso'
import { autorizarAprovador, COLUNAS_AJUSTE, COLUNAS_JUSTIFICATIVA, folhaDaPessoa, justificativaDaTela, pessoasDoPonto } from '@/lib/rhPontoServer'
import { erroRH, okRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await autorizarAprovador(req); if (a.negado) return a.negado
  const mes = req.nextUrl.searchParams.get('mes') || hojeBrasil().slice(0, 7)
  if (!mesValido(mes)) return erroRH('Mês inválido.')
  try {
    const pessoas = await pessoasDoPonto(a.u.empresa_id)
    // As que esperam validação aparecem sempre; as respondidas, no mês delas.
    const { inicio, fim } = limitesMes(mes)
    const js = await supabaseAdmin.from('rh_justificativas').select(COLUNAS_JUSTIFICATIVA + ',rh_pessoas(nome)').eq('empresa_id', a.u.empresa_id).or(`situacao.eq.pendente,and(situacao.in.(aceita,recusada),inicio.lte.${fim},fim.gte.${inicio})`).order('inicio').limit(300)
    if (js.error) throw js.error
    const aj = await supabaseAdmin.from('rh_ponto_ajustes').select(COLUNAS_AJUSTE + ',rh_pessoas(nome)').eq('empresa_id', a.u.empresa_id).eq('situacao', 'pendente').order('data').limit(300)
    if (aj.error) throw aj.error
    const equipe = []
    for (const p of pessoas) equipe.push({ rh_pessoa_id: p.rh_pessoa_id, nome: p.nome, ativo: p.ativo, proprio: p.usuario_id === a.u.id, folha: await folhaDaPessoa(a.u.empresa_id, p, mes) })
    const donos = new Map(pessoas.map(p => [p.rh_pessoa_id, p.usuario_id]))
    return okRH({ mes, ajustes: ((aj.data || []) as any[]).map(({ rh_pessoas, ...x }) => ({ ...x, nome: rh_pessoas?.nome, proprio: donos.get(x.rh_pessoa_id) === a.u.id })), justificativas: (js.data || []).map(j => justificativaDaTela(j, a.u.id)), hoje: hojeBrasil(), ehMaster: ehMaster(a.u.role), equipe })
  } catch (e) { console.error('Ponto equipe GET', e); return erroRH('Não foi possível carregar a folha da equipe.', 500) }
}
