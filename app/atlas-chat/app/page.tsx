'use client'
import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { LayoutGrid, MessageCircle, Users } from 'lucide-react'
import { loginDeTeste, usuarioAtual } from '@/lib/auth'
import EntradaCentralLayout from '@/app/whatsapp/layout'
import WhatsAppAtendimentoPage from '@/app/whatsapp/page'
import ChatInternoPage from '@/app/chat/page'

// Atlas Chat: aplicativo próprio (ícone e tela só dele), com o mesmo login e o mesmo banco do Atlas.
// Duas abas bem separadas para não misturar: Clientes (WhatsApp) e Equipe (conversa interna).
// Cada aba usa a tela e as permissões que já existem; nada de regra ou nome fixo aqui.
type Aba = 'clientes' | 'equipe'

export default function AtlasChatApp() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Abrindo o Atlas Chat...</p>}><Conteudo /></Suspense>
}

function Conteudo() {
  const busca = useSearchParams()
  const router = useRouter()
  // Login de teste só conversa com a equipe; o atendimento dos clientes não abre.
  const [teste, setTeste] = useState<boolean | null>(null)
  useEffect(() => { void loginDeTeste().then(setTeste) }, [])
  const aba: Aba = teste || busca.get('aba') === 'equipe' ? 'equipe' : 'clientes'
  const [nome, setNome] = useState('')
  useEffect(() => { void usuarioAtual().then(u => setNome(u?.nome || '')).catch(() => {}) }, [])
  // A tela do WhatsApp ocupa a altura da janela; medimos o topo do Atlas Chat para ela caber logo abaixo.
  const topoRef = useRef<HTMLDivElement>(null)
  const [topo, setTopo] = useState(96)
  useEffect(() => {
    const el = topoRef.current
    if (!el) return
    const medir = () => setTopo(Math.ceil(el.getBoundingClientRect().height))
    medir()
    const obs = new ResizeObserver(medir)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  const trocar = (a: Aba) => router.replace(a === 'equipe' ? '/atlas-chat/app?aba=equipe' : '/atlas-chat/app')

  const abaClasse = (ativa: boolean, cor: 'azul' | 'ambar') =>
    'inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition sm:flex-none ' +
    (ativa ? (cor === 'azul' ? 'bg-blue-600 text-white' : 'bg-amber-400 text-slate-900') : 'bg-white/10 text-white hover:bg-white/20')

  return (
    <div className="min-h-[100dvh] bg-slate-50" style={{ '--atlas-topo': `${topo}px`, '--atlas-vh': `calc(100dvh - ${topo}px)`, paddingTop: topo } as CSSProperties}>
      <div ref={topoRef} className="fixed inset-x-0 top-0 z-40">
      <header className="flex flex-wrap items-center justify-between gap-2 bg-[#182444] px-3 py-2 text-white sm:px-5">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15"><MessageCircle size={18} aria-hidden="true" /></span>
          <div className="leading-tight"><b className="text-sm">Atlas Chat</b>{nome && <div className="text-[11px] text-slate-300">{nome}</div>}</div>
        </div>
        <nav aria-label="Áreas do Atlas Chat" className="order-3 flex w-full gap-2 sm:order-none sm:w-auto">
          {!teste && <button type="button" onClick={() => trocar('clientes')} aria-pressed={aba === 'clientes'} className={abaClasse(aba === 'clientes', 'azul')}>
            <MessageCircle size={16} aria-hidden="true" />Clientes
          </button>}
          <button type="button" onClick={() => trocar('equipe')} aria-pressed={aba === 'equipe'} className={abaClasse(aba === 'equipe', 'ambar')}>
            <Users size={16} aria-hidden="true" />Equipe
          </button>
        </nav>
        <Link href={teste ? '/entrada' : '/'} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-xs font-semibold text-slate-200 hover:bg-white/10"><LayoutGrid size={15} aria-hidden="true" />{teste ? 'Início' : 'Atlas Sistema'}</Link>
      </header>
      {aba === 'equipe'
        ? <p className="border-b border-amber-300 bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-amber-900">Conversa interna da equipe · o cliente não vê nada daqui</p>
        : <p className="border-b border-blue-200 bg-blue-50 px-4 py-1.5 text-center text-xs font-bold text-blue-900">WhatsApp dos clientes · o que você escrever aqui vai para o cliente</p>}
      </div>
      {teste === null ? <p className="p-6 text-sm text-slate-500">Abrindo o Atlas Chat...</p> : aba === 'equipe' ? (
        <section>
          <div><Suspense fallback={<p className="p-6 text-sm text-slate-500">Carregando conversas da equipe...</p>}><ChatInternoPage /></Suspense></div>
        </section>
      ) : (
        <section>
          <div><EntradaCentralLayout><Suspense fallback={<p className="p-6 text-sm text-slate-500">Carregando atendimentos...</p>}><WhatsAppAtendimentoPage /></Suspense></EntradaCentralLayout></div>
        </section>
      )}
    </div>
  )
}
