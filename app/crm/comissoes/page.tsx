'use client'
import CampoMoeda from '@/components/CampoMoeda'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { vencimentoSugerido } from '@/lib/comissaoPagamento'
import { hojeBrasil } from '@/lib/rhJornada'
import PremiosParceiros from '@/components/comissoes/PremiosParceiros'

// Comissões de vendedores. Tudo desativado até um Master (ou quem ele autorizar) aprovar uma política.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Aba = 'apuracao' | 'politicas' | 'historico' | 'extras' | 'obras' | 'acessos'
const brl = (c: number | null | undefined) => c == null ? '—' : (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const estados: Record<string, string> = { calculada: 'Calculada', sem_politica: 'Sem política aprovada', politica_rascunho: 'Política só em rascunho', politica_conflitante: 'Políticas conflitantes', faixas_invalidas: 'Faixas inválidas', base_nao_suportada: 'Base/momento ainda não suportado' }
const mesAtual = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 7)
const reais = (s: string) => Math.round(Number(String(s).replace(',', '.')) * 100)

export default function ComissoesPage() {
  const [aba, setAba] = useState<Aba>('apuracao')
  const [painel, setPainel] = useState<any>(null)
  const [erro, setErro] = useState(''); const [msg, setMsg] = useState('')

  const chamar = useCallback(async (url: string, init?: RequestInit) => {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw Error('Sessão expirada')
    const r = await fetch(url, { ...init, headers: { ...(init?.headers || {}), Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw Error(j.error || j.erro || 'Não foi possível concluir')
    return j
  }, [])
  const acao = useCallback(async (corpo: any, ok: string) => {
    setErro(''); setMsg('')
    try { const j = await chamar('/api/comercial/comissoes', { method: 'POST', body: JSON.stringify(corpo) }); setMsg(j.aviso || ok); return true }
    catch (e) { setErro(e instanceof Error ? e.message : 'Falha'); return false }
  }, [chamar])
  const carregar = useCallback(async () => {
    try { setPainel(await chamar('/api/comercial/comissoes?modo=painel')) } catch (e) { setPainel(null); setErro(e instanceof Error ? e.message : 'Falha ao carregar') }
  }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { const a = new URLSearchParams(window.location.search).get('aba'); if (a === 'historico' || a === 'extras') setAba(a) }, [])

  const ac = painel?.acesso
  const abas: [Aba, string, boolean][] = [['apuracao', 'Apuração', true], ['politicas', 'Políticas', true], ['historico', 'Demonstrativo', true], ['extras', 'Prêmios e parceiros', !!(ac?.configurar || ac?.aprovar)], ['obras', 'Vendedor por obra', !!ac?.configurar], ['acessos', 'Acessos', !!ac?.master]]
  const nomeVend = (id: string) => painel?.vendedores?.find((v: any) => v.id === id)?.nome || 'Vendedor'

  return <main className="min-h-screen bg-slate-50 p-3 text-slate-900 sm:p-6">
    <header className="mb-4 rounded-2xl bg-slate-900 p-5 text-white">
      <Link href="/crm/comercial" className="text-xs text-teal-300">← Central Comercial</Link>
      <h1 className="mt-1 text-2xl font-bold">Comissões dos vendedores</h1>
      <p className="mt-1 text-sm text-slate-300">Nada é calculado sem política aprovada. Pagamento só é gerado após aprovação da apuração.</p>
      <p className="mt-1 text-xs text-slate-400">A comissão de cada vendedor é definida no cadastro dele, em <Link className="underline" href="/rh/pessoas">RH</Link>. Quando o mês fecha, ela aparece aqui em Demonstrativo para aprovar.</p>
    </header>
    {erro && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-red-700">{erro}</p>}
    {msg && <p className="mb-3 rounded bg-emerald-50 p-3 text-emerald-800">{msg}</p>}
    {!painel && !erro && <p>Carregando…</p>}
    {painel && <>
      <nav className="mb-4 flex gap-2 overflow-x-auto pb-1">{abas.filter(a => a[2]).map(([id, nome]) => <button key={id} onClick={() => { setAba(id); setErro(''); setMsg('') }} className={'min-h-11 shrink-0 rounded-lg px-4 py-2 text-sm font-semibold ' + (aba === id ? 'bg-teal-700 text-white' : 'bg-white shadow-sm')}>{nome}</button>)}</nav>
      {aba === 'apuracao' && <Apuracao chamar={chamar} acao={acao} ac={ac} />}
      {aba === 'politicas' && <Politicas painel={painel} acao={async (c: any, o: string) => { const ok = await acao(c, o); if (ok) carregar(); return ok }} nomeVend={nomeVend} />}
      {aba === 'historico' && <Historico chamar={chamar} acao={acao} ac={ac} nomeVend={nomeVend} dia={painel.diaPagamento} noHolerite={(id: string) => !!painel.vendedores.find((v: any) => v.id === id)?.pagar_no_holerite} />}
      {aba === 'extras' && <PremiosParceiros />}
      {aba === 'obras' && <Obras chamar={chamar} acao={acao} vendedores={painel.vendedores.filter((v: any) => v.ativo && v.usuario_id)} />}
      {aba === 'acessos' && <Acessos painel={painel} acao={async (c: any, o: string) => { const ok = await acao(c, o); if (ok) carregar(); return ok }} />}
    </>}
  </main>
}

function Apuracao({ chamar, acao, ac }: any) {
  const [comp, setComp] = useState(mesAtual)
  const [dados, setDados] = useState<any>(null); const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { setDados(null); setAviso(''); try { setDados(await chamar('/api/comercial/comissoes?modo=apuracao&competencia=' + comp)) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar, comp])
  useEffect(() => { carregar() }, [carregar])
  return <section className="grid gap-3">
    <label className="grid max-w-xs gap-1 text-sm">Competência<input className="rounded border bg-white p-2" type="month" value={comp} onChange={e => e.target.value && setComp(e.target.value)} /></label>
    {aviso && <p className="text-sm text-red-700">{aviso}</p>}
    {!dados && !aviso && <p>Calculando…</p>}
    {dados?.linhas.length === 0 && <p className="rounded bg-white p-3 text-sm">Nenhum vendedor cadastrado ativo.</p>}
    {dados?.linhas.map((l: any) => <article key={l.beneficiarioId} className="rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="text-lg font-bold">{l.nome}</h2>
      <p className="text-sm text-slate-600">{estados[l.estado] || l.estado}</p>
      <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <p className="text-sm">Vendas<br /><b>{l.vendas}</b></p><p className="text-sm">Base do mês<br /><b>{brl(l.baseTotalCentavos)}</b></p>
        <p className="text-sm">Comissão calculada<br /><b>{brl(l.comissaoCentavos)}</b></p><p className="text-sm">Já registrado<br /><b>{brl(l.registradoCentavos)}</b></p>
      </div>
      {l.semVinculo > 0 && <p className="mt-2 text-xs text-amber-700">{l.semVinculo} venda(s) do mês sem vendedor vinculado à obra (ver aba “Vendedor por obra”). Não entram em nenhum cálculo.</p>}
      {ac.configurar && l.estado === 'calculada' && l.ajuste && l.ajuste.tipo !== 'nenhum' && <button className="mt-3 min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white" onClick={async () => { if (await acao({ acao: 'registrar_apuracao', beneficiarioId: l.beneficiarioId, competencia: comp }, 'Apuração registrada. Aprove no Demonstrativo.')) carregar() }}>{l.registros?.length ? (l.ajuste.tipo === 'estorno' ? 'Registrar estorno ' : 'Registrar complemento ') + brl(Math.abs(l.ajuste.deltaCentavos)) : 'Registrar apuração'}</button>}
    </article>)}
  </section>
}

function Politicas({ painel, acao, nomeVend }: any) {
  const [faixas, setFaixas] = useState([{ de: '0', ate: '', pct: '' }])
  const [f, setF] = useState<any>({ beneficiarioId: '', inicio: '', fim: '', base: '', gatilho: '', modo: '' })
  const ac = painel.acesso
  const montar = () => faixas.map((x, i) => ({ deCentavos: reais(x.de || '0'), ateCentavos: i === faixas.length - 1 ? null : reais(x.ate), bps: Math.round(Number(String(x.pct).replace(',', '.')) * 100) }))
  const sel = (k: string, rot: string, ops: [string, string][], bloq: string[] = []) => <label className="grid gap-1 text-sm">{rot}<select required className="rounded border p-2" value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })}><option value="">Selecione…</option>{ops.map(([v, n]) => <option key={v} value={v} disabled={bloq.includes(v)}>{n}{bloq.includes(v) ? ' (em breve)' : ''}</option>)}</select></label>
  return <section className="grid gap-4">
    {ac.configurar && <form className="rounded-2xl bg-white p-4 shadow-sm" onSubmit={async e => { e.preventDefault(); if (await acao({ acao: 'proposta', ...f, fim: f.fim || null, faixas: montar() }, 'Política criada em rascunho. Ela só vale depois de aprovada.')) { setFaixas([{ de: '0', ate: '', pct: '' }]) } }}>
      <h2 className="text-lg font-bold">Nova política (nasce em rascunho)</h2>
      <div className="my-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sel('beneficiarioId', 'Vendedor', painel.vendedores.filter((v: any) => v.ativo).map((v: any) => [v.id, v.nome]))}
        <label className="grid gap-1 text-sm">Vigência: início<input required type="date" className="rounded border p-2" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} /></label>
        <label className="grid gap-1 text-sm">Vigência: fim (opcional)<input type="date" className="rounded border p-2" value={f.fim} onChange={e => setF({ ...f, fim: e.target.value })} /></label>
        {sel('base', 'Base de cálculo', [['valor_venda', 'Valor da venda'], ['margem', 'Margem'], ['valor_recebido', 'Valor recebido']], ['margem'])}
        {sel('gatilho', 'Comissão devida na', [['venda', 'Venda'], ['recebimento', 'Recebimento']])}
        {sel('modo', 'Como aplicar as faixas', [['faixa_total', 'Percentual da faixa atingida sobre o total do mês'], ['marginal', 'Percentual de cada faixa só sobre a parte dentro dela']])}
      </div>
      <p className="mb-2 text-xs text-slate-600">Combinações disponíveis: <b>valor da venda na venda</b> ou <b>valor recebido no recebimento</b> (soma recebimentos do mês, sem descontos e sem cancelados, ligados à obra do vendedor).</p>
      <p className="mb-1 text-sm font-semibold">Faixas de faturamento mensal (a última não tem teto)</p>
      {faixas.map((x, i) => <div key={i} className="mb-2 grid grid-cols-3 gap-2">
        <label className="grid gap-1 text-xs">De (R$)<CampoMoeda readOnly={i === 0} className="rounded border p-2" value={x.de} onValue={v => setFaixas(faixas.map((y, j) => j === i ? { ...y, de: v } : y))} /></label>
        <label className="grid gap-1 text-xs">Até (R$){i === faixas.length - 1 ? ' sem teto' : ''}<CampoMoeda disabled={i === faixas.length - 1} className="rounded border p-2" value={i === faixas.length - 1 ? '' : x.ate} onValue={v => setFaixas(faixas.map((y, j) => j === i ? { ...y, ate: v } : j === i + 1 ? { ...y, de: v } : y))} /></label>
        <label className="grid gap-1 text-xs">Percentual (%)<input required inputMode="decimal" className="rounded border p-2" value={x.pct} onChange={e => setFaixas(faixas.map((y, j) => j === i ? { ...y, pct: e.target.value } : y))} /></label>
      </div>)}
      <div className="flex gap-2"><button type="button" className="min-h-11 rounded-lg border px-3 text-sm" onClick={() => setFaixas([...faixas, { de: faixas[faixas.length - 1].ate, ate: '', pct: '' }])}>+ Faixa</button>
        {faixas.length > 1 && <button type="button" className="min-h-11 rounded-lg border px-3 text-sm" onClick={() => setFaixas(faixas.slice(0, -1))}>Remover última</button>}
        <button className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar rascunho</button></div>
    </form>}
    <div className="grid gap-3">{painel.politicas.map((p: any) => <article key={p.id} className="rounded-2xl bg-white p-4 shadow-sm">
      <h3 className="font-bold">{nomeVend(p.beneficiario_id)} · {p.inicio}{p.fim ? ' a ' + p.fim : ' em diante'}</h3>
      <p className="text-sm text-slate-600">{p.estado === 'rascunho' ? 'Rascunho (não calcula)' : p.estado === 'aprovada' ? 'Aprovada' : 'Encerrada'} · base: {p.base} · devida no(a): {p.gatilho} · {p.modo === 'marginal' ? 'faixas por parte' : 'faixa atingida'}</p>
      <ul className="mt-1 text-sm">{(p.faixas as any[]).map((x, i) => <li key={i}>{brl(x.deCentavos)} {x.ateCentavos === null ? 'em diante' : 'até ' + brl(x.ateCentavos)}: {(x.bps / 100).toLocaleString('pt-BR')}%</li>)}</ul>
      {ac.aprovar && p.estado === 'rascunho' && <button className="mt-2 min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white" onClick={() => { if (confirm('Aprovar esta política? Ela passa a valer para os cálculos.')) acao({ acao: 'aprovar_politica', id: p.id, confirmo: true }, 'Política aprovada.') }}>Aprovar política</button>}
    </article>)}</div>
  </section>
}

