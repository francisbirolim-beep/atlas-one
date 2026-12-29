'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { ChevronDown, Command, FileText, LogOut, MapPin, Plus, Search, Settings, Sparkles, UserRound, X } from 'lucide-react'
import { logout, usuarioAtual, usuarioCacheLocal } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { bateBusca } from '@/lib/texto'
import { nomeClienteComApelido } from '@/lib/nomeClienteComApelido'
import type { Usuario } from '@/lib/tipos'
import HomeNotificationBell from '@/components/system/HomeNotificationBell'

const TITULOS: { prefixo: string; titulo: string; grupo: string }[] = [
  { prefixo: '/relatorios', titulo: 'Central de Relatórios', grupo: 'Gestão' },
  { prefixo: '/financeiro/contas-receber', titulo: 'Contas a Receber', grupo: 'Financeiro' },
  { prefixo: '/financeiro/contas-pagar', titulo: 'Contas a Pagar', grupo: 'Financeiro' },
  { prefixo: '/balcao/caixa', titulo: 'Caixa', grupo: 'Financeiro' },
  { prefixo: '/compras/entrada', titulo: 'Entrada de NF', grupo: 'Compras' },
  { prefixo: '/compras/notas', titulo: 'Notas Fiscais', grupo: 'Compras' },
  { prefixo: '/compras', titulo: 'Pedidos de Compra', grupo: 'Compras' },
  { prefixo: '/cadastros', titulo: 'Cadastros 360', grupo: 'Cadastros' },
  { prefixo: '/cadastro', titulo: 'Cadastros', grupo: 'Cadastros' },
  { prefixo: '/estoque', titulo: 'Estoque', grupo: 'Compras' },
  { prefixo: '/assistencias', titulo: 'Assistências', grupo: 'Assistência' },
  { prefixo: '/engenharia', titulo: 'Engenharia', grupo: 'Engenharia' },
  { prefixo: '/visao-geral-projetos', titulo: 'Visão Geral de Projetos', grupo: 'Geral' },
  { prefixo: '/relatorios/instalacoes', titulo: 'Capacidade de Instalação', grupo: 'Relatórios' },
  { prefixo: '/kanban/comercial', titulo: 'Kanban Comercial', grupo: 'Comercial' },
  { prefixo: '/kanban', titulo: 'Central de Kanbans', grupo: 'Geral' },
  { prefixo: '/prospeccao', titulo: 'Prospecção em Campo', grupo: 'Comercial' },
  { prefixo: '/vendas/confirmar', titulo: 'Confirmar Venda', grupo: 'Comercial' },
  { prefixo: '/orcamento', titulo: 'Orçamentos', grupo: 'Comercial' },
  { prefixo: '/clientes', titulo: 'Clientes', grupo: 'Comercial' },
  { prefixo: '/crm', titulo: 'CRM', grupo: 'Comercial' },
  { prefixo: '/producao/medicao-final', titulo: 'Medição Final', grupo: 'Produção' },
  { prefixo: '/producao/plano-corte', titulo: 'Plano de Corte', grupo: 'Produção' },
  { prefixo: '/producao/separacao', titulo: 'Separação de Materiais', grupo: 'Produção' },
  { prefixo: '/producao', titulo: 'Produção', grupo: 'Produção' },
  { prefixo: '/setores', titulo: 'Setores', grupo: 'Operações' },
  { prefixo: '/financeiro', titulo: 'Financeiro', grupo: 'Financeiro' },
  { prefixo: '/configuracoes', titulo: 'Configurações', grupo: 'Administração' },
  { prefixo: '/historico', titulo: 'Histórico', grupo: 'Administração' },
]

