'use client'
// Bloco do Master: tempo sem uso até o Atlas sair sozinho.
import { useEffect, useState } from 'react'
import { Clock, Save } from 'lucide-react'
import { fetchAutenticado } from '@/lib/fetchAutenticado'

async function chamar(corpo?: unknown) {
  const r = await fetchAutenticado('/api/configuracoes/sessao', corpo
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }
    : { cache: 'no-store' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error || 'Erro ao falar com o servidor.')
  return j as { minutos: number; incluirCelular: boolean }
}

export default function ConfigFechamentoAutomatico() {
  const [minutos, setMinutos] = useState('')
  const [incluirCelular, setIncluirCelular] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    chamar().then(c => { setMinutos(String(c.minutos)); setIncluirCelular(c.incluirCelular) }).catch(e => setMsg(e.message))
  }, [])

  async function salvar() {
    setSalvando(true); setMsg('')
    try {
      const c = await chamar({ minutos: Number(minutos), incluirCelular })
      setMinutos(String(c.minutos)); setIncluirCelular(c.incluirCelular)
      setMsg('Salvo. Vale nos aparelhos abertos em até 10 minutos.')
    } catch (e: any) { setMsg(e.message) }
    setSalvando(false)
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm md:p-6">
      <div className="mb-4 flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Clock size={19} /></span>
        <div><h2 className="font-semibold text-slate-900">Fechar sozinho sem uso</h2><p className="text-xs text-slate-500">Depois desse tempo sem ninguém mexer, o Atlas sai e já abre na versão mais nova. Coloque 0 para desligar.</p></div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label><span className="mb-1.5 block text-xs font-medium text-slate-600">Minutos sem uso</span>
          <input type="number" min={0} max={720} step={5} inputMode="numeric" value={minutos} onChange={e => setMinutos(e.target.value)} className="w-32 rounded-xl border border-slate-300 px-3 py-2.5 text-sm" /></label>
        <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={incluirCelular} onChange={e => setIncluirCelular(e.target.checked)} className="h-5 w-5" /> Também no celular e tablet</label>
        <button type="button" onClick={salvar} disabled={salvando || minutos === ''} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-navy px-4 text-sm font-semibold text-white disabled:opacity-50"><Save size={16} /> {salvando ? 'Salvando...' : 'Salvar'}</button>
      </div>
      {msg && <p className="mt-3 text-sm text-slate-600">{msg}</p>}
    </section>
  )
}
