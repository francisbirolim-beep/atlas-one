'use client'
import { useEffect, useState } from 'react'
import type { ConfigLembretes as Config } from '@/lib/pontoLembretes'
import { apiPonto, mensagem } from './apiPonto'

const campo = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base'
/** Só o Master: vale para a empresa toda. */
export default function ConfigLembretes() {
  const [c, setC] = useState<Config | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [salvando, setSalvando] = useState(false)
  useEffect(() => { apiPonto<{ config: Config }>('/avisos').then(r => setC(r.config)).catch(e => setErro(mensagem(e))) }, [])
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro(''); setAviso(''); setSalvando(true)
    try { await apiPonto('/avisos', 'POST', { acao: 'config', config: c }); setAviso('Lembretes salvos.') } catch (x) { setErro(mensagem(x)) } finally { setSalvando(false) }
  }
  return <form onSubmit={salvar} className="space-y-3 rounded-xl border bg-white p-3"><h2 className="font-bold text-slate-900">Lembrete no celular</h2>
    {c && <><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={c.ativo} onChange={e => setC({ ...c, ativo: e.target.checked })} />Lembrar a equipe de bater o ponto</label>
      <div className="grid gap-3 min-[400px]:grid-cols-2"><label className="text-xs font-semibold">Minutos antes<input type="number" inputMode="numeric" required min={0} max={30} value={c.antes} onChange={e => setC({ ...c, antes: Number(e.target.value) })} className={campo} /></label><label className="text-xs font-semibold">Avisar de novo depois de (0 desliga)<input type="number" inputMode="numeric" required min={0} max={60} value={c.depois} onChange={e => setC({ ...c, depois: Number(e.target.value) })} className={campo} /></label></div>
      <button disabled={salvando} className="min-h-11 w-full rounded-lg border text-sm font-bold disabled:opacity-60">{salvando ? 'Salvando...' : 'Salvar lembrete'}</button></>}
    <p className="text-xs text-slate-600">Cada pessoa liga o lembrete no próprio celular, na tela Meu ponto.</p>
    {aviso && <p role="status" className="text-sm text-emerald-800">{aviso}</p>}{erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}
  </form>
}
