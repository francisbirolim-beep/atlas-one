'use client'
import { useEffect, useState } from 'react'
import { apiPonto, mensagem } from './apiPonto'
import ExtratoHoras, { type DadosHoras } from './ExtratoHoras'

/** O que a pessoa tem de hora extra e de banco, somando todos os meses. `versao` muda quando a folha é recarregada. */
export default function MinhasHoras({ versao }: { versao: unknown }) {
  const [d, setD] = useState<DadosHoras | null>(null), [erro, setErro] = useState('')
  useEffect(() => { let vivo = true; apiPonto<DadosHoras>('/banco').then(x => { if (vivo) { setD(x); setErro('') } }, e => { if (vivo) setErro(mensagem(e)) }); return () => { vivo = false } }, [versao])
  if (d && !d.saldo) return null
  return <section className="space-y-2 rounded-xl border bg-white p-4"><h2 className="font-bold text-slate-900">Minhas horas</h2>{erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}{!d && !erro && <p className="text-sm text-slate-600">Somando...</p>}
    {d && <><ExtratoHoras dados={d} /><p className="text-xs text-slate-600">Só entra o que o RH já confirmou. O que passa do horário entra como hora extra; a empresa paga no holerite ou passa para o banco.</p></>}</section>
}
