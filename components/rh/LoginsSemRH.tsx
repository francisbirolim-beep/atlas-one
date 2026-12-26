'use client'
import { useState } from 'react'
import { apiRH, mensagemErro } from './apiRH'

export type LoginSemRH = { id: string; nome: string; cargo: string | null; email: string | null }
const palavras = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/\s+/).filter(Boolean)
/** Só sugere quando todas as palavras do login estão no nome de uma única pessoa. */
export function sugestao<T extends { nome: string }>(login: string, pessoas: T[]): T | null {
  const l = palavras(login), r = pessoas.filter(p => { const n = palavras(p.nome); return l.length > 0 && l.every(x => n.includes(x)) })
  return r.length === 1 ? r[0] : null
}

/** Quem tem login no Atlas e ainda não está ligado a um cadastro do RH. */
export default function LoginsSemRH({ logins, pessoas, cadastrar, aoMudar }: { logins: LoginSemRH[]; pessoas: { id: string; nome: string }[]; cadastrar: (l: LoginSemRH) => void; aoMudar: () => Promise<void> }) {
  const [escolha, setEscolha] = useState<Record<string, string>>({}), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  async function enviar(corpo: Record<string, unknown>) {
    setErro(''); setOcupado(true)
    try { await apiRH('logins', 'POST', corpo); await aoMudar() } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false) }
  }
  const b = 'min-h-10 rounded-lg border bg-white px-3 py-2 text-xs font-bold disabled:opacity-60'
  return <details className="rounded-xl border border-blue-300 bg-blue-50 p-4"><summary className="cursor-pointer font-bold text-blue-950">{logins.length === 1 ? '1 pessoa tem' : `${logins.length} pessoas têm`} login no Atlas e não {logins.length === 1 ? 'está ligada' : 'estão ligadas'} ao RH</summary>
    {erro && <p role="alert" className="mt-2 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <ul className="mt-2 divide-y divide-blue-200">{logins.map(l => { const s = sugestao(l.nome, pessoas), alvo = escolha[l.id] ?? s?.id ?? ''; return <li key={l.id} className="space-y-2 py-3"><p className="break-words text-sm font-semibold">{l.nome}{l.cargo ? <span className="font-normal text-slate-600"> · {l.cargo}</span> : null}</p>
      <div className="flex flex-wrap items-center gap-2"><button disabled={ocupado} onClick={() => cadastrar(l)} className="min-h-10 rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-60">Cadastrar no RH</button>
        {pessoas.length > 0 && <span className="flex min-w-0 flex-wrap items-center gap-2"><select aria-label={'Já está no RH como, ' + l.nome} value={alvo} onChange={e => setEscolha({ ...escolha, [l.id]: e.target.value })} className="min-h-10 min-w-0 max-w-full rounded-lg border bg-white px-2 text-xs sm:max-w-72"><option value="">Já está no RH como...</option>{pessoas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>{alvo && <button disabled={ocupado} onClick={() => void enviar({ usuario_id: l.id, rh_pessoa_id: alvo })} className={b}>Ligar</button>}</span>}
        <button disabled={ocupado} onClick={() => void enviar({ usuario_id: l.id, ignorar: true })} className={b}>Não é funcionário</button></div></li> })}</ul>
  </details>
}
