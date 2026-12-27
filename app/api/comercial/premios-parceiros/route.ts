import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { acessoComissao } from '@/lib/comissaoServer'
import { diaPagamentoRT } from '@/lib/comissaoExtras'
import { chaveDiaRT, diaSemanaValido, mesValido } from '@/lib/comissaoPagamento'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const resp = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v)
const dia = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s
const centavos = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0
const auditar = async (empresa: string, entidade: string, id: string, acao: string, dados: unknown, usuario: string) => {
  const r = await db.from('comercial_comissao_auditoria').insert({ empresa_id: empresa, entidade, entidade_id: id, acao, dados, usuario_id: usuario })
  if (r.error) console.error('Prêmio e parceiro: histórico não gravado', r.error.message)
}

export async function GET(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return resp({ error: 'Sessão inválida.' }, 401)
  try {
    const ac = await acessoComissao(u), E = u.empresa_id
    if (!ac.configurar && !ac.aprovar) return resp({ error: 'Sem autorização para prêmios e parceiros.' }, 403)
    const [bn, rg, pr, li, ex, diaRT] = await Promise.all([
      db.from('comercial_beneficiarios').select('id,nome,tipo,categoria,ativo').eq('empresa_id', E).order('nome').limit(1000),
      db.from('comercial_rt_regras').select('id,beneficiario_id,inicio,percentual_bps').eq('empresa_id', E).order('inicio', { ascending: false }).limit(1000),
      db.from('comercial_premios_linha').select('id,nome,linhas,beneficiario_id,meta_centavos,premio_centavos,repete,inicio,fim').eq('empresa_id', E).order('inicio', { ascending: false }).limit(500),
      db.from('linhas').select('id,nome').eq('ativo', true).order('nome').limit(1000),
      db.from('comercial_extras_apurados').select('id,origem,beneficiario_id,venda_id,recebimento_id,competencia,descricao,base_centavos,percentual_bps,valor_centavos,vencimento,estado,motivo,conta_pagar_id').eq('empresa_id', E).order('criado_em', { ascending: false }).limit(300),
      diaPagamentoRT(E),
    ])
    for (const r of [bn, rg, pr, li, ex]) if (r.error) throw r.error
    const linhas = ex.data || [], ids = (k: 'recebimento_id' | 'venda_id' | 'conta_pagar_id') => [...new Set(linhas.filter(x => x.estado === 'aprovada').map(x => x[k] as string | null).filter((x): x is string => !!x))]
    const buscar = async (t: string, c: string, l: string[]) => { const s: Record<string, string> = {}; for (let i = 0; i < l.length; i += 50) { const r = await db.from(t).select('id,' + c).eq('empresa_id', E).in('id', l.slice(i, i + 50)); if (r.error) throw r.error; for (const x of (r.data || []) as unknown as Record<string, string>[]) s[x.id] = x[c] } return s }
    const [rec, ven, cp] = await Promise.all([buscar('financeiro_recebimentos', 'status', ids('recebimento_id')), buscar('vendas_obras', 'status', ids('venda_id')), buscar('financeiro_contas_pagar', 'status', ids('conta_pagar_id'))])
    return resp({ acesso: ac, diaRT, beneficiarios: bn.data, regras: rg.data, premios: pr.data, linhas: li.data,
      extras: linhas.map(x => ({ ...x, conta: x.conta_pagar_id ? cp[x.conta_pagar_id] || null : null, alerta: x.estado !== 'aprovada' ? null : rec[x.recebimento_id || ''] === 'cancelado' ? 'O recebimento foi cancelado depois da aprovação. Confira a conta a pagar.' : ven[x.venda_id || ''] === 'cancelada' ? 'A venda foi cancelada depois da aprovação. Confira a conta a pagar.' : null })) })
  } catch (e) { console.error('Prêmios e parceiros GET', e); return resp({ error: 'Não foi possível consultar. Tente de novo.' }, 503) }
}

