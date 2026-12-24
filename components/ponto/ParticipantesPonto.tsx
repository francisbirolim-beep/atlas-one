'use client'
import { useCallback, useEffect, useState } from 'react'
import { apiPonto, mensagem } from './apiPonto'

type Item = { id: string; nome: string }
type Dados = { participantes: { id: string; rh_pessoa_id: string; usuario_id: string; desde: string }[]; pessoas: Item[]; usuarios: Item[]; logins: { usuario_id: string; login: string }[] }
const campo = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'

export default function ParticipantesPonto({ aoMudar }: { aoMudar: () => Promise<void> }) {
  const [d, setD] = useState<Dados | null>(null), [pessoa, setPessoa] = useState(''), [usuario, setUsuario] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false), [tirar, setTirar] = useState(''), [tipo, setTipo] = useState<'so' | 'atlas'>('so'), [login, setLogin] = useState(''), [senha, setSenha] = useState(''), [trocar, setTrocar] = useState('')
  const carregar = useCallback(async () => { try { setD(await apiPonto<Dados>('/participantes')); setErro('') } catch (e) { setErro(mensagem(e)) } }, [])
  useEffect(() => { void carregar() }, [carregar])
  async function fazer(f: () => Promise<unknown>) {
    setSalvando(true); setErro('')
    try { await f(); setPessoa(''); setUsuario(''); setLogin(''); setSenha(''); setTrocar(''); setTirar(''); await carregar(); await aoMudar() } catch (e) { setErro(mensagem(e)) } finally { setSalvando(false) }
  }
  const nome = (l: Item[] | undefined, id: string) => l?.find(x => x.id === id)?.nome || 'Cadastro inativo'
  const livres = (l: Item[] | undefined, k: 'rh_pessoa_id' | 'usuario_id') => (l || []).filter(x => !d?.participantes.some(p => p[k] === x.id))
  return <section className="space-y-3">
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <form onSubmit={e => { e.preventDefault(); void fazer(() => tipo === 'so' ? apiPonto('/logins', 'POST', { rh_pessoa_id: pessoa, login, senha }) : apiPonto('/participantes', 'POST', { rh_pessoa_id: pessoa, usuario_id: usuario })) }} className="space-y-3 rounded-xl border bg-white p-3">
      <h2 className="font-bold text-slate-900">Incluir no teste</h2>
      <label className="block text-xs font-semibold">Funcionário<select required value={pessoa} onChange={e => setPessoa(e.target.value)} className={campo}><option value="">Escolha</option>{livres(d?.pessoas, 'rh_pessoa_id').map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      <fieldset className="space-y-1"><legend className="text-xs font-semibold">O que essa pessoa acessa</legend><label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="tipo-login" checked={tipo === 'so'} onChange={() => setTipo('so')} />Só o Atlas Ponto</label><label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name="tipo-login" checked={tipo === 'atlas'} onChange={() => setTipo('atlas')} />Já usa o Atlas e também bate ponto</label></fieldset>
      {tipo === 'so' ? <><label className="block text-xs font-semibold">Login para entrar<input required minLength={3} maxLength={40} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{2,39}" title="Letras sem acento, números, ponto ou traço" autoCapitalize="none" autoComplete="off" data-preserve-case="true" value={login} onChange={e => setLogin(e.target.value.toLowerCase())} className={campo} /></label><label className="block text-xs font-semibold">Senha, com 8 caracteres ou mais<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={senha} onChange={e => setSenha(e.target.value)} className={campo} /></label></> : <label className="block text-xs font-semibold">Login dessa pessoa no Atlas<select required value={usuario} onChange={e => setUsuario(e.target.value)} className={campo}><option value="">Escolha</option>{livres(d?.usuarios, 'usuario_id').map(x => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
      <button disabled={salvando} className="min-h-11 w-full rounded-lg bg-blue-900 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Gravando...' : 'Incluir'}</button>
      <p className="text-xs text-slate-600">Antes, cadastre no RH o horário da pessoa e onde ela bate o ponto. No celular, ela entra no Atlas e abre o endereço terminado em <strong>/ponto</strong>.</p>
    </form>
    {d?.participantes.map(p => { const so = d.logins.find(l => l.usuario_id === p.usuario_id); return <article key={p.id} className="space-y-2 rounded-xl border bg-white p-3">
      <div className="min-w-0"><p className="break-words font-semibold">{nome(d.pessoas, p.rh_pessoa_id)}</p><p className="break-words text-xs text-slate-600">{so ? `Só o ponto · login ${so.login}` : `Usa o Atlas · ${nome(d.usuarios, p.usuario_id)}`}</p></div>
      {trocar === p.id ? <form onSubmit={e => { e.preventDefault(); void fazer(() => apiPonto('/logins', 'PATCH', { acao: 'senha', usuario_id: p.usuario_id, senha })) }} className="space-y-2"><label className="block text-xs font-semibold">Senha nova<input required type="password" minLength={8} maxLength={72} autoComplete="new-password" value={senha} onChange={e => setSenha(e.target.value)} className={campo} /></label><div className="flex gap-2"><button type="button" onClick={() => { setTrocar(''); setSenha('') }} className="min-h-11 flex-1 rounded-lg border text-xs font-bold">Voltar</button><button disabled={salvando} className="min-h-11 flex-1 rounded-lg bg-blue-900 text-xs font-bold text-white">Trocar senha</button></div></form>
        : <div className="flex flex-wrap gap-2">{so && <button onClick={() => { setSenha(''); setTrocar(p.id) }} className="min-h-11 flex-1 rounded-lg border px-3 text-xs font-bold">Trocar senha</button>}{tirar === p.id ? <button disabled={salvando} onClick={() => void fazer(() => so ? apiPonto('/logins', 'PATCH', { acao: 'desativar', usuario_id: p.usuario_id }) : apiPonto('/participantes?id=' + p.id, 'DELETE'))} className="min-h-11 flex-1 rounded-lg bg-red-700 px-3 text-xs font-bold text-white">{so ? 'Confirmar e desativar o login' : 'Confirmar'}</button> : <button onClick={() => setTirar(p.id)} className="min-h-11 flex-1 rounded-lg border px-3 text-xs font-bold">Tirar do teste</button>}</div>}
    </article> })}
    {d && !d.participantes.length && <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Ninguém participa do teste ainda.</p>}
  </section>
}
