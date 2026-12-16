'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'

// Aviso do financeiro: cheques que já podem ser depositados e cheques/boletos
// para conferir no extrato. Some quando não há nada ou sem permissão.
export default function AvisoChequesBoletos() {
  const [r, setR] = useState<{ depositar: number; conferir: number } | null>(null)
  useEffect(() => {
    let ativo = true
    void (async () => {
      try {
        const token = await tokenAtual()
        if (!token) return
        const resp = await fetch('/api/financeiro/cheques?resumo=1', { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
        if (!resp.ok) return
        const j = await resp.json()
        if (ativo) setR({ depositar: Number(j.depositar || 0), conferir: Number(j.conferir || 0) })
      } catch { /* aviso é opcional */ }
    })()
    return () => { ativo = false }
  }, [])
  if (!r || (!r.depositar && !r.conferir)) return null
  const partes = [
    r.depositar ? `${r.depositar} cheque(s) já pode(m) ser depositado(s)` : '',
    r.conferir ? `${r.conferir} cheque(s)/boleto(s) para conferir no extrato se compensou` : '',
  ].filter(Boolean)
  return (
    <Link href="/financeiro/cheques" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">
      <AlertTriangle size={18} className="mt-0.5 shrink-0" />
      <span>{partes.join(' · ')}. <u>Abrir Cheques e boletos</u></span>
    </Link>
  )
}
