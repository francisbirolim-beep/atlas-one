'use client'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Clock3, LayoutGrid, Loader2, LogOut, MessageCircle } from 'lucide-react'
import { logout, tokenAtual } from '@/lib/auth'

type Acesso = { nome: string; sistema: boolean; chat: boolean; ponto: boolean }

export default function Entrada() {
  const [d, setD] = useState<Acesso | null>(null), [erro, setErro] = useState(''), router = useRouter()
  const carregar = useCallback(async () => {
    setErro('')
    try {
      const t = await tokenAtual()
      const r = await fetch('/api/entrada', { cache: 'no-store', headers: { Authorization: 'Bearer ' + (t || '') } })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Não foi possível conferir os seus acessos.')
      if (j.ponto && !j.sistema && !j.chat) { router.replace('/ponto'); return }
      setD(j)
    } catch (e) { setErro(e instanceof TypeError ? 'Sem conexão com o servidor.' : e instanceof Error ? e.message : 'Não foi possível conferir os seus acessos.') }
  }, [router])
  useEffect(() => { void carregar() }, [carregar])
  const opcoes = d ? [
    d.sistema && { href: '/', nome: 'Atlas', texto: 'Sistema da empresa', icone: LayoutGrid },
    d.ponto && { href: '/ponto', nome: 'Atlas Ponto', texto: 'Bater ponto e ver a folha (teste)', icone: Clock3 },
    d.chat && { href: '/atlas-chat/app', nome: 'Atlas Chat', texto: 'Clientes e equipe', icone: MessageCircle },
  ].filter(Boolean) as { href: string; nome: string; texto: string; icone: typeof Clock3 }[] : []
  return <main className="flex min-h-[100dvh] flex-col items-center justify-center bg-slate-50 p-4"><div className="w-full max-w-3xl space-y-6">
    <header className="text-center"><h1 className="text-2xl font-bold text-slate-900">{d ? `Olá, ${d.nome.split(' ')[0]}` : 'Atlas'}</h1><p className="mt-1 text-sm text-slate-600">Escolha onde quer entrar.</p></header>
    {!d && !erro && <p className="flex items-center justify-center gap-2 text-sm text-slate-600"><Loader2 className="animate-spin" size={18} />Conferindo seus acessos...</p>}
    {erro && <div role="alert" className="space-y-3 rounded-xl border bg-white p-4 text-center text-sm text-slate-700"><p>{erro}</p><div className="flex flex-wrap justify-center gap-2"><button onClick={() => void carregar()} className="min-h-11 rounded-lg bg-blue-900 px-4 font-bold text-white">Tentar de novo</button><Link href="/" className="inline-flex min-h-11 items-center rounded-lg border px-4 font-bold">Abrir o Atlas</Link></div></div>}
    <nav aria-label="Aplicativos" className="grid gap-3 sm:grid-cols-3">{opcoes.map(({ href, nome, texto, icone: Icone }) => <Link key={href} href={href} className="flex min-h-24 items-center gap-4 rounded-2xl border bg-white p-5 shadow-sm hover:border-blue-700 sm:flex-col sm:justify-center sm:py-8 sm:text-center"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-900 text-white"><Icone size={24} aria-hidden="true" /></span><span><b className="block text-lg text-slate-900">{nome}</b><span className="text-sm text-slate-600">{texto}</span></span></Link>)}</nav>
    <p className="text-center"><button onClick={() => void logout()} className="inline-flex min-h-11 items-center gap-2 px-4 text-sm font-semibold text-slate-600"><LogOut size={16} />Sair</button></p>
  </div></main>
}
