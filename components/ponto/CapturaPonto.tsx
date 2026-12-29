'use client'
import { useEffect, useRef, useState } from 'react'
import { apiPonto } from './apiPonto'
import { Camera, Loader2, MapPin, X } from 'lucide-react'

type Posicao = { lat: number; lng: number; precisao: number }
export type Captura = { foto: Blob | null; posicao: Posicao | null }

// Câmera ao vivo: não existe campo de arquivo, então não dá para escolher foto da galeria.
// Câmera e GPS ligam quando esta janela abre e desligam quando ela fecha.
export default function CapturaPonto({ titulo, enviando, erro, confirmar, fechar }: { titulo: string; enviando: boolean; erro: string; confirmar: (c: Captura) => void; fechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null), posicao = useRef<Posicao | null>(null)
  const [camera, setCamera] = useState<'abrindo' | 'pronta' | 'falhou'>('abrindo'), [gps, setGps] = useState<'buscando' | 'pronto' | 'falhou'>('buscando'), [precisao, setPrecisao] = useState(0)
  useEffect(() => {
    let vivo = true, fluxo: MediaStream | null = null, vigia: number | undefined
    void (async () => {
      try {
        const f = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        if (!vivo) { f.getTracks().forEach(t => t.stop()); return }
        fluxo = f
        if (video.current) { video.current.srcObject = f; await video.current.play() }
        if (vivo) setCamera('pronta')
      } catch { if (vivo) setCamera('falhou') }
    })()
    if (navigator.geolocation) vigia = navigator.geolocation.watchPosition(p => {
      if (!vivo) return
      // Fica a leitura mais precisa desde que a janela abriu.
      if (!posicao.current || p.coords.accuracy <= posicao.current.precisao) posicao.current = { lat: p.coords.latitude, lng: p.coords.longitude, precisao: p.coords.accuracy }
      setPrecisao(Math.round(posicao.current.precisao)); setGps('pronto')
    }, () => { if (vivo && !posicao.current) setGps('falhou') }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 })
    else setGps('falhou')
    return () => { vivo = false; fluxo?.getTracks().forEach(t => t.stop()); if (vigia !== undefined) navigator.geolocation.clearWatch(vigia) }
  }, [])
  // A rua aparece assim que o GPS responde. Sem internet ou sem resposta, a batida segue igual.
  const [rua, setRua] = useState('')
  useEffect(() => {
    if (gps !== 'pronto' || !navigator.onLine) return
    let vivo = true
    const t = setTimeout(() => { const p = posicao.current; if (p) void apiPonto<{ endereco: string | null }>('/endereco', 'POST', { lat: p.lat, lng: p.lng }).then(r => { if (vivo && r.endereco) setRua(r.endereco) }, () => {}) }, 1200)
    return () => { vivo = false; clearTimeout(t) }
  }, [gps])
  async function capturar() {
    const v = video.current
    let foto: Blob | null = null
    if (camera === 'pronta' && v?.videoWidth) {
      const c = document.createElement('canvas'), escala = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight))
      c.width = Math.round(v.videoWidth * escala); c.height = Math.round(v.videoHeight * escala)
      c.getContext('2d')?.drawImage(v, 0, 0, c.width, c.height)
      foto = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.75))
    }
    confirmar({ foto, posicao: posicao.current })
  }
  const esperando = camera === 'abrindo' || gps === 'buscando', falta = [camera === 'falhou' && 'foto', gps === 'falhou' && 'localização'].filter(Boolean).join(' e sem ')
  return <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 !m-0 z-[95] overflow-y-auto bg-slate-950 p-4 text-white"><div className="mx-auto flex min-h-full max-w-md flex-col gap-3">
    <header className="flex items-center justify-between"><h2 className="text-lg font-bold">{titulo}</h2><button onClick={fechar} disabled={enviando} title="Fechar" className="grid h-11 w-11 place-items-center rounded-lg border border-white/40"><X size={20} /></button></header>
    <div className="relative grid min-h-64 flex-1 place-items-center overflow-hidden rounded-2xl bg-slate-800">{/* eslint-disable-next-line jsx-a11y/media-has-caption */}<video ref={video} playsInline muted className={`h-full max-h-[60vh] w-full -scale-x-100 object-cover ${camera === 'pronta' ? '' : 'hidden'}`} />{camera === 'abrindo' && <p className="flex items-center gap-2 text-sm"><Loader2 className="animate-spin" size={18} />Abrindo a câmera...</p>}{camera === 'falhou' && <p className="p-6 text-center text-sm">A câmera não abriu. Libere a câmera para o Atlas nas configurações do celular e tente de novo.</p>}</div>
    <p className="flex items-center gap-2 text-sm"><MapPin size={16} className="shrink-0" />{gps === 'buscando' ? 'Buscando sua localização...' : gps === 'pronto' ? rua ? `Você está perto de ${rua}` : `Localização pronta, precisão de ${precisao} m` : 'Localização não encontrada. Ligue o GPS e libere para o Atlas.'}</p>
    {falta && !esperando && <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-950">Você pode bater mesmo assim, sem {falta}. A batida fica guardada e pendente de aprovação.</p>}
    {erro && <p role="alert" className="rounded-xl bg-red-100 p-3 text-sm text-red-900">{erro}</p>}
    <button onClick={() => void capturar()} disabled={esperando || enviando} className="flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-blue-700 px-4 text-lg font-bold text-white disabled:opacity-60">{enviando || esperando ? <Loader2 className="animate-spin" size={22} /> : <Camera size={22} />}{enviando ? 'Gravando...' : esperando ? 'Preparando...' : falta ? `Bater sem ${falta}` : 'Tirar foto e bater'}</button>
  </div></div>
}
