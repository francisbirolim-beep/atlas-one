// Calcula a prévia do holerite. Não grava nada.
import { NextRequest } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { acessoRHServer } from '@/lib/rhAcessoServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { erroRH, okRH, uuidRH } from '@/lib/rhRotaServer'
import { mesValido } from '@/lib/comissaoPagamento'
import { calcularHolerite, type CalculoHolerite } from '@/lib/holeriteCalculo'
import { comissaoParaHolerite } from '@/lib/holeriteComissaoServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const inteiro = (v: unknown, max: number) => { const n = Number(v ?? 0); return Number.isInteger(n) && n >= 0 && n <= max ? n : null }
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export async function POST(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erroRH('Sessão inválida.', 401)
  try {
    if (!(await acessoRHServer(u, 'holerites')).editar) return erroRH('Sem autorização para os holerites do RH.', 403)
    const b = await req.json().catch(() => null)
    if (!uuidRH(b?.rh_pessoa_id)) return erroRH('Selecione o funcionário.')
    if (!mesValido(b.competencia)) return erroRH('Informe a competência.')
    const dependentes = inteiro(b.dependentes, 20), feriadosLocais = inteiro(b.feriadosLocais, 10)
    if (dependentes === null) return erroRH('Dependentes: de 0 a 20.')
    if (feriadosLocais === null) return erroRH('Feriados da cidade: de 0 a 10.')
    const simulada = b.comissaoSimulada === null || b.comissaoSimulada === undefined || b.comissaoSimulada === '' ? null : Math.round(Number(b.comissaoSimulada) * 100)
    if (simulada !== null && (!Number.isSafeInteger(simulada) || simulada < 0 || simulada > 99999999)) return erroRH('Comissão inválida.')
    const p = await supabaseAdmin.from('rh_pessoas').select('id,salario_base,data_admissao').eq('empresa_id', u.empresa_id).eq('id', b.rh_pessoa_id).eq('tipo', 'funcionario').maybeSingle()
    if (p.error) throw p.error
    if (!p.data) return erroRH('Funcionário não encontrado na empresa.', 404)
    if (!Number(p.data.salario_base)) return erroRH('Este funcionário está sem salário no cadastro do RH.', 409)

    const avisos: string[] = [], c = await comissaoParaHolerite(u.empresa_id, p.data.id, b.competencia)
    let comissao: CalculoHolerite['comissao'] = c.situacao === 'separada' ? 'nenhuma' : c.situacao, centavos = c.centavos, apuracaoIds = c.apuracaoIds
    if (simulada !== null) { comissao = 'simulada'; centavos = simulada; apuracaoIds = []; avisos.push('A comissão foi digitada para simular. Para emitir, calcule de novo com o campo vazio.') }
    else if (c.situacao === 'separada') avisos.push('A comissão deste vendedor é paga separada, em Contas a pagar. Para vir aqui, mude em RH, no cadastro dele.')
    else if (centavos < 0) { avisos.push(`Há ${brl(-centavos)} de comissão a estornar. Não descontei sozinho: confira com o contador.`); comissao = 'nenhuma'; centavos = 0; apuracaoIds = [] }
    else if (c.situacao === 'pendente') avisos.push('A comissão deste mês ainda não foi aprovada. A prévia já mostra como fica; para emitir, aprove em Comissões, Demonstrativo.')

    let r
    try {
      r = calcularHolerite({ competencia: b.competencia, salario: Math.round(Number(p.data.salario_base) * 100), admissao: p.data.data_admissao, dependentes, feriadosLocais, comissao: centavos, comissaoReferencia: simulada !== null ? 'Simulação' : '' })
    } catch (e) { return erroRH(e instanceof Error ? e.message : 'Não foi possível calcular.', 409) }
    const calculo: CalculoHolerite = { ...r.valores, comissao, apuracaoIds }
    return okRH({ itens: r.itens, calculo, avisos: [...avisos, ...r.avisos] })
  } catch (e) { console.error('Prévia do holerite', e); return erroRH('Não foi possível calcular a prévia.', 500) }
}
