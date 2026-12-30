'use client'
import MotivosProntos from './MotivosProntos'
import { useState } from 'react'
import { textoPeriodo } from '@/lib/rhAfastamento'
import { MOTIVOS, TEXTO_JUSTIFICATIVA, type Justificativa } from '@/lib/rhJustificativa'
import { abrirArquivo, apiPonto, mensagem } from './apiPonto'

const COR = { pendente: 'bg-amber-100 text-amber-900', aceita: 'bg-emerald-50 text-emerald-800', recusada: 'bg-red-50 text-red-800', cancelada: 'bg-slate-100 text-slate-700' }
/** A mesma justificativa vista pela pessoa (validar = false) e por quem valida. */
export default function CartaoJustificativa({ j, validar = false, trava = false, aoMudar }: { j: Justificativa; validar?: boolean; trava?: boolean; aoMudar: () => Promise<void> }) {
  const [salvando, setSalvando] = useState(false), [erro, setErro] = useState(''), [passo, setPasso] = useState<'' | 'recusar' | 'cancelar'>(''), [resposta, setResposta] = useState('')
  async function mandar(metodo: string, corpo: object) {
    setSalvando(true); setErro('')
    try { await apiPonto('/justificativas', metodo, { id: j.id, ...corpo }); setPasso(''); setResposta(''); await aoMudar() } catch (e) { setErro(mensagem(e)) } finally { setSalvando(false) }
  }
  const botao = 'min-h-11 flex-1 rounded-lg border px-3 text-sm font-bold disabled:opacity-60'
  return <article className="rounded-xl border bg-white p-3 text-sm">
    <div className="flex items-start justify-between gap-2"><div className="min-w-0">{validar && <h3 className="break-words font-bold text-slate-900">{j.nome}</h3>}<p className={validar ? 'text-slate-700' : 'font-bold text-slate-900'}>{MOTIVOS[j.motivo]}</p><p className="text-xs text-slate-600">{textoPeriodo(j)}{j.hora_de && j.hora_ate ? `, das ${j.hora_de.slice(0, 5)} às ${j.hora_ate.slice(0, 5)}` : ''}</p></div><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${COR[j.situacao]}`}>{TEXTO_JUSTIFICATIVA[j.situacao]}</span></div>
    {j.detalhe && <p className="mt-1 break-words text-slate-700">{j.detalhe}</p>}
    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-600">{j.tem_arquivo ? <button type="button" onClick={() => { setErro(''); abrirArquivo(j.id).catch(e => setErro(mensagem(e))) }} className="min-h-9 font-bold underline">Abrir documento</button> : <span>Sem documento anexado</span>}{j.original_em && <span>Papel entregue ao RH</span>}</p>
    {j.situacao === 'pendente' && !validar && <p className="text-xs text-slate-600">Esperando o RH validar. Leve o papel original ao escritório.</p>}
    {j.decidido_por_nome && j.situacao !== 'pendente' && <p className="break-words text-xs text-slate-600">{j.resposta ? `Resposta: ${j.resposta}. ` : ''}Por {j.decidido_por_nome}.</p>}
    {erro && <p role="alert" className="mt-1 text-sm text-red-800">{erro}</p>}
    {!validar && j.situacao === 'pendente' && (passo === 'cancelar' ? <div className="mt-2 flex gap-2"><button onClick={() => setPasso('')} className={botao}>Voltar</button><button disabled={salvando} onClick={() => void mandar('POST', { acao: 'cancelar' })} className={botao + ' border-red-700 bg-red-700 text-white'}>Cancelar envio</button></div> : <button onClick={() => setPasso('cancelar')} className="min-h-9 text-xs font-bold underline">Enviei errado</button>)}
    {validar && (trava ? <p className="text-xs text-slate-600">Esta justificativa é sua. Outra pessoa precisa validar.</p> : <div className="mt-2 space-y-2">
      {j.situacao !== 'recusada' && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" disabled={salvando} checked={!!j.original_em} onChange={e => void mandar('PATCH', { acao: 'original', recebido: e.target.checked })} />Recebi o papel original</label>}
      {passo === 'recusar' ? <form onSubmit={e => { e.preventDefault(); void mandar('PATCH', { decisao: 'recusada', resposta }) }} className="space-y-2"><MotivosProntos tipo="justificativa" valor={resposta} aoEscolher={setResposta} /><label className="block text-xs font-semibold">Motivo da recusa<textarea required minLength={5} maxLength={300} rows={2} value={resposta} onChange={e => setResposta(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" /></label><div className="flex gap-2"><button type="button" onClick={() => setPasso('')} className={botao}>Voltar</button><button disabled={salvando} className={botao + ' border-red-700 bg-red-700 text-white'}>Recusar</button></div></form>
        : <div className="flex gap-2">{j.situacao !== 'recusada' && <button disabled={salvando} onClick={() => setPasso('recusar')} className={botao}>{j.situacao === 'aceita' ? 'Mudar para recusada' : 'Recusar'}</button>}{j.situacao !== 'aceita' && <button disabled={salvando} onClick={() => void mandar('PATCH', { decisao: 'aceita' })} className={botao + ' border-blue-900 bg-blue-900 text-white'}>{salvando ? 'Gravando...' : 'Aceitar'}</button>}</div>}
    </div>)}
  </article>
}
