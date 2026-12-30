'use client'
import MotivosProntos from './MotivosProntos'
import { useState } from 'react'
import { apiPonto, mensagem } from './apiPonto'
import { diaBR } from './FolhaPonto'

export type Ajuste = { id: string; rh_pessoa_id: string; nome?: string; proprio?: boolean; data: string; hora: string; motivo: string; situacao: 'pendente' | 'aceita' | 'recusada' | 'cancelada'; pedido_por_nome: string; resposta: string | null; decidido_por_nome: string | null }
const TEXTO = { pendente: 'A validar', aceita: 'Aceito', recusada: 'Não aceito', cancelada: 'Cancelado' }, COR = { pendente: 'bg-amber-100 text-amber-900', aceita: 'bg-emerald-50 text-emerald-800', recusada: 'bg-red-50 text-red-800', cancelada: 'bg-slate-100' }
export default function CartaoAjuste({ a, validar = false, trava = false, aoMudar }: { a: Ajuste; validar?: boolean; trava?: boolean; aoMudar: () => Promise<void> }) {
  const [salvando, setSalvando] = useState(false), [erro, setErro] = useState(''), [recusar, setRecusar] = useState(false), [resposta, setResposta] = useState('')
  async function mandar(metodo: string, corpo: object) { setSalvando(true); setErro(''); try { await apiPonto('/ajustes', metodo, { id: a.id, ...corpo }); await aoMudar() } catch (e) { setErro(mensagem(e)) } finally { setSalvando(false) } }
  const botao = 'min-h-11 flex-1 rounded-lg border px-3 text-sm font-bold disabled:opacity-60'
  return <article className="rounded-xl border bg-white p-3 text-sm">
    <div className="flex items-start justify-between gap-2"><div className="min-w-0">{validar && <h3 className="break-words font-bold text-slate-900">{a.nome}</h3>}<p className="text-slate-800">Incluir batida de <strong className="tabular-nums">{a.hora.slice(0, 5)}</strong> em {diaBR(a.data)}</p></div><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${COR[a.situacao]}`}>{TEXTO[a.situacao]}</span></div>
    <p className="mt-1 break-words text-xs text-slate-700">Motivo: {a.motivo}</p>
    {a.decidido_por_nome && <p className="break-words text-xs text-slate-600">{a.resposta ? `Resposta: ${a.resposta}. ` : ''}Por {a.decidido_por_nome}.</p>}
    {erro && <p role="alert" className="mt-1 text-sm text-red-800">{erro}</p>}
    {!validar && a.situacao === 'pendente' && <button disabled={salvando} onClick={() => void mandar('POST', { acao: 'cancelar' })} className="min-h-9 text-xs font-bold underline">Cancelar pedido</button>}
    {validar && (trava ? <p className="text-xs text-slate-600">Este pedido é seu. Outra pessoa precisa responder.</p> : recusar ? <form onSubmit={e => { e.preventDefault(); void mandar('PATCH', { decisao: 'recusada', resposta }) }} className="mt-2 space-y-2"><MotivosProntos tipo="ajuste" valor={resposta} aoEscolher={setResposta} /><label className="block text-xs font-semibold">Motivo da recusa<textarea required minLength={5} maxLength={300} rows={2} value={resposta} onChange={e => setResposta(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" /></label><div className="flex gap-2"><button type="button" onClick={() => setRecusar(false)} className={botao}>Voltar</button><button disabled={salvando} className={botao + ' border-red-700 bg-red-700 text-white'}>Recusar</button></div></form>
      : <div className="mt-2 flex gap-2"><button disabled={salvando} onClick={() => setRecusar(true)} className={botao}>Recusar</button><button disabled={salvando} onClick={() => void mandar('PATCH', { decisao: 'aceita' })} className={botao + ' border-blue-900 bg-blue-900 text-white'}>{salvando ? 'Gravando...' : 'Aceitar'}</button></div>)}
  </article>
}
