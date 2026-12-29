import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { hojeBrasil } from '@/lib/rhJornada'
import { limitesMes, mesValido } from '@/lib/rhPonto'
import { ehMaster } from '@/lib/perfilAcesso'
import { autorizarAprovador, COLUNAS_JUSTIFICATIVA, COLUNAS_PARTICIPANTE, folhaDaPessoa, justificativaDaTela, type Participante } from '@/lib/rhPontoServer'
import { erroRH, okRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await autorizarAprovador(req); if (a.negado) return a.negado
  const mes = req.nextUrl.searchParams.get('mes') || hojeBrasil().slice(0, 7)
  if (!mesValido(mes)) return erroRH('Mês inválido.')
  try {
    const { data, error } = await supabaseAdmin.from('rh_ponto_participantes').select(COLUNAS_PARTICIPANTE + ',rh_pessoas(nome)').eq('empresa_id', a.u.empresa_id).order('desde').limit(300)
    if (error) throw error
    // Quem saiu e voltou ao teste tem mais de um registro: a folha é uma só por pessoa.
    const porPessoa = new Map<string, Participante & { nome: string }>()
    for (const l of (data || []) as unknown as (Participante & { rh_pessoas: { nome: string } | null })[]) {
      const antes = porPessoa.get(l.rh_pessoa_id)
      const atual = !antes || l.ativo || !antes.ativo && l.desde >= antes.desde ? l : antes
      porPessoa.set(l.rh_pessoa_id, { ...atual, desde: antes && antes.desde < l.desde ? antes.desde : l.desde, nome: l.rh_pessoas?.nome || 'Colaborador' })
    }
    // As que esperam validação aparecem sempre; as respondidas, no mês delas.
    const { inicio, fim } = limitesMes(mes)
    const js = await supabaseAdmin.from('rh_justificativas').select(COLUNAS_JUSTIFICATIVA + ',rh_pessoas(nome)').eq('empresa_id', a.u.empresa_id).or(`situacao.eq.pendente,and(situacao.in.(aceita,recusada),inicio.lte.${fim},fim.gte.${inicio})`).order('inicio').limit(300)
    if (js.error) throw js.error
    const equipe = []
    for (const p of Array.from(porPessoa.values())) equipe.push({ rh_pessoa_id: p.rh_pessoa_id, nome: p.nome, ativo: p.ativo, proprio: p.usuario_id === a.u.id, folha: await folhaDaPessoa(a.u.empresa_id, p, mes) })
    return okRH({ mes, justificativas: (js.data || []).map(j => justificativaDaTela(j, a.u.id)), hoje: hojeBrasil(), ehMaster: ehMaster(a.u.role), equipe: equipe.sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR')) })
  } catch (e) { console.error('Ponto equipe GET', e); return erroRH('Não foi possível carregar a folha da equipe.', 500) }
}
