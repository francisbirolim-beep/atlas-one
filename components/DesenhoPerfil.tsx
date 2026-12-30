'use client'
// Todo lugar que mostra código de perfil mostra o desenho junto. Tocar amplia.
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const guardados = new Map<string, string>()
/** Desenho de cada produto do cadastro, buscado uma vez só. */
export function useDesenhosPerfis(ids: (string | null | undefined)[]) {
  const chave = [...new Set(ids.filter(Boolean) as string[])].sort().join(','), [, avisar] = useState(0)
  useEffect(() => {
    const faltam = chave.split(',').filter(i => i && !guardados.has(i)); if (!faltam.length) return
    let vivo = true
    void (async () => {
      for (let i = 0; i < faltam.length; i += 100) {
        const { data, error } = await supabase.from('produtos').select('id,foto_url').in('id', faltam.slice(i, i + 100)); if (error) return
        for (const id of faltam.slice(i, i + 100)) guardados.set(id, String((data || []).find(p => p.id === id)?.foto_url || ''))
      }
      if (vivo) avisar(n => n + 1)
    })().catch(() => {})
    return () => { vivo = false }
  }, [chave])
  return (id?: string | null) => (id && guardados.get(id)) || ''
}

export default function DesenhoPerfil({ url, nome, tamanho = 'h-14 w-14' }: { url?: string | null; nome: string; tamanho?: string }) {
  const [aberto, setAberto] = useState(false), [quebrou, setQuebrou] = useState(false)
  useEffect(() => { setQuebrou(false) }, [url])
  useEffect(() => { if (!aberto) return; const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [aberto])
  if (!url || quebrou) return <span className={`${tamanho} grid shrink-0 place-items-center rounded-lg border border-dashed border-slate-300 p-1 text-center text-[10px] leading-tight text-slate-500`}>Sem desenho</span>
  /* eslint-disable @next/next/no-img-element */
  return <><button type="button" title="Ampliar o desenho" aria-label={`Ampliar o desenho de ${nome}`} onClick={() => setAberto(true)} className={`${tamanho} shrink-0 overflow-hidden rounded-lg border border-slate-300 !bg-white p-1`}><img src={url} alt="" loading="lazy" onError={() => setQuebrou(true)} className="h-full w-full object-contain" /></button>
    {aberto && <div role="dialog" aria-modal="true" aria-label={nome} onClick={() => setAberto(false)} className="nao-imprimir fixed inset-0 !m-0 z-[120] grid place-items-center bg-slate-950/70 p-4"><div onClick={e => e.stopPropagation()} className="w-full max-w-2xl rounded-2xl !bg-white p-4 text-slate-950"><div className="mb-3 flex items-center justify-between gap-3"><b>{nome}</b><button type="button" autoFocus onClick={() => setAberto(false)} className="min-h-11 rounded-xl border px-4 font-semibold">Fechar</button></div><img src={url} alt={`Desenho de ${nome}`} className="max-h-[70vh] w-full object-contain" /></div></div>}</>
}
