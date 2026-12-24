import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { ehMaster } from '@/lib/perfilAcesso'
import { hojeBrasil } from '@/lib/rhJornada'
import { limitesMes, mesValido } from '@/lib/rhPonto'
import { autenticarPonto, COLUNAS_PARTICIPANTE, folhaDaPessoa, podeAprovarPonto, type Participante } from '@/lib/rhPontoServer'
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
    const [r, e, c] = await Promise.all([
      supabaseAdmin.from('rh_pessoas').select('nome,cpf_cnpj,cargo,data_admissao').eq('empresa_id', a.u.empresa_id).eq('id', atual.rh_pessoa_id).maybeSingle(),
      supabaseAdmin.from('empresas').select('nome').eq('id', a.u.empresa_id).maybeSingle(),
      supabaseAdmin.from('configuracoes_gerais').select('valor').eq('empresa_id', a.u.empresa_id).eq('chave', 'dados_empresa').maybeSingle(),
    ])
    if (r.error || e.error || c.error || !r.data) throw r.error || e.error || c.error || new Error('Cadastro ausente')
    let dados: any = c.data?.valor
    if (typeof dados === 'string') { try { dados = JSON.parse(dados) } catch { dados = null } }
    const cpf = r.data.cpf_cnpj || null
    const desde = lista.reduce((m, x) => x.desde < m ? x.desde : m, atual.desde)
    return okRH({
      periodo: limitesMes(mes), mes, emitido_em: new Date().toISOString(),
      empregador: { nome: dados?.razao_social || dados?.nome || e.data?.nome || '', cnpj: dados?.cnpj || null },
      trabalhador: { nome: r.data.nome, cpf: propria || ehMaster(a.u.role) || !cpf ? cpf : '***' + cpf.slice(-4), cargo: r.data.cargo, admissao: r.data.data_admissao },
      folha: await folhaDaPessoa(a.u.empresa_id, { ...atual, desde }, mes),
    })
  } catch (e) { console.error('Ponto espelho', e); return erroRH('Não foi possível montar a folha.', 500) }
}
