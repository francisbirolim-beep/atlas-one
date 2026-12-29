'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { formatarMinutos } from '@/lib/rhJornada'
import type { SaldoBanco } from '@/lib/rhBancoHoras'
import { apiPonto, mensagem } from './apiPonto'
import ExtratoHoras, { AZUL, botaoHoras, type DadosHoras } from './ExtratoHoras'
import { saldoTexto } from './FolhaPonto'

type Pessoa = { rh_pessoa_id: string; nome: string; ativo: boolean; proprio: boolean; saldo: SaldoBanco }
type Acao = 'pagar' | 'para_banco' | 'para_extra' | 'folga'
type Resultado = { pessoa: string; nome: string; ok: boolean; id?: string; minutos?: number; erro?: string }
const TITULO: Record<Acao, string> = { pagar: 'Dar baixa nas horas pagas', para_banco: 'Passar hora extra para o banco', para_extra: 'Passar do banco para hora extra', folga: 'Folga usando o banco' }
const campo = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'
const lado = (a: Acao, s: SaldoBanco) => Math.max(0, a === 'pagar' || a === 'para_banco' ? a === 'pagar' ? Math.min(s.extra, s.extra + s.banco) : s.extra : a === 'folga' ? Math.min(s.banco, s.extra + s.banco) : s.banco)

