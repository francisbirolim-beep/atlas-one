'use client'
import { useState } from 'react'
import Link from 'next/link'
import { abrirFolhaAssinada, apiPonto, mensagem } from './apiPonto'
import { nomeMes } from './FolhaPonto'

export type FolhaFechada = { id: string; rh_pessoa_id: string; mes: string; versao: number; codigo: string; fechada_em: string; fechada_por_nome: string; conferida_em: string | null; contestada_em: string | null; contestacao: string | null; assinada_em: string | null; assinada_por_nome: string | null; tem_arquivo: boolean }
export const situacaoFolha = (f: FolhaFechada) => f.assinada_em ? 'Assinada e guardada' : f.contestada_em ? 'Correção pedida' : f.conferida_em ? 'Conferida, falta assinar' : 'Aguardando conferência'
export default function MinhasFolhas({ folhas, aoMudar }: { folhas: FolhaFechada[]; aoMudar: () => Promise<void> }) {
  const [contestar, setContestar] = useState(''), [texto, setTexto] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  async function mandar(corpo: object) { setSalvando(true); setErro(''); try { await apiPonto('/fechamento', 'POST', corpo); setContestar(''); setTexto(''); await aoMudar() } catch (e) { setErro(mensagem(e)) } finally { setSalvando(false) } }
  const botao = 'inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border px-3 text-sm font-bold disabled:opacity-60'
  return <section className="space-y-2"><h2 className="font-bold text-slate-900">Folhas fechadas</h2>{erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}
    {folhas.map(f => <article key={f.id} className="rounded-xl border bg-white p-3 text-sm"><div className="flex items-start justify-between gap-2"><h3 className="font-bold capitalize text-slate-900">{nomeMes(f.mes)}</h3><span className={`rounded-full px-2 py-0.5 text-right text-xs font-bold ${f.assinada_em ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}>{situacaoFolha(f)}</span></div>
      {f.contestacao && <p className="mt-1 break-words text-xs text-slate-700">Você pediu: {f.contestacao}</p>}
      <div className="mt-2 flex flex-wrap gap-2"><Link href={'/ponto/espelho?folha=' + f.id} className={botao}>Ver folha</Link>{f.tem_arquivo && <button onClick={() => abrirFolhaAssinada(f.id).catch(e => setErro(mensagem(e)))} className={botao}>Ver assinada</button>}
        {!f.assinada_em && contestar !== f.id && <button onClick={() => { setContestar(f.id); setTexto(f.contestacao || '') }} className={botao}>Pedir correção</button>}{!f.assinada_em && !f.conferida_em && <button disabled={salvando} onClick={() => void mandar({ acao: 'conferir', id: f.id })} className={botao + ' border-blue-900 bg-blue-900 text-white'}>Conferi, está certa</button>}</div>
      {contestar === f.id && <form onSubmit={e => { e.preventDefault(); void mandar({ acao: 'contestar', id: f.id, texto }) }} className="mt-2 space-y-2"><label className="block text-xs font-semibold">O que precisa corrigir?<textarea required minLength={5} maxLength={500} rows={3} value={texto} onChange={e => setTexto(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" /></label><div className="flex gap-2"><button type="button" onClick={() => setContestar('')} className={botao}>Voltar</button><button disabled={salvando} className={botao + ' border-blue-900 bg-blue-900 text-white'}>Enviar ao RH</button></div></form>}
    </article>)}</section>
}
