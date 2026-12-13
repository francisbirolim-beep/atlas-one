import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { avaliarMetas, consolidarMetas, periodoMeta } from '@/lib/metasComerciais'
import { consultarDadosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'

export type LinhaRelatorio = {
  vendedorId: string | null; nome: string; visitas: number; orcamentos: number; valorOrcado: number; vendas: number; valorVendido: number
  conversaoFinanceira: number | null; metaMes: { indicador: string; real: number; meta: number | null; percentual: number | null }[]
}

// Números reais por período (visitas, orçamentos, vendas, conversão e meta do mês de `fim`).
// `somenteVendedorId` restringe às linhas desse vendedor e omite o total da empresa.
export async function relatorioPeriodo(empresaId: string, inicio: string, fim: string, somenteVendedorId?: string) {
  const [membros, configs, usuarios] = await Promise.all([
    repositorioMetasSupabase.listarMembros(empresaId), repositorioMetasSupabase.listarConfigs(empresaId),
    db.from('usuarios').select('id,nome').eq('empresa_id', empresaId),
  ])
  const nomes = new Map((usuarios.data || []).map(x => [x.id as string, x.nome as string]))
  const meus = somenteVendedorId ? membros.filter(m => m.vendedorId === somenteVendedorId) : membros
  const mes = periodoMeta(fim, 'mensal'), sem = periodoMeta(fim, 'semanal')
  const dados = await consultarDadosMetas(empresaId, undefined, { inicio: [inicio, mes.inicio, sem.inicio].sort()[0], fim })
  const periodo = { inicio, fim }
  const linha = (id: string | undefined): LinhaRelatorio => {
    const c = consolidarMetas(periodo, dados.visitas, dados.orcamentos, dados.vendas, id)
    const cfgMes = id ? configs.find(x => x.vendedorId === id && x.frequencia === 'mensal' && x.inicio === mes.inicio) : undefined
    const real = consolidarMetas(mes, dados.visitas, dados.orcamentos, dados.vendas, id)
    const metaMes = id ? avaliarMetas(real, cfgMes?.alvos ?? {}, mes, fim) : []
    return { vendedorId: id ?? null, nome: id ? nomes.get(id) || 'Vendedor' : 'Total da empresa', visitas: c.visitas, orcamentos: c.orcamentos, valorOrcado: c.valorOrcado, vendas: c.vendas, valorVendido: c.valorVendido, conversaoFinanceira: c.conversaoFinanceira, metaMes: metaMes.map(i => ({ indicador: i.indicador, real: i.real, meta: i.meta, percentual: i.percentual })) }
  }
  return { periodo, mes, total: somenteVendedorId ? null : linha(undefined), vendedores: meus.map(m => linha(m.vendedorId)) }
}
