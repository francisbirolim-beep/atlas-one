'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { apiPonto, mensagem } from '@/components/ponto/apiPonto'
import { AvisoTeste, saldoTexto } from '@/components/ponto/FolhaPonto'
import type { LinhaRelatorio } from '@/lib/rhBancoHoras'
import { formatarMinutos, hojeBrasil } from '@/lib/rhJornada'

type Dados = { inicio: string; fim: string; emitido_em: string; empresa: string; linhas: LinhaRelatorio[] }
const br = (d: string) => d.split('-').reverse().join('/')
/** Horas de todos no período, para conferir e mandar ao escritório de contabilidade. */
export default function RelatorioHoras() {
  const hoje = hojeBrasil(), [inicio, setInicio] = useState(hoje.slice(0, 8) + '01'), [fim, setFim] = useState(hoje), [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState(''), [lendo, setLendo] = useState(false)
  const buscar = useCallback(async (i: string, f: string) => { setLendo(true); setErro(''); try { setD(await apiPonto<Dados>(`/banco?inicio=${i}&fim=${f}`)) } catch (e) { setD(null); setErro(mensagem(e)) } finally { setLendo(false) } }, [])
  useEffect(() => { const h = hojeBrasil(); void buscar(h.slice(0, 8) + '01', h) }, [buscar])
  const soma = (k: 'previsto' | 'trabalhado' | 'a_mais' | 'a_menos' | 'saldo' | 'pago' | 'folga' | 'extra' | 'banco') => (d?.linhas || []).reduce((t, l) => t + l[k], 0), falta = (d?.linhas || []).filter(l => l.dias_a_resolver)
  const COL: [string, (l: LinhaRelatorio) => string, string][] = [['Previsto', l => formatarMinutos(l.previsto), formatarMinutos(soma('previsto'))], ['Trabalhado', l => formatarMinutos(l.trabalhado), formatarMinutos(soma('trabalhado'))], ['A mais', l => formatarMinutos(l.a_mais), formatarMinutos(soma('a_mais'))], ['A menos', l => formatarMinutos(l.a_menos), formatarMinutos(soma('a_menos'))], ['Saldo do período', l => saldoTexto(l.saldo), saldoTexto(soma('saldo'))], ['Faltas', l => String(l.faltas), String((d?.linhas || []).reduce((t, l) => t + l.faltas, 0))], ['Já pago', l => formatarMinutos(l.pago), formatarMinutos(soma('pago'))], ['Folga do banco', l => formatarMinutos(l.folga), formatarMinutos(soma('folga'))], ['Hora extra a pagar', l => saldoTexto(l.extra), saldoTexto(soma('extra'))], ['Banco de horas', l => saldoTexto(l.banco), saldoTexto(soma('banco'))]]
  const campo = 'mt-1 block w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'
  return <main className="min-h-screen bg-white p-4 pb-28 text-slate-900 sm:p-6 print:min-h-0 print:p-0"><style>{'@media print{@page{size:A4 landscape;margin:10mm}}'}</style><div className="mx-auto max-w-6xl space-y-4">
    <div className="space-y-3 print:hidden"><Link href="/ponto/equipe" className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-bold">Voltar</Link>
      <form onSubmit={e => { e.preventDefault(); void buscar(inicio, fim) }} className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2 sm:grid-cols-4 sm:items-end"><label className="min-w-0 text-xs font-semibold">De<input required type="date" max={hoje} value={inicio} onChange={e => setInicio(e.target.value)} className={campo} /></label><label className="min-w-0 text-xs font-semibold">Até<input required type="date" value={fim} onChange={e => setFim(e.target.value)} className={campo} /></label><button disabled={lendo} className="min-h-12 rounded-lg bg-blue-900 px-4 text-sm font-bold text-white disabled:opacity-60">{lendo ? 'Somando...' : 'Mostrar'}</button>{d && <button type="button" onClick={() => window.print()} className="min-h-12 rounded-lg border px-4 text-sm font-bold">Imprimir ou salvar PDF</button>}</form></div>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {d && <><header><h1 className="text-xl font-bold">Relatório de horas</h1><p className="text-sm">{d.empresa} · {br(d.inicio)} a {br(d.fim)}</p><p className="text-xs">Emitido em {new Date(d.emitido_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p></header><AvisoTeste />
      {falta.length > 0 && <p className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950"><strong>Ainda não está completo.</strong> Falta resolver: {falta.map(l => `${l.nome} (${l.dias_a_resolver === 1 ? '1 dia' : l.dias_a_resolver + ' dias'})`).join(', ')}. Esses dias não entram na soma.</p>}
      {!d.linhas.length ? <p className="rounded-xl border p-6 text-center text-sm">Ninguém tem ponto neste período.</p> : <>
        <ul className="space-y-2 md:hidden print:hidden">{d.linhas.map(l => <li key={l.rh_pessoa_id} className="rounded-xl border p-3 text-sm"><h2 className="break-words font-bold">{l.nome}</h2><dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">{COL.map(([t, v]) => <div key={t} className="min-w-0"><dt className="text-xs text-slate-600">{t}</dt><dd className="font-semibold tabular-nums">{v(l)}</dd></div>)}</dl></li>)}</ul>
        <div className="hidden overflow-x-auto md:block print:block"><table className="w-full border-collapse text-left text-xs"><thead><tr>{['Colaborador', ...COL.map(c => c[0])].map(t => <th key={t} className="border bg-slate-100 p-1.5 align-bottom">{t}</th>)}</tr></thead><tbody>{d.linhas.map(l => <tr key={l.rh_pessoa_id} className="break-inside-avoid"><td className="border p-1.5 font-semibold">{l.nome}</td>{COL.map(([t, v]) => <td key={t} className="whitespace-nowrap border p-1.5 tabular-nums">{v(l)}</td>)}</tr>)}</tbody><tfoot><tr>{['Total', ...COL.map(c => c[2])].map((v, i) => <td key={i} className="whitespace-nowrap border bg-slate-50 p-1.5 font-bold tabular-nums">{v}</td>)}</tr></tfoot></table></div>
        <p className="text-xs">A mais e a menos são somados dia a dia, em horas de relógio, sem o adicional. Domingo, feriado e hora noturna não estão separados. Já pago e folga seguem os meses do período. Hora extra a pagar e banco são o saldo de hoje, somando todos os meses.</p></>}
    </>}
  </div></main>
}
