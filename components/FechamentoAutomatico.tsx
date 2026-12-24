'use client'
// Sai do Atlas depois de um tempo sem uso (configurável) e traz a versão nova quando houver.
import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Clock } from 'lucide-react'
import { logoutPorInatividade, marcarAtividade, tokenAtual, ultimaAtividade } from '@/lib/auth'
import { AVISO_MS, CONFIG_SESSAO_PADRAO, decidir, haVersaoNova, lerConfigSessao, type ConfigSessao } from '@/lib/inatividade'

const CHAVE_CONFIG = 'atlas_config_sessao_v1'
const EVENTOS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const

export default function FechamentoAutomatico() {
  const pathname = usePathname()
  const publica = pathname === '/login' || pathname === '/redefinir-senha'
    || pathname.startsWith('/medicao-final/acesso/') || pathname.startsWith('/assistencia/acesso/')
  const [avisando, setAvisando] = useState(false)
  const digitou = useRef(false)

  useEffect(() => { digitou.current = false }, [pathname])

  useEffect(() => {
    if (publica) return
    let ativo = true
    let encerrando = false
    let versaoNova = false
    let ultimaConsulta = 0
    let gravadoEm = 0
    let config: ConfigSessao = CONFIG_SESSAO_PADRAO
    try { config = lerConfigSessao(window.localStorage.getItem(CHAVE_CONFIG)) } catch {}
    const celular = !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    // Primeira vez neste aparelho: começa a contar agora.
    if (!ultimaAtividade()) marcarAtividade()

    async function consultar() {
      if (!navigator.onLine || Date.now() - ultimaConsulta < 10 * 60_000) return
      ultimaConsulta = Date.now()
      try {
        const r = await fetch('/api/versao', { cache: 'no-store' })
        if (r.ok) versaoNova = haVersaoNova(process.env.NEXT_PUBLIC_ATLAS_VERSAO, (await r.json()).versao)
      } catch {}
      try {
        const token = await tokenAtual()
        if (!token) return
        const r = await fetch('/api/configuracoes/sessao', { cache: 'no-store', headers: { Authorization: `Bearer ${token}` } })
        if (!r.ok) return
        config = lerConfigSessao(await r.json())
        window.localStorage.setItem(CHAVE_CONFIG, JSON.stringify(config))
      } catch {}
    }

    // Devolve true quando o Atlas está saindo ou recarregando.
    function conferir() {
      if (!ativo || encerrando) return encerrando
      const d = decidir({
        agora: Date.now(), ultimaAtividade: ultimaAtividade() || Date.now(), config, celular,
        online: navigator.onLine, versaoNova, digitou: digitou.current,
      })
      setAvisando(d === 'avisar')
      if (d === 'sair') {
        encerrando = true
        const destino = pathname.startsWith('/atlas-chat/app') ? 'destino=atlas-chat-app&' : /^\/ponto(\/|$)/.test(pathname) ? 'destino=ponto&' : ''
        logoutPorInatividade().finally(() => window.location.assign(`/login?${destino}motivo=inatividade`))
      } else if (d === 'atualizar') {
        encerrando = true
        marcarAtividade()
        window.location.reload()
      }
      return encerrando
    }

    function registrar() {
      const agora = Date.now()
      if (agora - gravadoEm < 5_000) return
      // O computador pode ter dormido: confere o tempo parado antes de contar este movimento como uso.
      if (conferir()) return
      gravadoEm = agora
      marcarAtividade()
      setAvisando(false)
    }
    function aoDigitar() { digitou.current = true; registrar() }
    function aoVoltar() { if (document.visibilityState === 'visible') { conferir(); void consultar() } }

    conferir()
    void consultar()
    const timer = window.setInterval(() => { conferir(); void consultar() }, 15_000)
    for (const e of EVENTOS) window.addEventListener(e, registrar, { passive: true, capture: true })
    window.addEventListener('input', aoDigitar, true)
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      ativo = false
      window.clearInterval(timer)
      for (const e of EVENTOS) window.removeEventListener(e, registrar, true)
      window.removeEventListener('input', aoDigitar, true)
      document.removeEventListener('visibilitychange', aoVoltar)
    }
  }, [publica, pathname])

  if (publica || !avisando) return null
  return (
    <div role="alert" className="fixed inset-x-4 top-4 z-[120] mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-xl">
      <Clock size={22} className="shrink-0 text-amber-500" />
      <p className="flex-1 text-sm text-slate-700">Sem uso há um tempo. O Atlas vai fechar em até {AVISO_MS / 60_000} minutos.</p>
      <button type="button" className="min-h-11 shrink-0 rounded-xl bg-brand-navy px-4 text-sm font-semibold text-white">Continuar</button>
    </div>
  )
}
