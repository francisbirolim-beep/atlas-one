'use client'

import { parametrosAtlasChat } from '@/supabase/functions/_shared/atlasChatNotificacao'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { sessaoAtualValida, usuarioCacheLocal } from '@/lib/auth'
import { temPontoGuardado } from '@/lib/pontoFila'
import AppShell from '@/components/system/AppShell'
import BalcaoShell from '@/components/system/BalcaoShell'
import Cliente360RouteGuard from '@/components/system/Cliente360RouteGuard'
import Cadastro360RouteGuard from '@/components/system/Cadastro360RouteGuard'
import PermissoesContextuais from '@/components/system/PermissoesContextuais'
import ProducaoRouteGuard from '@/components/system/ProducaoRouteGuard'
import SetorRouteGuard from '@/components/system/SetorRouteGuard'
import { rotaReciboAutenticado } from '@/lib/reciboImpressaoRota'

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true)
  const [autenticado, setAutenticado] = useState(false)
  const [soPonto, setSoPonto] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const rotaPublica = pathname === '/login'
    || pathname === '/redefinir-senha'
    || pathname === '/ver-3d'
    || pathname.startsWith('/medicao-final/acesso/')
    || pathname.startsWith('/assistencia/acesso/')
  const appAtlasChat = pathname === '/atlas-chat/app' || pathname.startsWith('/atlas-chat/app/')
  const appPonto = pathname === '/ponto' || pathname.startsWith('/ponto/')
  const loginDestino = appPonto ? '/login?destino=ponto' : pathname === '/atlas-chat'
    ? '/login?destino=atlas-chat' + (typeof window !== 'undefined' ? '&'+parametrosAtlasChat(new URLSearchParams(window.location.search)) : '')
    : appAtlasChat ? '/login?destino=atlas-chat-app' : '/login'
  const rotaBalcao = pathname === '/balcao'
    || pathname.startsWith('/balcao/')
    || pathname.startsWith('/orcamento/balcao/')

  useEffect(() => {
    let ativo = true

    // No iPhone/PWA, getSession pode ficar pendente indefinidamente quando o app
    // nasce já sem rede. O estado offline precisa ser decidido imediatamente,
    // antes de qualquer chamada que possa depender de renovação da sessão.
    if (!navigator.onLine) {
      setAutenticado(true)
      setChecking(false)
      return () => { ativo = false }
    }

    // No ponto, quem já abriu a tela neste celular não perde a batida por falta de sinal ou sessão vencida: ela fica guardada até entrar de novo.
    const pontoNoCelular = appPonto && temPontoGuardado(), usuarioEmCache = usuarioCacheLocal() || pontoNoCelular
    const timeout = window.setTimeout(() => {
      if (!ativo) return
      // Se o Supabase estiver congestionado, mantém o shell aberto para quem já
      // tinha sessão local. O backend continua responsável por validar o JWT.
      setChecking(false)
      if (usuarioEmCache) {
        setAutenticado(true)
      } else {
        setAutenticado(false)
        if (!rotaPublica) window.location.assign(loginDestino + (loginDestino.includes('?') ? '&' : '?') + 'motivo=sessao')
      }
    }, 5000)

    sessaoAtualValida().then(session => {
      if (!ativo) return
      window.clearTimeout(timeout)
      setChecking(false)
      setSoPonto(session?.user?.role === 'atlas_ponto')
      if (session) {
        setAutenticado(true)
      } else if (pontoNoCelular) {
        setAutenticado(true)
      } else if (!usuarioEmCache) {
        setAutenticado(false)
        if (!rotaPublica && navigator.onLine) router.replace(loginDestino + (loginDestino.includes('?') ? '&' : '?') + 'motivo=sessao')
      }
    }).catch(() => {
      if (!ativo) return
      window.clearTimeout(timeout)
      setChecking(false)
      if (!navigator.onLine || usuarioEmCache) {
        setAutenticado(true)
      } else if (!rotaPublica) {
        setAutenticado(false)
        router.replace(loginDestino + (loginDestino.includes('?') ? '&' : '?') + 'motivo=sessao')
      }
    })

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!ativo) return
      if (session) {
        setSoPonto(session.user?.role === 'atlas_ponto')
        setAutenticado(true)
        return
      }
      // Só força saída quando o logout foi explícito. Falha transitória de
      // refresh não deve expulsar o usuário para a tela de login.
      if (event === 'SIGNED_OUT' && !rotaPublica && navigator.onLine) {
        setAutenticado(false)
        router.replace(loginDestino)
      }
    })

    return () => {
      ativo = false
      window.clearTimeout(timeout)
      listener.subscription.unsubscribe()
    }
  }, [rotaPublica, router, loginDestino, appPonto])

  // Login exclusivo do ponto só abre as telas do ponto. O bloqueio de verdade está no servidor e no banco; aqui é só a navegação.
  const foraDoPonto = soPonto && autenticado && !rotaPublica && pathname !== '/ponto' && pathname !== '/ponto/espelho'
  useEffect(() => { if (foraDoPonto) router.replace('/ponto') }, [foraDoPonto, router])

  if (rotaPublica) return <>{children}</>
  if (checking) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-200 border-t-brand-navy" />
        <p className="mt-4 text-sm font-semibold text-slate-600">Abrindo o Atlas...</p>
        <p className="mt-1 text-xs text-slate-400">Se a sessão demorar para responder, use o acesso abaixo.</p>
        <a
          href={loginDestino + (loginDestino.includes('?') ? '&' : '?') + 'motivo=carregamento'}
          className="mt-4 inline-flex rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-brand-navy shadow-sm"
        >
          Entrar novamente
        </a>
        <p className="mt-4"><a href="/deu-problema.html" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-navy underline">Deu problema?</a></p>
      </div>
    </div>
  )
  if (!autenticado || foraDoPonto) return null
  if (pathname === '/entrada') return <>{children}</>
  if (appPonto) return <SetorRouteGuard>{children}</SetorRouteGuard>
  if (pathname === '/atlas-chat') return <>{children}</>
  // Atlas Chat (aplicativo próprio): sem o menu do Atlas Sistema; cada aba confere a própria permissão.
  if (appAtlasChat) return <>{children}</>
  // Recibos são documentos independentes: não colocar dentro do AppShell,
  // pois o cabeçalho, sidebar e dados do usuário apareciam na impressão A4.
  // A sessão continua obrigatória e o mesmo SetorRouteGuard é mantido.
  // O acesso aos dados continua autorizado pela API de financeiro.
  if (rotaReciboAutenticado(pathname)) return <SetorRouteGuard><Cliente360RouteGuard>{children}</Cliente360RouteGuard></SetorRouteGuard>
  if (rotaBalcao) return <><BalcaoShell><SetorRouteGuard>{children}</SetorRouteGuard></BalcaoShell><PermissoesContextuais /></>
  return <><AppShell><SetorRouteGuard><ProducaoRouteGuard><Cadastro360RouteGuard><Cliente360RouteGuard>{children}</Cliente360RouteGuard></Cadastro360RouteGuard></ProducaoRouteGuard></SetorRouteGuard></AppShell><PermissoesContextuais /></>
}
