'use client'
// Bloco do Master para ver e mudar o limite mensal de perguntas livres com IA (Cliente 360).
import { useEffect, useState } from 'react'
import { Gauge, Save } from 'lucide-react'
import { supabase } from '@/lib/supabase'

async function chamar(metodo: 'GET' | 'POST', corpo?: unknown) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token || ''
  const r = await fetch('/api/configuracoes/assistente-ia', {
    method: metodo,
    headers: { Authorization: `Bearer ${token}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error || 'Erro ao falar com o servidor.')
  return j as { limite: number; usados: number }
}

export default function LimiteIAMensal() {
  const [limite, setLimite] = useState('')
  const [usados, setUsados] = useState<number | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    chamar('GET').then(j => { setLimite(String(j.limite)); setUsados(j.usados) }).catch(e => setMsg(e.message))
  }, [])

  async function salvar() {
    setSalvando(true); setMsg(null)
    try {
      const j = await chamar('POST', { limite: Number(limite) })
      setLimite(String(j.limite)); setUsados(j.usados); setMsg('Limite salvo.')
    } catch (e: any) { setMsg(e.message) }
    setSalvando(false)
  }

  const n = Number(limite)
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Gauge size={18} className="text-brand-navy" />
        <span className="font-medium text-slate-800">Limite de perguntas livres com IA por mês</span>
      </div>
      <p className="text-sm text-slate-500">
        Vale para a pergunta livre do assistente (só o Master usa). As perguntas prontas não contam e continuam de graça. Coloque 0 para desligar.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input type="number" min={0} max={10000} step={1} inputMode="numeric" value={limite}
          onChange={e => setLimite(e.target.value)}
          className="w-32 border border-slate-300 rounded-lg px-3 py-2 text-sm" aria-label="Limite mensal" />
        <button onClick={salvar} disabled={salvando || limite === ''}
          className="flex items-center gap-1 text-sm px-3 py-2 rounded-lg bg-brand-navy text-white disabled:opacity-50">
          <Save size={14} /> {salvando ? 'Salvando...' : 'Salvar'}
        </button>
        {usados !== null && (
          <span className="text-sm text-slate-600">
            Usadas neste mês: <b>{usados}</b>{Number.isFinite(n) && n > 0 ? ` de ${n}` : ''}
          </span>
        )}
      </div>
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
    </div>
  )
}