/** Hora extra e banco de todo mundo: baixa em lote, transferência, folga e o extrato de cada um. */
export default function HorasEquipe({ ehMaster }: { ehMaster: boolean }) {
  const [d, setD] = useState<{ hoje: string; equipe: Pessoa[] } | null>(null), [erro, setErro] = useState(''), [marcados, setMarcados] = useState<string[]>([]), [aberta, setAberta] = useState(''), [extrato, setExtrato] = useState<DadosHoras | null>(null)
  const [acao, setAcao] = useState<Acao | ''>(''), [horas, setHoras] = useState<Record<string, { h: string; m: string }>>({}), [competencia, setCompetencia] = useState(''), [dia, setDia] = useState(''), [obs, setObs] = useState(''), [holerite, setHolerite] = useState(false), [gravando, setGravando] = useState(false), [erroForm, setErroForm] = useState(''), [resultado, setResultado] = useState<Resultado[] | null>(null)
  const chaves = useRef<Record<string, string>>({}), pedido = useRef('')
  const carregar = useCallback(async () => { setD(await apiPonto('/banco?equipe=1')); setErro('') }, [])
  const lerExtrato = useCallback(async (id: string) => { pedido.current = id; const x = await apiPonto<DadosHoras>('/banco?pessoa=' + id); if (pedido.current === id) setExtrato(x) }, [])
  useEffect(() => { carregar().catch(e => setErro(mensagem(e))) }, [carregar])
  const livre = (p: Pessoa) => !p.proprio || ehMaster, podem = (d?.equipe || []).filter(livre), escolhidas = podem.filter(p => marcados.includes(p.rh_pessoa_id))
  function abrirForm(a: Acao, gente: Pessoa[]) {
    const com = gente.filter(p => lado(a, p.saldo) > 0)
    setErroForm(''); setResultado(null); setObs(''); setHolerite(false); setDia(d?.hoje || ''); setCompetencia((d?.hoje || '').slice(0, 7)); chaves.current = {}
    setHoras(Object.fromEntries(com.map(p => { const t = lado(a, p.saldo); chaves.current[p.rh_pessoa_id] = crypto.randomUUID(); return [p.rh_pessoa_id, a === 'folga' ? { h: '', m: '' } : { h: String(Math.floor(t / 60)), m: String(t % 60) }] })))
    setAcao(a)
  }
  const minutos = (id: string) => Number(horas[id]?.h || 0) * 60 + Number(horas[id]?.m || 0), noForm = podem.filter(p => horas[p.rh_pessoa_id]), total = noForm.reduce((t, p) => t + minutos(p.rh_pessoa_id), 0)
  async function gravar() {
    if (!acao) return
    const passa = noForm.find(p => minutos(p.rh_pessoa_id) > lado(acao, p.saldo)), lista = noForm.filter(p => minutos(p.rh_pessoa_id) > 0)
    if (passa) { setErroForm(`${passa.nome} só tem ${formatarMinutos(lado(acao, passa.saldo))}.`); return }
    if (!lista.length) { setErroForm('Escreva as horas de pelo menos uma pessoa.'); return }
    setGravando(true); setErroForm('')
    try {
      const r = await apiPonto<{ resultado: Resultado[] }>('/banco', 'POST', { acao, competencia, data: dia, observacao: obs, holerite, pessoas: lista.map(p => ({ id: chaves.current[p.rh_pessoa_id], pessoa: p.rh_pessoa_id, minutos: minutos(p.rh_pessoa_id) })) })
      setAcao(''); setResultado(r.resultado); setMarcados(r.resultado.filter(x => !x.ok).map(x => x.pessoa)); await carregar(); if (aberta) await lerExtrato(aberta)
    } catch (e) { setErroForm(mensagem(e)) } finally { setGravando(false) }
  }
  function abrir(id: string) { if (aberta === id) { setAberta(''); return } setAberta(id); setExtrato(null); lerExtrato(id).catch(e => setErro(mensagem(e))) }
  const todos = podem.length > 0 && escolhidas.length === podem.length, prontos = resultado?.filter(r => r.ok) || []
  return <section className="space-y-3">
    <p className="text-xs text-slate-600">O que passa do horário e o RH aprova entra como hora extra. Confira no relatório, mande ao escritório e, depois do holerite assinado e pago, dê baixa aqui. O que não for pagar passa para o banco.</p>
    <Link href="/ponto/equipe/relatorio" className={botaoHoras + ' bg-white'}>Relatório de horas do período</Link>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {!d && !erro && <p className="text-sm text-slate-600">Somando as horas...</p>}
    {resultado && <div role="status" className="rounded-xl border bg-white p-3 text-sm"><h2 className="font-bold">Resultado</h2><ul className="mt-1 divide-y">{resultado.map(r => <li key={r.pessoa} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 break-words">{r.nome}{r.ok ? `: ${formatarMinutos(r.minutos!)} gravadas` : <span className="block text-red-800">Não gravou. {r.erro}</span>}</span></li>)}</ul>{prontos.length > 0 && <Link href={'/ponto/espelho?recibos=' + prontos.map(r => r.id).join(',')} className={botaoHoras + AZUL + ' mt-2'}>{prontos.length === 1 ? 'Imprimir o recibo' : `Imprimir ${prontos.length} recibos`}</Link>}</div>}
    {d && podem.length > 0 && <div className="space-y-2 rounded-xl border bg-white p-3"><label className="flex min-h-11 items-center gap-3 text-sm font-bold"><input type="checkbox" className="h-5 w-5" checked={todos} onChange={() => setMarcados(todos ? [] : podem.map(p => p.rh_pessoa_id))} />Selecionar todos</label>
      {escolhidas.length > 0 && <div className="flex flex-wrap gap-2">{([['pagar', 'Pagar horas'], ['para_banco', 'Passar para o banco'], ['para_extra', 'Passar para hora extra']] as [Acao, string][]).map(([a, t]) => { const n = escolhidas.filter(p => lado(a, p.saldo) > 0).length; return <button key={a} disabled={!n} onClick={() => abrirForm(a, escolhidas)} className={botaoHoras + ' flex-1' + (a === 'pagar' ? AZUL : '')}>{t} ({n})</button> })}</div>}</div>}
    {d?.equipe.map(p => <article key={p.rh_pessoa_id} className="rounded-xl border bg-white p-3 text-sm"><div className="flex items-start gap-3">{livre(p) && <input type="checkbox" aria-label={`Selecionar ${p.nome}`} className="mt-1 h-5 w-5 shrink-0" checked={marcados.includes(p.rh_pessoa_id)} onChange={() => setMarcados(m => m.includes(p.rh_pessoa_id) ? m.filter(x => x !== p.rh_pessoa_id) : [...m, p.rh_pessoa_id])} />}
      <div className="min-w-0 flex-1"><h3 className="break-words font-bold text-slate-900">{p.nome}{p.ativo ? '' : ' (saiu)'}</h3><p className="text-slate-700">Hora extra <strong className="tabular-nums">{saldoTexto(p.saldo.extra)}</strong> · banco <strong className="tabular-nums">{saldoTexto(p.saldo.banco)}</strong></p>{p.saldo.dias_a_validar > 0 && <p className="text-xs text-amber-900">{saldoTexto(p.saldo.a_validar)} a validar em {p.saldo.dias_a_validar === 1 ? '1 dia' : `${p.saldo.dias_a_validar} dias`}</p>}{!livre(p) && <p className="text-xs text-slate-600">São as suas horas. Outra pessoa precisa lançar.</p>}</div>
      <button onClick={() => abrir(p.rh_pessoa_id)} aria-expanded={aberta === p.rh_pessoa_id} className={botaoHoras}>{aberta === p.rh_pessoa_id ? 'Fechar' : 'Extrato'}</button></div>
      {aberta === p.rh_pessoa_id && <div className="mt-3 border-t pt-3">{extrato ? <><ExtratoHoras dados={extrato} trava={!livre(p)} aoMudar={async () => { await Promise.all([lerExtrato(p.rh_pessoa_id), carregar()]) }} />{livre(p) && lado('folga', p.saldo) > 0 && <button onClick={() => abrirForm('folga', [p])} className={botaoHoras + ' mt-2 w-full'}>Lançar folga usando o banco</button>}</> : <p className="text-slate-600">Carregando...</p>}</div>}
    </article>)}
    {d && !d.equipe.length && <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Ninguém está no ponto ainda.</p>}
    {acao && d && <div role="dialog" aria-modal="true" aria-label={TITULO[acao]} className="fixed inset-0 !m-0 z-[94] overflow-y-auto bg-slate-950/60 p-4"><form onSubmit={e => { e.preventDefault(); void gravar() }} className="mx-auto mt-4 max-w-md space-y-3 rounded-2xl bg-white p-4">
      <h2 className="text-lg font-bold text-slate-900">{TITULO[acao]}</h2>
      <p className="text-sm text-slate-700">{acao === 'pagar' ? 'As horas saem do saldo e ficam no extrato como pagas. O valor em dinheiro é o do holerite.' : acao === 'folga' ? 'O dia precisa estar lançado como folga no RH. Aqui sai a hora do banco.' : acao === 'para_banco' ? 'Deixa de ser hora extra a pagar e fica guardada para folga.' : 'Sai do banco e volta a ser hora extra, para pagar no holerite.'}</p>
      {acao === 'pagar' && <label className="block text-xs font-semibold">Holerite do mês<input required type="month" max={d.hoje.slice(0, 7)} value={competencia} onChange={e => setCompetencia(e.target.value)} className={campo} /></label>}
      {acao === 'folga' && <label className="block text-xs font-semibold">Dia da folga<input required type="date" value={dia} onChange={e => setDia(e.target.value)} className={campo} /></label>}
      <ul className="divide-y">{noForm.map(p => { const id = p.rh_pessoa_id, muda = (k: 'h' | 'm', v: string) => setHoras(x => ({ ...x, [id]: { ...x[id], [k]: v.replace(/\D/g, '').slice(0, 3) } })); return <li key={id} className="space-y-1 py-2"><p className="break-words text-sm font-bold">{p.nome}</p><p className="text-xs text-slate-600">Tem {formatarMinutos(lado(acao, p.saldo))}</p><div className="flex items-center gap-2"><input inputMode="numeric" aria-label={`Horas de ${p.nome}`} value={horas[id].h} onChange={e => muda('h', e.target.value)} className="w-16 rounded-lg border border-slate-300 px-2 py-2.5 text-center text-base" /><span className="text-sm">h</span><input inputMode="numeric" aria-label={`Minutos de ${p.nome}`} value={horas[id].m} onChange={e => muda('m', e.target.value)} className="w-16 rounded-lg border border-slate-300 px-2 py-2.5 text-center text-base" /><span className="text-sm">min</span>{noForm.length > 1 && <button type="button" onClick={() => setHoras(x => { const n = { ...x }; delete n[id]; return n })} className="ml-auto min-h-11 px-2 text-xs font-bold underline">Tirar</button>}</div></li> })}</ul>
      <label className="block text-xs font-semibold">Observação<input maxLength={300} value={obs} onChange={e => setObs(e.target.value)} className={campo} /></label>
      {acao === 'pagar' && <label className="flex items-start gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><input required type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={holerite} onChange={e => setHolerite(e.target.checked)} />Confirmo que {noForm.length === 1 ? 'o holerite foi assinado e pago' : 'os holerites foram assinados e pagos'}.</label>}
      {erroForm && <p role="alert" className="text-sm text-red-800">{erroForm}</p>}
      <div className="flex gap-2"><button type="button" disabled={gravando} onClick={() => setAcao('')} className={botaoHoras + ' min-h-12 flex-1'}>Voltar</button><button disabled={gravando || !noForm.length} className={botaoHoras + ' min-h-12 flex-1' + AZUL}>{gravando ? 'Gravando...' : `Gravar ${formatarMinutos(total)}`}</button></div>
    </form></div>}
  </section>
}
