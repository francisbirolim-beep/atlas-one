'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import { textoAviso } from '@/lib/wvetroFila'

const CHAVE = 'wvetro_fila_lembrar_em'
/** Lembra só os responsáveis escolhidos pelo Master, de tempo em tempo, enquanto houver orçamento esperando. */
export default function AvisoFilaWVetro() {
  const [n, setN] = useState(0), [min, setMin] = useState(30), pathname = usePathname()
  useEffect(() => {
    let vivo = true, t: ReturnType<typeof setInterval> | undefined
    const ver = async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      let adiado = 0; try { adiado = Number(localStorage.getItem(CHAVE)) || 0 } catch {}
      if (Date.now() < adiado) return
      const token = await tokenAtual(); if (!token || !vivo) return
      try {
        const r = await fetch('/api/integracoes/wvetro/fila?resumo=1', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }), j = await r.json()
        if (!vivo || !r.ok) return
        // Quem não é responsável não fica consultando.
        if (!j.avisar) { clearInterval(t); setN(0); return }
        setMin(j.aviso_min || 30); setN(j.abertos || 0)
      } catch {}
    }
    const inicio = setTimeout(ver, 4000); t = setInterval(ver, 5 * 60_000)
    return () => { vivo = false; clearTimeout(inicio); clearInterval(t) }
  }, [])
  const depois = () => { try { localStorage.setItem(CHAVE, String(Date.now() + min * 60_000)) } catch {} setN(0) }
  if (!n || pathname === '/kanban/comercial/wvetro') return null
  return <div role="status" className="fixed inset-x-3 bottom-44 z-[80] rounded-2xl border border-amber-300 bg-white p-4 shadow-xl md:inset-x-auto md:bottom-28 md:right-6 md:w-96"><div className="flex items-start justify-between gap-2"><p className="font-bold text-slate-900">{textoAviso(n)}</p><button onClick={depois} aria-label="Fechar aviso" className="-m-2 grid h-11 w-11 shrink-0 place-items-center"><X size={18} /></button></div><p className="mt-1 text-sm text-slate-600">Vincule ao card certo, crie o card ou dispense.</p><div className="mt-3 flex gap-2"><button onClick={depois} className="min-h-11 flex-1 rounded-lg border text-sm font-bold">Daqui a {min} min</button><Link href="/kanban/comercial/wvetro" onClick={depois} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-blue-900 text-sm font-bold text-white">Abrir a lista</Link></div></div>
}