const PAGINAS: { id: string; titulo: string; subtitulo: string; href: string; termos: string[] }[] = [
  { id: 'pagina-inicio', titulo: 'Início', subtitulo: 'Painel de Gestão', href: '/', termos: ['inicio', 'painel', 'home', 'dashboard'] },
  { id: 'pagina-relatorios', titulo: 'Relatórios', subtitulo: 'Página · Relatórios por setor', href: '/relatorios', termos: ['relatorios','relatório','relatórios','cmv','custo previsto','custo realizado'] },
  { id: 'pagina-clientes', titulo: 'Clientes', subtitulo: 'Página · Clientes', href: '/clientes', termos: ['clientes', 'cliente'] },
  { id: 'pagina-orcamentos', titulo: 'Orçamentos', subtitulo: 'Página · Pesquisar orçamentos', href: '/orcamento/pesquisar', termos: ['orcamento', 'orcamentos', 'orçamento'] },
  { id: 'pagina-visao-geral', titulo: 'Visão Geral de Projetos', subtitulo: 'Kanban de acompanhamento das obras', href: '/visao-geral-projetos', termos: ['projetos','tv','visão geral','acompanhamento'] },
  { id: 'pagina-calendario-instalacao', titulo: 'Capacidade de Instalação', subtitulo: 'Calendário, metas e programação de obras', href: '/relatorios/instalacoes', termos: ['instalacao','instalação','agenda','meta mensal','calendário'] },
  { id: 'pagina-kanban', titulo: 'Kanban', subtitulo: 'Página · Monitoramento por setor', href: '/kanban', termos: ['kanban', 'funil'] },
  { id: 'pagina-prospeccao', titulo: 'Prospecção', subtitulo: 'Página · Obras e contatos em campo', href: '/prospeccao', termos: ['prospeccao', 'prospecção', 'obra', 'visita', 'vendedor'] },
  { id: 'pagina-medicao-final', titulo: 'Medição Final', subtitulo: 'Página · Medições', href: '/producao/medicao-final', termos: ['medicao final', 'medicao', 'medida'] },
  { id: 'pagina-producao', titulo: 'Produção', subtitulo: 'Página · Produção', href: '/producao', termos: ['producao'] },
  { id: 'pagina-engenharia', titulo: 'Engenharia', subtitulo: 'Página · Receitas e plano de corte', href: '/engenharia', termos: ['engenharia', 'receita', 'plano de corte'] },
  { id: 'pagina-cadastro', titulo: 'Cadastro', subtitulo: 'Página · Linhas, cores, materiais, produtos, fornecedores', href: '/cadastro', termos: ['cadastro', 'linhas', 'cores', 'materiais', 'produtos', 'fornecedores', 'aluminio', 'alumínio', 'kg', 'pintura'] },
  { id: 'pagina-setores', titulo: 'Setores', subtitulo: 'Página · Setores do sistema', href: '/setores', termos: ['setores', 'setor'] },
  { id: 'pagina-configuracoes', titulo: 'Configurações', subtitulo: 'Página · Configurações gerais', href: '/configuracoes', termos: ['configuracoes', 'config', 'ajustes'] },
  { id: 'pagina-padrao-orcamento', titulo: 'Padrão do Orçamento', subtitulo: 'Página · Configurações de orçamento', href: '/configuracoes/orcamento', termos: ['padrao do orcamento', 'padrao orcamento', 'modelo de orcamento'] },
]

type ResultadoBusca = {
  id: string
  tipo: 'cliente' | 'orcamento' | 'medicao' | 'pagina'
  titulo: string
  subtitulo: string
  href: string
  alterado?: string
}

function iniciais(nome?: string | null) {
  const partes = (nome || 'Usuário').trim().split(/\s+/).filter(Boolean)
  return partes.slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || 'U'
}

function IconeResultado({ tipo }: { tipo: ResultadoBusca['tipo'] }) {
  if (tipo === 'cliente') return <UserRound size={16} />
  if (tipo === 'medicao') return <MapPin size={16} />
  if (tipo === 'pagina') return <Sparkles size={16} />
  return <FileText size={16} />
}

