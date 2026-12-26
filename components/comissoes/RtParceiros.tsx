'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { DIAS_SEMANA } from '@/lib/comissaoPagamento'
import { percentualPontosBase } from '@/lib/simulacaoComissoes'
import { hojeBrasil } from '@/lib/rhJornada'
import { apiPremios, campo, dataBR, type DadosPremios } from './apiPremios'

export default function RtParceiros({ parceiros }: { parceiros: { id: string; nome: string }[] }) {
  const [d, setD] = useState<DadosPremios | null>(null), [erro, setErro] = useState(''), [ok, setOk] = useState(''), [ocupado, setOcupado] = useState(false)
  const [quem, setQuem] = useState(''), [pct, setPct] = useState(''), [inicio, setInicio] = useState(hojeBrasil()), [dia, setDia] = useState('')
  const carregar = useCallback(async () => { try { const x = await apiPremios<DadosPremios>(); setD(x); setDia(x.diaRT ? String(x.diaRT) : '') } catch (e) { setErro(e instanceof Error ? e.message : 'Não carregou.') } }, [])
  useEffect(() => { void carregar() }, [carregar])
  async function salvar() {
    const bps = percentualPontosBase(pct); setErro(''); setOk('')
    if (bps === null) { setErro('Confira o percentual.'); return }
    setOcupado(true)
    try { await apiPremios({ acao: 'rt', beneficiarioId: quem, inicio, bps, diaSemana: Number(dia) }); setQuem(''); setPct(''); setOk('Comissão do parceiro salva.'); await carregar() } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao salvar.') } finally { setOcupado(false) }
  }
  const hoje = hojeBrasil()
  return <section className="space-y-3 rounded-xl border p-4"><h2 className="font-bold">Comissão do parceiro</h2>
    <p className="text-sm text-slate-600">O parceiro recebe na proporção do que o cliente pagou: pagou metade da venda, sai metade da comissão. Vale o percentual do dia da venda.</p>
    {erro && <p role="alert" className="rounded bg-red-50 p-2 text-sm text-red-800">{erro}</p>}{ok && <p role="status" className="rounded bg-emerald-50 p-2 text-sm text-emerald-800">{ok}</p>}
    {d && <ul className="space-y-1 text-sm">{parceiros.map(p => { const regras = d.regras.filter(r => r.beneficiario_id === p.id), r = regras.find(x => x.inicio <= hoje), f = regras.filter(x => x.inicio > hoje).pop(); return <li key={p.id}><strong>{p.nome}</strong>: {r?.percentual_bps ? `${(r.percentual_bps / 100).toLocaleString('pt-BR')}% nas vendas desde ${dataBR(r.inicio)}` : 'sem comissão'}{f ? `; ${(f.percentual_bps / 100).toLocaleString('pt-BR')}% a partir de ${dataBR(f.inicio)}` : ''}</li> })}</ul>}
    {!parceiros.length ? <p className="text-sm">Cadastre o parceiro acima para definir a comissão.</p> : <div className="grid gap-3 sm:grid-cols-2">
      <label className="min-w-0 text-sm">Parceiro<select className={campo} value={quem} onChange={e => setQuem(e.target.value)}><option value="">Escolher</option>{parceiros.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></label>
      <label className="min-w-0 text-sm">Comissão %<input inputMode="decimal" placeholder="5" className={campo} value={pct} onChange={e => setPct(e.target.value)} /></label>
      <label className="min-w-0 text-sm">Vendas a partir de<input type="date" className={campo} value={inicio} onChange={e => setInicio(e.target.value)} /></label>
      <label className="min-w-0 text-sm">Pagar em qual dia, depois do recebimento (vale para todos)<select className={campo} value={dia} onChange={e => setDia(e.target.value)}><option value="">Escolher</option>{DIAS_SEMANA.map((n, i) => i ? <option key={i} value={i}>{n}</option> : null)}</select></label></div>}
    {parceiros.length > 0 && <p className="text-xs text-slate-600">Para parar, salve 0% com a data a partir da qual não paga mais.</p>}
    <div className="flex flex-wrap items-center gap-3">{parceiros.length > 0 && <button type="button" disabled={ocupado || !quem || !pct || !inicio || !dia} onClick={() => void salvar()} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white disabled:opacity-50">{ocupado ? 'Salvando...' : 'Salvar comissão do parceiro'}</button>}<Link className="text-sm text-blue-700 underline" href="/crm/comissoes?aba=extras">Ver o que falta aprovar</Link></div>
  </section>
}
