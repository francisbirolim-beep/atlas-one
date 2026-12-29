'use client'
import { useRef, useState } from 'react'
import { apiPonto, mensagem } from './apiPonto'

const campo = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'
/** Batida esquecida: a pessoa pede (e o RH aceita) ou, com pessoa informada, o RH inclui direto. */
export default function FormAjuste({ hoje, pessoa, nome, fechar, aoEnviar }: { hoje: string; pessoa?: string; nome?: string; fechar: () => void; aoEnviar: () => Promise<void> }) {
  const [data, setData] = useState(hoje), [hora, setHora] = useState(''), [motivo, setMotivo] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false), id = useRef('')
  async function enviar() {
    setErro(''); setSalvando(true); id.current ||= crypto.randomUUID()
    try { await apiPonto('/ajustes', 'POST', { id: id.current, acao: pessoa ? 'incluir' : 'pedir', pessoa, data, hora, motivo }); await aoEnviar() } catch (e) { setErro(mensagem(e)) } finally { setSalvando(false) }
  }
  return <div role="dialog" aria-modal="true" aria-label="Incluir batida esquecida" className="fixed inset-0 !m-0 z-[94] overflow-y-auto bg-slate-950/60 p-4"><form onSubmit={e => { e.preventDefault(); void enviar() }} className="mx-auto mt-6 max-w-md space-y-3 rounded-2xl bg-white p-4">
    <h2 className="text-lg font-bold text-slate-900">{pessoa ? `Incluir batida de ${nome}` : 'Esqueci de bater'}</h2>
    <p className="text-sm text-slate-700">{pessoa ? 'Fica marcada na folha como incluída, com o seu nome e o motivo.' : 'O horário só entra na folha depois que o RH aceitar.'}</p>
    <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2"><label className="min-w-0 text-xs font-semibold">Dia<input required type="date" max={hoje} value={data} onChange={e => setData(e.target.value)} className={campo} /></label><label className="min-w-0 text-xs font-semibold">Hora<input required type="time" value={hora} onChange={e => setHora(e.target.value)} className={campo} /></label></div>
    <label className="block text-xs font-semibold">Motivo<textarea required minLength={3} maxLength={300} rows={2} value={motivo} onChange={e => setMotivo(e.target.value)} className={campo} /></label>
    {erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}
    <div className="flex gap-2"><button type="button" disabled={salvando} onClick={fechar} className="min-h-12 flex-1 rounded-lg border text-sm font-bold">Voltar</button><button disabled={salvando} className="min-h-12 flex-1 rounded-lg bg-blue-900 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Gravando...' : pessoa ? 'Incluir' : 'Pedir ao RH'}</button></div>
  </form></div>
}
