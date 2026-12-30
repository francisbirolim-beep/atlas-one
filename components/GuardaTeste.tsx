'use client'
// Login de teste: mostra quanto falta, mantém a pessoa nos aplicativos liberados e sai quando o prazo acaba.
// É só a parte visível: quem bloqueia de verdade são o servidor e o banco.
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { Hourglass } from 'lucide-react'
import { logout, situacaoDoTeste, type SituacaoDoTeste } from '@/lib/auth'
import { destinoTeste, textoRestante } from '@/lib/testeLogin'

export default function GuardaTeste() {
  const pathname = usePathname(), router = useRouter()
  const [teste, setTeste] = useState<SituacaoDoTeste | null>(null)
  const publica = pathname === '/login' || pathname === '/redefinir-senha' || pathname === '/ver-3d' || pathname.includes('/acesso/')

  useEffect(() => {
    if (publica) { setTeste(null); return }
    let ativo = true
    const conferir = async () => {
      const s = await situacaoDoTeste()
      if (!ativo || !s) return
      if (s.situacao === 'encerrado') {
        ativo = false
        await logout().catch(() => {})
        window.location.assign('/login?motivo=teste')
        return
      }
      setTeste(s.situacao === 'ativo' ? s : null)
      const destino = s.situacao === 'ativo' ? destinoTeste(pathname, s.apps) : null
      if (destino) router.replace(destino)
    }
    void conferir()
    const timer = window.setInterval(() => void conferir(), 60_000)
    return () => { ativo = false; window.clearInterval(timer) }
  }, [pathname, publica, router])

  if (publica || !teste) return null
  return <p className="pointer-events-none fixed bottom-20 left-3 z-[70] inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 shadow md:bottom-3"><Hourglass size={13} aria-hidden="true" />Teste: faltam {textoRestante(teste.expira_em)}</p>
}
