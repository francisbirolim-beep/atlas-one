'use client'
import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { apiPonto } from './apiPonto'

/** Mostra a rua ao abrir o ponto, só para a pessoa conferir. Nada é gravado: a posição só entra na folha com a batida. */
export default function LocalAgora() {
  const [texto, setTexto] = useState(''), [pedir, setPedir] = useState(false)
  function buscar() {
    setPedir(false); setTexto('Buscando sua localização...')
    navigator.geolocation.getCurrentPosition(p => {
      apiPonto<{ endereco: string | null }>('/endereco', 'POST', { lat: p.coords.latitude, lng: p.coords.longitude }).then(r => setTexto(r.endereco || 'Localização encontrada, sem nome de rua no mapa.'), () => setTexto('Localização encontrada. O nome da rua aparece quando a internet voltar.'))
    }, () => setTexto('Localização desligada. Libere para o Atlas nas configurações do celular.'), { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 })
  }
  useEffect(() => {
    if (!navigator.geolocation) return
    // Sozinho, só quando a pessoa já liberou antes. Senão, espera ela tocar.
    if (!navigator.permissions?.query) { setPedir(true); return }
    navigator.permissions.query({ name: 'geolocation' }).then(s => s.state === 'granted' ? buscar() : setPedir(true), () => setPedir(true))
  }, [])
  if (!texto && !pedir) return null
  return <p className="mb-3 flex items-start justify-center gap-2 text-left text-sm text-slate-700"><MapPin size={17} className="mt-0.5 shrink-0" />{pedir ? <button onClick={buscar} className="font-bold underline">Mostrar onde estou</button> : <span className="min-w-0 break-words" aria-live="polite">{texto}</span>}</p>
}