export async function POST(req: NextRequest) {
  const u = await autenticarTenant(req); if (!u) return resp({ error: 'Sessão inválida.' }, 401)
  if (process.env.VERCEL_ENV === 'preview') return resp({ error: 'Prévia somente leitura.' }, 403)
  const b = await req.json().catch(() => null), E = u.empresa_id
  try {
    const ac = await acessoComissao(u)
    if (['rt', 'premio', 'encerrar_premio'].includes(b?.acao) && !ac.master) return resp({ error: 'Só o Master define prêmio e comissão de parceiro.' }, 403)
    if (['aprovar', 'cancelar'].includes(b?.acao) && !ac.aprovar) return resp({ error: 'Sem autorização para aprovar.' }, 403)
    const benef = async (id: string, tipo: string) => { const r = await db.from('comercial_beneficiarios').select('id').eq('empresa_id', E).eq('id', id).eq('tipo', tipo).eq('ativo', true).maybeSingle(); if (r.error) throw r.error; return !!r.data }
    if (b?.acao === 'rt') {
      if (!uuid(b.beneficiarioId) || !dia(b.inicio)) return resp({ error: 'Escolha o parceiro e a data.' }, 422)
      if (!Number.isInteger(b.bps) || b.bps < 0 || b.bps > 10000) return resp({ error: 'Percentual inválido.' }, 422)
      if (!diaSemanaValido(b.diaSemana)) return resp({ error: 'Escolha o dia da semana do pagamento.' }, 422)
      if (!await benef(b.beneficiarioId, 'parceiro')) return resp({ error: 'Parceiro não encontrado.' }, 404)
      const d = await db.from('configuracoes_gerais').upsert({ chave: chaveDiaRT(E), valor: String(b.diaSemana), empresa_id: E, updated_at: new Date().toISOString() }, { onConflict: 'chave' }); if (d.error) throw d.error
      const r = await db.from('comercial_rt_regras').upsert({ empresa_id: E, beneficiario_id: b.beneficiarioId, inicio: b.inicio, percentual_bps: b.bps, criado_por: u.id }, { onConflict: 'empresa_id,beneficiario_id,inicio' }).select('id').single(); if (r.error) throw r.error
      await auditar(E, 'rt', r.data.id, 'definida', { beneficiario: b.beneficiarioId, inicio: b.inicio, bps: b.bps, diaSemana: b.diaSemana }, u.id)
      return resp({ ok: true })
    }
    if (b?.acao === 'premio') {
      const nome = typeof b.nome === 'string' ? b.nome.trim().replace(/\s+/g, ' ') : ''
      if (!nome || nome.length > 80) return resp({ error: 'Dê um nome ao prêmio.' }, 422)
      if (!Array.isArray(b.linhas) || !b.linhas.length || b.linhas.length > 200 || !b.linhas.every(uuid)) return resp({ error: 'Escolha ao menos uma linha.' }, 422)
      if (!centavos(b.meta) || !centavos(b.premio)) return resp({ error: 'Informe o valor a vender e o valor do prêmio.' }, 422)
      if (!mesValido(b.inicio)) return resp({ error: 'Informe a partir de qual mês vale.' }, 422)
      if (b.beneficiarioId && (!uuid(b.beneficiarioId) || !await benef(b.beneficiarioId, 'vendedor'))) return resp({ error: 'Vendedor não encontrado.' }, 404)
      const ids = [...new Set(b.linhas as string[])], l = await db.from('linhas').select('id').in('id', ids); if (l.error) throw l.error
      if ((l.data || []).length !== ids.length) return resp({ error: 'Alguma linha não existe mais. Recarregue a tela.' }, 422)
      const r = await db.from('comercial_premios_linha').insert({ empresa_id: E, nome, linhas: ids, beneficiario_id: b.beneficiarioId || null, meta_centavos: b.meta, premio_centavos: b.premio, repete: b.repete === true, inicio: b.inicio, criado_por: u.id }).select('id').single(); if (r.error) throw r.error
      await auditar(E, 'premio', r.data.id, 'criado', { nome, linhas: ids, meta: b.meta, premio: b.premio, repete: b.repete === true, inicio: b.inicio }, u.id)
      return resp({ ok: true })
    }
    if (!uuid(b?.id)) return resp({ error: 'Dados inválidos.' }, 422)
    if (b.acao === 'encerrar_premio') {
      if (!mesValido(b.fim)) return resp({ error: 'Informe o último mês.' }, 422)
      const r = await db.from('comercial_premios_linha').update({ fim: b.fim }).eq('empresa_id', E).eq('id', b.id).lte('inicio', b.fim).select('id').maybeSingle(); if (r.error) throw r.error
      if (!r.data) return resp({ error: 'O último mês não pode ser antes do início.' }, 422)
      await auditar(E, 'premio', b.id, 'encerrado', { fim: b.fim }, u.id)
      return resp({ ok: true })
    }
    if (b.acao === 'cancelar') {
      const motivo = typeof b.motivo === 'string' ? b.motivo.trim().slice(0, 300) : ''
      if (motivo.length < 3) return resp({ error: 'Informe o motivo.' }, 422)
      const r = await db.from('comercial_extras_apurados').update({ estado: 'cancelada', motivo }).eq('empresa_id', E).eq('id', b.id).eq('estado', 'calculada').select('id').maybeSingle(); if (r.error) throw r.error
      if (!r.data) return resp({ error: 'Só o que está esperando aprovação pode ser cancelado.' }, 409)
      await auditar(E, 'extra', b.id, 'cancelada', { motivo }, u.id)
      return resp({ ok: true })
    }
    if (b.acao === 'aprovar') {
      if (b.confirmo !== true || !dia(b.vencimento)) return resp({ error: 'Informe a data do pagamento e confirme.' }, 422)
      const x = await db.from('comercial_extras_apurados').select('*').eq('empresa_id', E).eq('id', b.id).maybeSingle(); if (x.error) throw x.error
      if (x.data?.estado !== 'calculada') return resp({ error: 'Já foi aprovado ou cancelado. Recarregue a tela.' }, 409)
      if (x.data.recebimento_id) {
        const r = await db.from('financeiro_recebimentos').select('status').eq('empresa_id', E).eq('id', x.data.recebimento_id).maybeSingle(); if (r.error) throw r.error
        if (!r.data || r.data.status === 'cancelado') return resp({ error: 'O recebimento foi cancelado. Cancele esta comissão.' }, 409)
      }
      const p = await db.from('comercial_beneficiarios').select('nome,rh_pessoa_id').eq('empresa_id', E).eq('id', x.data.beneficiario_id).single(); if (p.error) throw p.error
      // O id da conta é o id do lançamento: repetir nunca gera segunda conta.
      const c = await db.from('financeiro_contas_pagar').insert({ id: x.data.id, empresa_id: E, fornecedor_nome: p.data.nome, descricao: x.data.descricao, parcela: '1/1', vencimento: b.vencimento, valor: Number(x.data.valor_centavos) / 100, status: 'aberto', origem: x.data.origem === 'rt' ? 'comissao_parceiro' : 'premio_vendedor', criado_por_id: u.id, criado_por_nome: u.nome, rh_pessoa_id: p.data.rh_pessoa_id })
      if (c.error && c.error.code !== '23505') throw c.error
      const r = await db.from('comercial_extras_apurados').update({ estado: 'aprovada', vencimento: b.vencimento, conta_pagar_id: x.data.id, aprovado_por: u.id, aprovado_em: new Date().toISOString() }).eq('empresa_id', E).eq('id', b.id).eq('estado', 'calculada'); if (r.error) throw r.error
      await auditar(E, 'extra', b.id, 'aprovada', { valor: x.data.valor_centavos, vencimento: b.vencimento }, u.id)
      return resp({ ok: true })
    }
    return resp({ error: 'Ação inválida.' }, 400)
  } catch (e) { console.error('Prêmios e parceiros POST', e); return resp({ error: 'Não foi possível concluir. Tente de novo.' }, 503) }
}
