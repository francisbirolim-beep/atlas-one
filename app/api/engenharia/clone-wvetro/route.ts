import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { temAcessoTotal } from '@/lib/perfilAcesso'
import { aprenderTipologia, listarDisponiveis, listarTipologias, MIN_AMOSTRAS, revisaoDiaria, ultimasExecucoes } from '@/lib/cloneWvetroServer'

export const dynamic = 'force-dynamic'
export const maxDuration = 300
const r = (b: unknown, s = 200) => NextResponse.json(b, { status: s, headers: { 'Cache-Control': 'private, no-store' } })

// Lista as tipologias aprendidas e as tipologias W.Vetro disponíveis. Master e acesso total.
export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (!temAcessoTotal(u.role)) return r({ erro: 'Acesso negado' }, 403)
  try {
    const [tipologias, disponiveis, execucoes] = await Promise.all([listarTipologias(u.empresa_id), listarDisponiveis(u.empresa_id), ultimasExecucoes(u.empresa_id).catch(() => [])])
    return r({ tipologias, disponiveis, execucoes, minAmostras: MIN_AMOSTRAS })
  } catch {
    return r({ erro: 'Não foi possível carregar o clone W.Vetro' }, 503)
  }
}

// Aprende uma tipologia (codigo) ou todas com amostras suficientes. Somente Master.
export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req)
  if (!u) return r({ erro: 'Sessão inválida' }, 401)
  if (u.role !== 'master') return r({ erro: 'Somente o Master pode aprender fórmulas' }, 403)
  let b: { codigo?: unknown; todas?: unknown; revisar?: unknown }
  try { b = await req.json() } catch { return r({ erro: 'JSON inválido' }, 400) }
  try {
    if (b.revisar === true) return r({ ok: true, ...(await revisaoDiaria(u.empresa_id, 'manual')) })
    if (b.todas === true) {
      const disp = (await listarDisponiveis(u.empresa_id)).filter(d => d.itens >= MIN_AMOSTRAS)
      const inicio = Date.now()
      let feitas = 0
      for (const d of disp) {
        if (Date.now() - inicio > 240_000) break
        await aprenderTipologia(u.empresa_id, d.codigo)
        feitas++
      }
      return r({ ok: true, feitas, total: disp.length })
    }
    if (typeof b.codigo !== 'string' || !b.codigo.trim() || b.codigo.length > 120) return r({ erro: 'Tipologia inválida' }, 400)
    const res = await aprenderTipologia(u.empresa_id, b.codigo.trim())
    if (res.ignorada === 'poucas_amostras') return r({ erro: `É preciso pelo menos ${MIN_AMOSTRAS} itens orçados no W.Vetro` }, 400)
    if (res.ignorada === 'validada') return r({ erro: 'Tipologia já validada: não é reaprendida' }, 409)
    return r({ ok: true, ...res })
  } catch {
    return r({ erro: 'Não foi possível aprender as fórmulas' }, 500)
  }
}
