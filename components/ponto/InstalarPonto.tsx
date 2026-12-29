'use client'
import { useEffect, useState } from 'react'
import { Smartphone } from 'lucide-react'

type Pedido = Event & { prompt: () => Promise<void> }
/** Deixa o ponto na tela de início, como aplicativo. Some quando já está instalado. */
export default function InstalarPonto() {
  const [pedido, setPedido] = useState<Pedido | null>(null), [modo, setModo] = useState<'' | 'ios' | 'outro'>('')
  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone) return
    const ua = navigator.userAgent, celular = /android|iphone|ipad|ipod/i.test(ua) || navigator.maxTouchPoints > 1
    if (celular) setModo(/iphone|ipad|ipod|macintosh/i.test(ua) ? 'ios' : 'outro')
    const guardar = (e: Event) => { e.preventDefault(); setPedido(e as Pedido); setModo('outro') }, pronto = () => { setModo(''); setPedido(null) }
    window.addEventListener('beforeinstallprompt', guardar); window.addEventListener('appinstalled', pronto)
    return () => { window.removeEventListener('beforeinstallprompt', guardar); window.removeEventListener('appinstalled', pronto) }
  }, [])
  if (!modo) return null
  return <section className="rounded-xl border bg-white p-4 text-sm text-slate-700"><h2 className="flex items-center gap-2 font-bold text-slate-900"><Smartphone size={17} />Deixe o ponto na tela de início</h2>
    {pedido ? <button onClick={() => void pedido.prompt()} className="mt-2 min-h-11 w-full rounded-lg bg-blue-900 font-bold text-white">Instalar o Ponto Atlas</button>
      : modo === 'ios' ? <p className="mt-1">No Safari, toque em <strong>Compartilhar</strong> e em <strong>Adicionar à Tela de Início</strong>. Depois abra pelo ícone e entre uma vez com o seu login.</p>
        : <p className="mt-1">No menu do navegador, toque em <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</p>}
  </section>
}
