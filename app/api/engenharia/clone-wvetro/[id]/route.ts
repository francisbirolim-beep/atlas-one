import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { temAcessoTotal } from '@/lib/perfilAcesso'
import { planoDeCorte, carregarAmostras, carregarTipologia, compararAmostra, numerosWvetro, testarTodas, validarPreco } from '@/lib/cloneWvetroServer'
import { calcularItem } from '@/lib/cloneWvetro'

export const dynamic = 'force-dynamic'
export const maxDuration = 60
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = /^[0-9a-f-]{36}$/i

// Detalhe: fórmulas, preços sugeridos e o teste em todos os itens já orçados no W.Vetro.
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (!temAcessoTotal(u.role)) return r({ erro: 'Acesso negado' }, 403)
  if (!uuid.test(params.id)) return r({ erro: 'Tipologia inválida' }, 400)
  try {
    const t = await carregarTipologia(u.empresa_id, params.id)
    if (!t) return r({ erro: 'Tipologia não encontrada' }, 404)
    const amostras = await carregarAmostras(u.empresa_id, t.tipologia.wvetro_codigo)
    const teste = testarTodas(t.componentes, amostras)
    const nomes = await numerosWvetro(teste.itens.map(i => i.orcamentoId || '').filter(Boolean))
    return r({ ...t, teste: { ...teste, itens: teste.itens.map(i => ({ ...i, origem: (i.orcamentoId && nomes[i.orcamentoId]) || '' })) } })
  } catch {
    return r({ erro: 'Não foi possível carregar a tipologia' }, 503)
  }
}

// acao=comparar: item já orçado no W.Vetro. acao=simular: medida livre. acao=validar_preco: Master.
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (!temAcessoTotal(u.role)) return r({ erro: 'Acesso negado' }, 403)
  if (!uuid.test(params.id)) return r({ erro: 'Tipologia inválida' }, 400)
  let b: { acao?: unknown; itemId?: unknown; largura?: unknown; altura?: unknown; opcoes?: unknown; componenteId?: unknown; preco?: unknown; esquadrias?: unknown; perdaCorte?: unknown; sobraMinima?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  try {
    const t = await carregarTipologia(u.empresa_id, params.id)
    if (!t) return r({ erro: 'Tipologia não encontrada' }, 404)
    if (b.acao === 'comparar') {
      if (typeof b.itemId !== 'string') return r({ erro: 'Item inválido' }, 400)
      const a = (await carregarAmostras(u.empresa_id, t.tipologia.wvetro_codigo)).find(x => x.itemId === b.itemId)
      if (!a) return r({ erro: 'Item não encontrado' }, 404)
      return r(compararAmostra(t.componentes, a))
    }
    if (b.acao === 'simular') {
      const L = Number(b.largura), H = Number(b.altura)
      if (!(L >= 100 && L <= 20000 && H >= 100 && H <= 20000)) return r({ erro: 'Medida inválida (100 a 20.000 mm)' }, 400)
      const opcoes = Array.isArray(b.opcoes) ? new Set(b.opcoes.filter((x): x is string => typeof x === 'string').slice(0, 100)) : undefined
      const linhas = calcularItem(t.componentes, L, H, opcoes)
      const esquadrias = Math.min(200, Math.max(1, Math.round(Number(b.esquadrias) || 1)))
      const perda = Math.min(20, Math.max(0, Number(b.perdaCorte) || 0))
      const sobraMin = Math.min(6000, Math.max(0, Number(b.sobraMinima) || 0))
      return r({ linhas, plano: planoDeCorte(linhas, t.produtos, esquadrias, perda, sobraMin), esquadrias })
    }
    if (b.acao === 'validar_preco') {
      if (u.role !== 'master') return r({ erro: 'Somente o Master valida preços' }, 403)
      const preco = Number(b.preco)
      if (typeof b.componenteId !== 'string' || !uuid.test(b.componenteId) || !(preco >= 0 && preco < 1e7)) return r({ erro: 'Preço inválido' }, 400)
      const ok = await validarPreco(u.empresa_id, u.id, b.componenteId, Math.round(preco * 10000) / 10000)
      return ok ? r({ ok: true }) : r({ erro: 'Peça não encontrada' }, 404)
    }
    return r({ erro: 'Ação inválida' }, 400)
  } catch {
    return r({ erro: 'Não foi possível concluir' }, 500)
  }
}
