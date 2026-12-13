import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { acessoMetas } from '@/lib/metasAcesso'
import { avaliarMetas, consolidarMetas, periodoMeta } from '@/lib/metasComerciais'
import { consultarDadosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'

export const dynamic = 'force-dynamic'
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const dia = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v).toISOString().slice(0, 10) === v

// Relatório comercial por período: visitas, orçamentos, vendas, conversão e meta do mês. Gestor vê todos; vendedor só o próprio.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  const inicio = req.nextUrl.searchParams.get('inicio'), fim = req.nextUrl.searchParams.get('fim')
  if (!dia(inicio) || !dia(fim) || inicio > fim || (Date.parse(fim) - Date.parse(inicio)) / 86400_000 > 366) return r({ erro: 'Período inválido (máximo de 1 ano)' }, 400)
  try {
    const a = await acessoMetas(u)
    const [membros, configs, usuarios] = await Promise.all([repositorioMetasSupabase.listarMembros(u.empresa_id), repositorioMetasSupabase.listarConfigs(u.empresa_id), db.from('usuarios').select('id,nome').eq('empresa_id', u.empresa_id)])
    const nomes = new Map((usuarios.data || []).map(x => [x.id as string, x.nome as string]))
    const meus = a.gestor ? membros : membros.filter(m => m.vendedorId === u.id)
    const mes = periodoMeta(fim, 'mensal'), sem = periodoMeta(fim, 'semanal')
    const dados = await consultarDadosMetas(u.empresa_id, undefined, { inicio: [inicio, mes.inicio, sem.inicio].sort()[0], fim })
    const periodo = { inicio, fim }
    const linha = (id: string | undefined) => {
      const c = consolidarMetas(periodo, dados.visitas, dados.orcamentos, dados.vendas, id)
      const cfgMes = id ? configs.find(x => x.vendedorId === id && x.frequencia === 'mensal' && x.inicio === mes.inicio) : undefined
      const real = consolidarMetas(mes, dados.visitas, dados.orcamentos, dados.vendas, id)
      const metaMes = id ? avaliarMetas(real, cfgMes?.alvos ?? {}, mes, fim) : []
      return { vendedorId: id ?? null, nome: id ? nomes.get(id) || 'Vendedor' : 'Total da empresa', visitas: c.visitas, orcamentos: c.orcamentos, valorOrcado: c.valorOrcado, vendas: c.vendas, valorVendido: c.valorVendido, conversaoFinanceira: c.conversaoFinanceira, metaMes: metaMes.map(i => ({ indicador: i.indicador, real: i.real, meta: i.meta, percentual: i.percentual })) }
    }
    const total = a.gestor ? linha(undefined) : null
    return r({ periodo, mes, total, vendedores: meus.map(m => linha(m.vendedorId)) })
  } catch { return r({ erro: 'Relatório indisponível' }, 503) }
}
