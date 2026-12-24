'use client'
import { useCallback, useEffect, useState } from 'react'
import { apiPonto, mensagem } from './apiPonto'

type Item = { id: string; nome: string }
type Dados = { participantes: { id: string; rh_pessoa_id: string; usuario_id: string; desde: string }[]; pessoas: Item[]; usuarios: Item[] }
const campo = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'

export default function ParticipantesPonto({ aoMudar }: { aoMudar: () => Promise<void> }) {
  const [d, setD] = useState<Dados | null>(null), [pessoa, setPessoa] = useState(''), [usuario, setUsuario] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false), [tirar, setTirar] = useState('')
  const carregar = useCallback(async () => { try { setD(await apiPonto<Dados>('/participantes')); setErro('') } catch (e) { setErro(mensagem(e)) } }, [])
  useEffect(() => { void carregar() }, [carregar])
  async function fazer(f: () => Promise<unknown>) {
    setSalvando(true); setErro('')
    try { await f(); setPessoa(''); setUsuario(''); setTirar(''); await carregar(); await aoMudar() } catch (e) { setErro(mensagem(e)) } finally { setSalvando(false) }
  }
  const nome = (l: Item[] | undefined, id: string) => l?.find(x => x.id === id)?.nome || 'Cadastro inativo'
  const livres = (l: Item[] | undefined, k: 'rh_pessoa_id' | 'usuario_id') => (l || []).filter(x => !d?.participantes.some(p => p[k] === x.id))
  return <section className="space-y-3">
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <form onSubmit={e => { e.preventDefault(); void fazer(() => apiPonto('/participantes', 'POST', { rh_pessoa_id: pessoa, usuario_id: usuario })) }} className="space-y-3 rounded-xl border bg-white p-3">
      <h2 className="font-bold text-slate-900">Incluir no teste</h2>
      <label className="block text-xs font-semibold">Funcionário<select required value={pessoa} onChange={e => setPessoa(e.target.value)} className={campo}><option value="">Escolha</option>{livres(d?.pessoas, 'rh_pessoa_id').map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      <label className="block text-xs font-semibold">Login dessa pessoa no Atlas<select required value={usuario} onChange={e => setUsuario(e.target.value)} className={campo}><option value="">Escolha</option>{livres(d?.usuarios, 'usuario_id').map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      <button disabled={salvando} className="min-h-11 w-full rounded-lg bg-blue-900 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Gravando...' : 'Incluir'}</button>
      <p className="text-xs text-slate-600">Antes, cadastre no RH o horário da pessoa e onde ela bate o ponto. No celular, ela entra no Atlas e abre o endereço terminado em <strong>/ponto</strong>.</p>
    </form>
    {d?.participantes.map(p => <div key={p.id} className="flex items-center justify-between gap-2 rounded-xl border bg-white p-3"><div className="min-w-0"><p className="font-semibold">{nome(d.pessoas, p.rh_pessoa_id)}</p><p className="text-xs text-slate-600">Login: {nome(d.usuarios, p.usuario_id)}</p></div>{tirar === p.id ? <button disabled={salvando} onClick={() => void fazer(() => apiPonto('/participantes?id=' + p.id, 'DELETE'))} className="min-h-11 shrink-0 rounded-lg bg-red-700 px-3 text-xs font-bold text-white">Confirmar</button> : <button onClick={() => setTirar(p.id)} className="min-h-11 shrink-0 rounded-lg border px-3 text-xs font-bold">Tirar do teste</button>}</div>)}
    {d && !d.participantes.length && <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Ninguém participa do teste ainda.</p>}
  </section>
}
