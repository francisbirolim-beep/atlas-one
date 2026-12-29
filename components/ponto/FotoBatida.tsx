'use client'
import { useEffect, useRef, useState } from 'react'
import { apiPonto } from './apiPonto'

/** Miniatura da selfie. O link vence em 60 segundos, então só é pedido quando a foto aparece na tela. */
export default function FotoBatida({ id, nome }: { id: string; nome: string }) {
  const [url, setUrl] = useState(''), [falhou, setFalhou] = useState(false), [grande, setGrande] = useState(false), caixa = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let vivo = true
    const pedir = () => apiPonto<{ url: string }>('/foto?marcacao=' + id).then(r => { if (vivo) setUrl(r.url) }, () => { if (vivo) setFalhou(true) })
    const o = new IntersectionObserver(v => { if (v.some(x => x.isIntersecting)) { o.disconnect(); void pedir() } })
    if (caixa.current) o.observe(caixa.current)
    return () => { vivo = false; o.disconnect() }
  }, [id])
  return <><button ref={caixa} type="button" disabled={!url} onClick={() => setGrande(true)} aria-label={`Ampliar foto: ${nome}`} className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-slate-100 text-center text-[11px] text-slate-600">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {url ? <img src={url} alt="" onError={() => { setUrl(''); setFalhou(true) }} className="h-full w-full object-cover" /> : falhou ? 'Foto não abriu' : 'Foto...'}</button>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {grande && url && <button type="button" onClick={() => setGrande(false)} aria-label="Fechar foto" className="fixed inset-0 z-[96] !m-0 grid place-items-center bg-slate-950/80 p-4"><img src={url} alt={nome} className="max-h-full max-w-full rounded-xl" /></button>}</>
}