export default function AppTopbar() {
  const pathname = usePathname()
  const router = useRouter()
  const [usuario, setUsuario] = useState<Usuario | null>(() => usuarioCacheLocal())
  const [buscaAberta, setBuscaAberta] = useState(false)
  const [perfilAberto, setPerfilAberto] = useState(false)
  const [termo, setTermo] = useState('')
  const [resultados, setResultados] = useState<ResultadoBusca[]>([])
  const [buscando, setBuscando] = useState(false)
  const [erroBusca, setErroBusca] = useState('')

  useEffect(() => {
    void usuarioAtual().then(u => { if (u) setUsuario(u) })
  }, [])

  useEffect(() => {
    function atalho(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setBuscaAberta(true)
      }
      if (e.key === 'Escape') {
        setBuscaAberta(false)
        setPerfilAberto(false)
      }
    }
    window.addEventListener('keydown', atalho)
    return () => window.removeEventListener('keydown', atalho)
  }, [])

  useEffect(() => {
    const q = termo.trim()
    if (q.length < 2) {
      setResultados([])
      setBuscando(false)
      setErroBusca('')
      return
    }

    let cancelado = false
    const timer = window.setTimeout(async () => {
      setBuscando(true)
      setErroBusca('')
      try {
        const [clientesResp, clientesPorApelidoResp, orcamentosResp, medicoesResp] = await Promise.all([
          supabase.from('clientes').select('*').eq('ativo', true).order('created_at', { ascending: false }).limit(300),
          // Localiza apelidos também de clientes antigos, fora dos 300 cadastros recentes.
          supabase.from('clientes').select('id,nome,apelido,cidade,bairro,cep,endereco,cpf_cnpj,whatsapp,telefone,email').eq('ativo', true).ilike('apelido', `%${q}%`).limit(50),
          supabase.from('orcamentos').select('*').order('created_at', { ascending: false }).limit(300),
          supabase.from('medicoes_finais').select('*').order('created_at', { ascending: false }).limit(200),
        ])
        if (cancelado) return
        const erros = [clientesResp.error, clientesPorApelidoResp.error, orcamentosResp.error, medicoesResp.error].filter(Boolean)
        if (erros.length === 4) {
          setErroBusca('Não foi possível consultar os dados agora. Tente novamente em instantes.')
          setResultados([])
          return
        }
        const encontrados: ResultadoBusca[] = []
        const clientesEncontrados = new Set<string>()
        for (const c of [...(clientesPorApelidoResp.data || []), ...(clientesResp.data || [])] as any[]) {
          if (clientesEncontrados.has(c.id) || !bateBusca(q, c.nome, c.apelido, c.cidade, c.bairro, c.cep, c.endereco, c.cpf_cnpj, c.whatsapp, c.telefone, c.email)) continue
          clientesEncontrados.add(c.id)
          encontrados.push({ id: `cliente-${c.id}`, tipo: 'cliente', titulo: nomeClienteComApelido(c.nome, c.apelido), subtitulo: [c.cidade, c.whatsapp || c.telefone].filter(Boolean).join(' · ') || 'Cliente', href: `/clientes/${c.id}` })
        }
        for (const o of (orcamentosResp.data || []) as any[]) if (bateBusca(q, o.numero, o.cliente_nome, o.cidade, o.cliente_whatsapp, o.criado_por_nome)) encontrados.push({ id: `orcamento-${o.id}`, tipo: 'orcamento', titulo: `ORÇAMENTO ${o.numero ? `#${o.numero}` : ''} — ${o.cliente_nome || 'SEM CLIENTE'}`.trim(), subtitulo: [o.cidade, o.valor_estimado != null ? `R$ ${Number(o.valor_estimado).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : null].filter(Boolean).join(' · '), href: `/kanban/comercial?orcamento=${o.id}`, alterado: o.updated_at ? `Última alteração: ${new Date(o.updated_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}` : undefined })
        for (const m of (medicoesResp.data || []) as any[]) if (bateBusca(q, m.cliente_nome, m.cidade, m.bairro, m.endereco, m.cep)) encontrados.push({ id: `medicao-${m.id}`, tipo: 'medicao', titulo: `MEDIÇÃO — ${m.cliente_nome || 'SEM CLIENTE'}`, subtitulo: [m.endereco, m.cidade].filter(Boolean).join(' · '), href: `/producao/medicao-final/${m.id}` })
        const paginasEncontradas: ResultadoBusca[] = PAGINAS.filter(p => bateBusca(q, p.titulo, p.href, ...p.termos)).map(p => ({ id: p.id, tipo: 'pagina' as const, titulo: p.titulo, subtitulo: p.subtitulo, href: p.href }))
        encontrados.unshift(...paginasEncontradas)
        setResultados(encontrados.slice(0, 20))
      } catch (error) {
        console.error('Erro na busca global:', error)
        if (!cancelado) { setErroBusca('A busca encontrou um erro ao consultar os dados.'); setResultados([]) }
      } finally { if (!cancelado) setBuscando(false) }
    }, 180)
    return () => { cancelado = true; window.clearTimeout(timer) }
  }, [termo])

  const contexto = useMemo(() => {
    if (pathname === '/') return { titulo: 'Painel de Gestão', grupo: 'Visão geral' }
    return TITULOS.find(item => pathname.startsWith(item.prefixo)) || { titulo: 'Atlas One', grupo: 'Sistema' }
  }, [pathname])

  function abrirBusca() {
    setBuscaAberta(true)
    window.setTimeout(() => document.getElementById('atlas-global-search')?.focus(), 0)
  }

  function fecharBusca() {
    setBuscaAberta(false)
    setTermo('')
    setResultados([])
    setErroBusca('')
  }

  async function sair() {
    await logout()
    setPerfilAberto(false)
    router.replace('/login')
  }

  return (
    <>
      <header className={'sticky top-0 z-30 border-b backdrop-blur-xl '+(pathname==='/'?'border-slate-800 bg-[#111b2d]':'border-slate-200/70 bg-white/90')}>
        <div className="flex h-[60px] items-center gap-1.5 px-2.5 sm:h-[68px] sm:gap-3 sm:px-4 md:px-6 lg:px-7">
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3 xl:max-w-[340px]">
            <Link href="/atlas-ia/especialistas" className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-slate-950 text-white shadow-sm transition hover:bg-slate-800 md:hidden" title="Abrir IA Atlas" aria-label="Abrir IA Atlas"><Sparkles size={17} /></Link>
            <div className="min-w-0">
              {pathname==='/'?(
                <>
                  <h1 className="truncate text-lg font-bold leading-6 tracking-tight text-white sm:text-xl">Olá, {usuario?.nome?.trim().split(/\\s+/)[0]||'equipe'}!</h1>
                  <p className="truncate text-[10px] text-slate-300 sm:text-xs">Bem-vindo ao Atlas One da Esquadrifácio.</p>
                </>
              ):(
                <>
                  <div className="flex items-center gap-2 whitespace-nowrap text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400 sm:text-[11px] sm:tracking-[0.18em]"><span>{contexto.grupo}</span><span className="hidden h-1 w-1 rounded-full bg-emerald-500 sm:block" /><span className="hidden normal-case tracking-normal text-slate-400 sm:block">Atlas One</span></div>
                  <div className="mt-0.5 truncate text-sm font-semibold tracking-tight text-slate-950 sm:text-base">{contexto.titulo}</div>
                </>
              )}
            </div>
          </div>

          <div className="hidden min-w-0 flex-1 justify-center xl:flex">
            <button type="button" onClick={abrirBusca} className={'group flex h-10 w-full max-w-2xl items-center gap-2.5 rounded-xl border px-3.5 text-left text-sm shadow-inner transition '+(pathname==='/'?'border-slate-600 bg-slate-800 text-slate-300 hover:bg-slate-700':'border-slate-200 bg-slate-50/80 text-slate-400 hover:border-slate-300 hover:bg-white')} title="Busca global"><Search size={16} className="text-slate-400 group-hover:text-slate-600" /><span className="flex-1 truncate">Buscar cliente, obra, orçamento, medição...</span><span className="flex items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-400 shadow-sm"><Command size={10} /> K</span></button>
          </div>

          <div className="relative flex flex-none items-center justify-end gap-1.5 sm:flex-1 sm:gap-2 xl:max-w-[430px]">
            <HomeNotificationBell />
            <Link href="/orcamento-rapido" className="hidden h-10 items-center gap-2 rounded-xl bg-emerald-600 px-3.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/15 transition hover:bg-emerald-700 sm:inline-flex" title="Criar novo orçamento rápido"><Plus size={16} /> Novo</Link>
            <Link href="/atlas-ia/especialistas" className="hidden h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 lg:inline-flex" title="Abrir IA Atlas"><Sparkles size={15} className="text-emerald-600" /> IA Atlas</Link>
            <button type="button" onClick={abrirBusca} className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm transition hover:bg-slate-50 xl:hidden" title="Busca global"><Search size={16} /></button>

            <button type="button" onClick={() => setPerfilAberto(v => !v)} className="flex h-10 items-center gap-2.5 rounded-xl border border-transparent px-0.5 transition hover:border-slate-200 hover:bg-slate-50 sm:ml-1 sm:h-11 sm:px-1.5">
              <div className={'flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white shadow-sm '+(pathname==='/'?'bg-blue-700':'bg-slate-950')}>{iniciais(usuario?.nome)}</div>
              <div className="hidden min-w-0 text-left sm:block"><div className={'max-w-32 truncate text-sm font-semibold '+(pathname==='/'?'text-white':'text-slate-800')}>{usuario?.nome || 'Usuário'}</div><div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{usuario?.role || 'usuário'}</div></div>
              <ChevronDown size={14} className="hidden text-slate-400 sm:block" />
            </button>

            {perfilAberto && (
              <div className="absolute right-0 top-12 z-50 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
                {usuario?.role === 'master' && <Link href="/configuracoes" onClick={() => setPerfilAberto(false)} className="flex items-center gap-2 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"><Settings size={16}/>Configurações</Link>}
                <button type="button" onClick={() => void sair()} className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-3 text-left text-sm font-medium text-red-600 hover:bg-red-50"><LogOut size={16}/>Sair</button>
              </div>
            )}
          </div>
        </div>
      </header>

      {buscaAberta && (
        <div className="fixed inset-0 z-[100] bg-slate-950/35 px-3 pt-[12vh] backdrop-blur-sm" onMouseDown={e => { if (e.currentTarget === e.target) fecharBusca() }}>
          <div className="mx-auto w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3"><Search size={18} className="text-slate-400" /><input id="atlas-global-search" value={termo} onChange={e => setTermo(e.target.value)} autoFocus className="min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400" placeholder="Digite nome, apelido, cidade, CEP, orçamento..." /><button onClick={fecharBusca} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Fechar"><X size={17} /></button></div>
            <div className="max-h-[58vh] overflow-y-auto p-2">
              {termo.trim().length < 2 ? <div className="px-4 py-10 text-center text-sm text-slate-400">Digite pelo menos 2 caracteres. A busca ignora acentos e maiúsculas/minúsculas.</div> : buscando ? <div className="px-4 py-10 text-center text-sm text-slate-400">Pesquisando...</div> : erroBusca ? <div className="px-4 py-10 text-center text-sm text-red-500">{erroBusca}</div> : resultados.length === 0 ? <div className="px-4 py-10 text-center text-sm text-slate-400">Nenhum resultado encontrado.</div> : <div className="space-y-1">{resultados.map(resultado => <Link key={resultado.id} href={resultado.href} onClick={fecharBusca} className="flex items-start gap-3 rounded-xl px-3 py-3 transition hover:bg-slate-50"><div className="mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600"><IconeResultado tipo={resultado.tipo} /></div><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-800">{resultado.titulo}</div><div className="mt-0.5 truncate text-xs text-slate-500">{resultado.subtitulo}</div>{resultado.alterado && <div className="mt-0.5 text-xs text-slate-500">{resultado.alterado}</div>}</div><span className="mt-1 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-500">{resultado.tipo}</span></Link>)}</div>}
            </div>
            <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-400">Ex.: “joao” encontra “JOÃO”; “sao jose” encontra “SÃO JOSÉ”.</div>
          </div>
        </div>
      )}
    </>
  )
}