function Historico({ chamar, acao, ac, nomeVend, dia, noHolerite }: any) {
  const [h, setH] = useState<any[] | null>(null); const [datas, setDatas] = useState<Record<string, string>>({})
  const data = (x: any) => datas[x.id] ?? vencimentoSugerido(x.competencia, dia, hojeBrasil())
  const carregar = useCallback(async () => { try { setH((await chamar('/api/comercial/comissoes?modo=historico')).historico) } catch { setH([]) } }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  const rot: Record<string, string> = { calculada: 'Aguardando aprovação', aprovada: 'Aprovada (conta a pagar)', paga: 'Paga', cancelada: 'Cancelada' }
  const comData = (x: any) => Number(x.valor_centavos) > 0 && !noHolerite(x.beneficiario_id)
  const situacao = (x: any) => x.holerite_id ? 'Paga no holerite' : x.estado === 'aprovada' && !x.conta_pagar_id && Number(x.valor_centavos) > 0 ? 'Aprovada (vai no holerite)' : rot[x.estado] || x.estado
  async function aprovar(x: any) {
    if (Number(x.valor_centavos) > 0 && !comData(x)) { if (confirm(`Aprovar ${brl(Number(x.valor_centavos))} para ${nomeVend(x.beneficiario_id)}, para pagar no holerite?`) && await acao({ acao: 'aprovar_apuracao', id: x.id, confirmo: true }, 'Comissão aprovada. Ela entra na prévia do holerite.')) carregar(); return }
    const venc = Number(x.valor_centavos) > 0 ? data(x) : ''
    if (!confirm(venc ? `Aprovar ${brl(Number(x.valor_centavos))} para ${nomeVend(x.beneficiario_id)}, com pagamento em ${venc.split('-').reverse().join('/')}?` : 'Aprovar este estorno?')) return
    if (await acao({ acao: 'aprovar_apuracao', id: x.id, confirmo: true, vencimento: venc || undefined }, 'Apuração aprovada' + (venc ? ' e conta a pagar gerada.' : '.'))) carregar()
  }
  return <section className="grid gap-3">
    <button className="min-h-11 max-w-xs rounded-lg border bg-white px-4 text-sm print:hidden" onClick={() => window.print()}>Imprimir demonstrativo</button>
    {!h && <p>Carregando…</p>}
    {h?.length === 0 && <p className="rounded bg-white p-3 text-sm">Nada registrado ainda.</p>}
    {h?.map(x => <article key={x.id} className="rounded-xl bg-white p-3 shadow-sm">
      <p className="font-semibold">{nomeVend(x.beneficiario_id)} · {x.competencia} · {x.tipo}{x.seq > 1 ? ' #' + x.seq : ''}</p>
      <p className="text-sm">Base {brl(Number(x.base_total_centavos))} · Valor <b>{brl(Number(x.valor_centavos))}</b> · {situacao(x)}</p>
      {ac.aprovar && x.estado === 'calculada' && <div className="mt-2 flex flex-wrap items-end gap-2 print:hidden">{comData(x) && <label className="grid gap-1 text-xs">Pagar em<input type="date" className="min-h-11 rounded border bg-white p-2 text-sm" value={data(x)} onChange={e => setDatas({ ...datas, [x.id]: e.target.value })} /></label>}<button disabled={comData(x) && !data(x)} className="min-h-11 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50" onClick={() => aprovar(x)}>Aprovar</button>
        <button className="min-h-11 rounded-lg border px-4 text-sm" onClick={async () => { const m = prompt('Motivo do cancelamento:'); if (m && await acao({ acao: 'cancelar_apuracao', id: x.id, motivo: m }, 'Cancelada.')) carregar() }}>Cancelar</button></div>}
    </article>)}
  </section>
}

function Obras({ chamar, acao, vendedores }: any) {
  const [o, setO] = useState<any>(null); const [sem, setSem] = useState(true)
  const carregar = useCallback(async () => { try { setO(await chamar('/api/comercial/comissoes?modo=obras')) } catch { setO({ obras: [] }) } }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  const lista = (o?.obras || []).filter((x: any) => !sem || !x.vendedor)
  return <section className="grid gap-3">
    <p className="text-sm text-slate-600">Indique quem vendeu cada obra. Marque “retroativo” para obras antigas: vale para vendas anteriores ao registro. Depois de definido, o vendedor da obra não é alterado aqui, para preservar o histórico.</p>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sem} onChange={e => setSem(e.target.checked)} /> Mostrar só obras sem vendedor</label>
    {o?.truncado && <p className="text-xs text-amber-700">Mostrando as 1.000 obras mais recentes.</p>}
    {!o && <p>Carregando…</p>}
    {lista.map((x: any) => <form key={x.id} className="grid gap-2 rounded-xl bg-white p-3 shadow-sm sm:grid-cols-[1fr_auto_auto_auto] sm:items-end" onSubmit={async e => { e.preventDefault(); const fd = new FormData(e.currentTarget); if (await acao({ acao: 'vincular_vendedor_obra', obraId: x.id, beneficiarioId: fd.get('v'), retroativo: fd.get('r') === 'on' }, 'Vendedor vinculado.')) carregar() }}>
      <p className="text-sm"><b>{x.nome || 'Obra'}</b> {x.numero ? '#' + x.numero : ''}{x.vendedor && <span className="text-slate-600"> · {x.vendedor}{x.retroativo ? ' (retroativo)' : ''}</span>}</p>
      {!x.vendedor && <><select required name="v" className="rounded border p-2 text-sm"><option value="">Vendedor…</option>{vendedores.map((v: any) => <option key={v.id} value={v.id}>{v.nome}</option>)}</select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="r" /> retroativo</label>
        <button className="min-h-11 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white">Vincular</button></>}
    </form>)}
  </section>
}

function Acessos({ painel, acao }: any) {
  const mapa = new Map<string, any>((painel.acessos || []).map((a: any) => [a.usuario_id, a]))
  return <section className="grid gap-3">
    <p className="text-sm text-slate-600">O Master sempre tem acesso total. Aqui você libera outros usuários: consultar, configurar (políticas, apuração, vendedor por obra) e aprovar (políticas, apurações e geração de conta a pagar).</p>
    {painel.usuarios.map((u: any) => { const a = mapa.get(u.id) || {}; return <form key={u.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 shadow-sm" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); acao({ acao: 'conceder_acesso', usuarioId: u.id, consultar: f.get('c') === 'on', configurar: f.get('g') === 'on', aprovar: f.get('a') === 'on' }, 'Acesso atualizado.') }}>
      <b className="min-w-40 text-sm">{u.nome}</b>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="c" defaultChecked={!!a.consultar} /> Consultar</label>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="g" defaultChecked={!!a.configurar} /> Configurar</label>
      <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="a" defaultChecked={!!a.aprovar} /> Aprovar</label>
      <button className="min-h-11 rounded-lg border px-4 text-sm">Salvar</button>
    </form> })}
  </section>
}
