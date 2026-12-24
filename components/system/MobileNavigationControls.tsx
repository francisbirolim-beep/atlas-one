'use client'

import { temAcessoTotal } from '@/lib/perfilAcesso'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Bot,
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Columns3,
  Eye,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  Moon,
  Search,
  ShoppingCart,
  Star,
  Sun,
  X,
} from 'lucide-react'
import { logout, usuarioAtual } from '@/lib/auth'
import {
  EVENTO_ABRIR_FAVORITOS_MOBILE,
  GUIAS,
  agruparGuias,
} from '@/lib/guias'
import { listarPermissoesUsuario, listarSetores, nivelEfetivo } from '@/lib/setores'
import { podeAcessarRotaCatalogada } from '@/lib/permissoesRota'
import { lerAcessoUsuarioConfig, type AcessoUsuarioConfig } from '@/lib/acessoUsuario'
import { podeExecutarAcao, permissaoDaRotaProducao } from '@/lib/producaoPermissoes'
import { carregarAcessoCadastro, podeAcaoCadastro } from '@/lib/acessoCadastroOperacional'
import { ITENS_ADMIN } from '@/lib/navegacaoAdmin'
import { ATALHOS_PESQUISA_ATLAS, correspondePesquisaAtlas } from '@/lib/navegacaoPesquisa'
import { itemIADoGrupo } from '@/lib/ai/roteadorSetor'
import type { Guia } from '@/lib/guias'
import type { NivelPermissao, Setor, Usuario } from '@/lib/tipos'

type TemaAtlas = 'escuro' | 'claro'

function normalizar(texto: string) {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function rotasRelacionadas(rotaGuia: string, rotaSetor: string) {
  if (rotaGuia === '/' || rotaSetor === '/') return rotaGuia === rotaSetor
  return rotaGuia === rotaSetor
    || rotaGuia.startsWith(`${rotaSetor}/`)
    || rotaSetor.startsWith(`${rotaGuia}/`)
}

function hrefSetor(setor: Setor) {
  return setor.ativo && setor.rota ? setor.rota : `/setor/${setor.id}`
}

export default function MobileNavigationControls() {
  const pathname = usePathname()
  const router = useRouter()
  const [menuAberto, setMenuAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const [gruposAbertos, setGruposAbertos] = useState<Record<string, boolean>>({})
  const [usuario, setUsuario] = useState<Usuario | null>(null)
  const [tema, setTema] = useState<TemaAtlas>('escuro')
  const [setores, setSetores] = useState<Setor[]>([])
  const [permissoes, setPermissoes] = useState<Record<string, NivelPermissao>>({})
  const [acessoProducao, setAcessoProducao] = useState<AcessoUsuarioConfig | null>(null)
  const [podeVerCadastros, setPodeVerCadastros] = useState(false)

  useEffect(() => {
    let ativo = true

    async function carregarNavegacao() {
      const [usuarioLogado, setoresCadastrados] = await Promise.all([
        usuarioAtual(),
        listarSetores(),
      ])
      if (!ativo) return

      setUsuario(usuarioLogado)
      setSetores(setoresCadastrados)
      if (usuarioLogado) {
        const acesso = await carregarAcessoCadastro(usuarioLogado)
        if (ativo) setPodeVerCadastros(acesso.usuario?.role === 'master' ||
          (acesso.nivel !== 'oculto' && (['clientes','produtos','linhas','materiais','fornecedores','catalogo_tecnico','historico','produtos_linha','precificacao','unidades','receitas','formulas','campos'] as const).some(id => podeAcaoCadastro(acesso,id))))
      }

      if (usuarioLogado && usuarioLogado.role !== 'master') {
        try {
          const [mapa, config] = await Promise.all([
            listarPermissoesUsuario(usuarioLogado.id), lerAcessoUsuarioConfig(usuarioLogado),
          ])
          if (ativo) {
            setPermissoes(mapa)
            setAcessoProducao(config)
          }
        } catch {
          if (ativo) setAcessoProducao(null)
        }
      }
    }

    void carregarNavegacao()
    return () => { ativo = false }
  }, [])

  useEffect(() => {
    if (!usuario?.id) return
    const salvo = window.localStorage.getItem(`atlas-theme:${usuario.id}`)
    const temaInicial: TemaAtlas = salvo === 'claro' ? 'claro' : 'escuro'
    setTema(temaInicial)
    document.documentElement.dataset.atlasTheme = temaInicial
    document.documentElement.style.colorScheme = temaInicial === 'escuro' ? 'dark' : 'light'
  }, [usuario?.id])

  useEffect(() => {
    if (!menuAberto) return
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const fecharComEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuAberto(false)
    }
    window.addEventListener('keydown', fecharComEscape)
    return () => {
      document.body.style.overflow = overflowAnterior
      window.removeEventListener('keydown', fecharComEscape)
    }
  }, [menuAberto])

  // Igual ao computador: o setor da tela atual já vem aberto.
  useEffect(() => {
    const grupo = GUIAS
      .filter(g => g.grupo !== 'Geral' && (pathname === g.href || pathname.startsWith(`${g.href}/`)))
      .sort((a, b) => b.href.length - a.href.length)[0]?.grupo
    if (grupo) setGruposAbertos(prev => ({ ...prev, [grupo]: true }))
  }, [pathname])

  function ativo(href: string) {
    if (href === '/') return pathname === '/'
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  function alternarTema() {
    const proximo: TemaAtlas = tema === 'escuro' ? 'claro' : 'escuro'
    setTema(proximo)
    document.documentElement.dataset.atlasTheme = proximo
    document.documentElement.style.colorScheme = proximo === 'escuro' ? 'dark' : 'light'
    if (usuario?.id) window.localStorage.setItem(`atlas-theme:${usuario.id}`, proximo)
  }

  async function sair() {
    await logout()
    fecharMenu()
    router.replace('/login')
  }

  function abrirFavoritos() {
    setMenuAberto(false)
    window.dispatchEvent(new Event(EVENTO_ABRIR_FAVORITOS_MOBILE))
  }

  function fecharMenu() {
    setMenuAberto(false)
    setBusca('')
  }

  const guiasPermitidas = useMemo(() => {
    if (!usuario) return GUIAS.filter(guia => !guia.masterOnly && !guia.gerenteOnly && guia.href !== '/cadastros' && !permissaoDaRotaProducao(guia.href))
    if (usuario.role === 'master') return GUIAS

    return GUIAS.filter(guia => {
      if ((guia.gerenteOnly && !temAcessoTotal(usuario.role)) || (guia.masterOnly && guia.grupo !== 'RH') || (guia.href === '/cadastros' && !podeVerCadastros)) return false
      if (guia.href === '/') return true
      const producao = permissaoDaRotaProducao(guia.href)
      if (producao) return acessoProducao !== null &&
        podeExecutarAcao(usuario.role, permissoes, acessoProducao, producao.setor, producao.acao)
      // Mesmo nível do guard da página e do menu desktop.
      if(!acessoProducao)return false
      const permitido=podeAcessarRotaCatalogada(guia.href,usuario.role,permissoes,acessoProducao,setores)
      if(permitido!==null)return permitido
      const setor = setores.find(item => item.rota && rotasRelacionadas(guia.href, item.rota))
      return !setor || nivelEfetivo(usuario, setor.id, permissoes) !== 'oculto'
    })
  }, [permissoes, setores, usuario, podeVerCadastros, acessoProducao])

  const termo = normalizar(busca)
  const gruposVisiveis = useMemo(() => {
    const filtradas = termo
      ? guiasPermitidas.filter(guia => correspondePesquisaAtlas(termo, guia.label, guia.grupo, guia.href))
      : guiasPermitidas
    return agruparGuias(filtradas.filter(guia => guia.href !== '/relatorios' && guia.href !== '/relatorios/esquadrifacio'))
  }, [guiasPermitidas, termo])

  const hrefsGuias = useMemo(() => new Set(GUIAS.map(guia => guia.href)), [])
  const setoresExtras = useMemo(() => setores.filter(setor => {
    if (!setor.ativo || !setor.rota || hrefsGuias.has(setor.rota)) return false
    if (usuario?.role !== 'master' && nivelEfetivo(usuario, setor.id, permissoes) === 'oculto') return false
    return !termo || correspondePesquisaAtlas(termo, setor.nome, setor.grupo, setor.descricao || '', setor.rota)
  }), [hrefsGuias, permissoes, setores, termo, usuario])

  const adminVisiveis = useMemo(() => {
    if (usuario?.role !== 'master') return []
    if (!termo) return ITENS_ADMIN
    return ITENS_ADMIN.filter(item => correspondePesquisaAtlas(termo, item.label, item.descricao, item.palavras, item.href))
  }, [termo, usuario?.role])

  const atalhosVisiveis = useMemo(() => {
    if (!termo) return []
    const ocupados = new Set([...GUIAS.map(item => item.href), ...ITENS_ADMIN.map(item => item.href)])
    return ATALHOS_PESQUISA_ATLAS
      .filter(item => (!item.masterOnly || usuario?.role === 'master'))
      .filter(item => !ocupados.has(item.href))
      .filter(item => correspondePesquisaAtlas(termo, item.label, item.grupo, item.descricao, item.palavras, item.href))
      .slice(0, 18)
  }, [termo, usuario?.role])

  // Mesmo acesso à IA da barra lateral do computador.
  const relatoriosCombina = !termo || correspondePesquisaAtlas(termo, 'Relatórios', 'Geral', '/relatorios')
  const consultoriaCombina = usuario?.role === 'master' && (!termo || correspondePesquisaAtlas(termo, 'Esquadrifácio', 'Relatórios gerenciais', '/relatorios/esquadrifacio'))
  const iaCombina = !termo || correspondePesquisaAtlas(termo, 'IA Atlas', 'Inteligência Artificial', '/atlas-ia')
  const supervisaoIaCombina = usuario?.role === 'master' &&
    (!termo || correspondePesquisaAtlas(termo, 'Supervisão da IA', 'Inteligência Artificial', '/atlas-ia/supervisao'))

  const podeAbrirKanban = guiasPermitidas.some(guia => guia.href === '/kanban')
  const podeAbrirCompras = guiasPermitidas.some(guia => guia.href === '/compras')

  const itemBarra = (href: string, label: string, Icon: typeof Home) => {
    const selecionado = ativo(href)
    return (
      <Link
        href={href}
        aria-current={selecionado ? 'page' : undefined}
        className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
          selecionado ? 'bg-blue-50 text-blue-700' : 'text-slate-500 active:bg-slate-100'
        }`}
      >
        <Icon size={20} strokeWidth={selecionado ? 2.4 : 2} />
        <span className="truncate">{label}</span>
      </Link>
    )
  }

  const linkMenu = (guia: Guia) => {
    const Icon = guia.icon
    const selecionado = ativo(guia.href)
    return (
      <Link
        key={guia.href}
        href={guia.href}
        onClick={fecharMenu}
        aria-current={selecionado ? 'page' : undefined}
        className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
          selecionado ? 'bg-blue-600 text-white' : 'text-slate-600 active:bg-slate-100'
        }`}
      >
        <Icon size={19} className="shrink-0" />
        <span>{guia.label}</span>
      </Link>
    )
  }

  return (
    <>
      <nav
        aria-label="Navegação principal no celular"
        className="fixed inset-x-0 bottom-0 z-[60] border-t border-slate-200 bg-white/95 px-2 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 shadow-[0_-8px_24px_rgba(15,23,42,0.08)] backdrop-blur-xl print:hidden md:hidden"
      >
        <div className="mx-auto flex max-w-lg items-stretch gap-1">
          {itemBarra('/', 'Início', Home)}
          {podeAbrirKanban && itemBarra('/kanban', 'Kanban', Columns3)}
          {podeAbrirCompras && itemBarra('/compras', 'Compras', ShoppingCart)}
          <button
            type="button"
            onClick={abrirFavoritos}
            className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold text-slate-500 transition active:bg-slate-100"
            aria-label="Abrir favoritos"
          >
            <Star size={20} />
            <span className="truncate">Favoritos</span>
          </button>
          <button
            type="button"
            onClick={() => setMenuAberto(true)}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
              menuAberto ? 'bg-blue-50 text-blue-700' : 'text-slate-500 active:bg-slate-100'
            }`}
            aria-label="Abrir menu completo"
            aria-expanded={menuAberto}
          >
            <Menu size={20} />
            <span className="truncate">Menu</span>
          </button>
        </div>
      </nav>

      {menuAberto && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/35 backdrop-blur-[2px] print:hidden md:hidden"
          onMouseDown={event => { if (event.currentTarget === event.target) fecharMenu() }}
        >
          <aside
            className="flex h-full w-[88%] max-w-sm flex-col border-r border-slate-200 bg-white text-slate-950 shadow-2xl"
            aria-label="Menu completo do Atlas"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 pb-4 pt-[max(1rem,env(safe-area-inset-top))]">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-lg font-bold text-white">A</span>
                <span className="min-w-0">
                  <strong className="block text-sm font-bold uppercase tracking-[0.08em] text-slate-950">Atlas One</strong>
                  <span className="block truncate text-[11px] text-slate-500">Esquadrifácio</span>
                </span>
              </div>
              <button
                type="button"
                onClick={fecharMenu}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-slate-500 active:bg-slate-100"
                aria-label="Fechar menu"
              >
                <X size={20} />
              </button>
            </div>

            <div className="px-4 py-3">
              <label className="relative block">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <span className="sr-only">Buscar no menu</span>
                <input
                  value={busca}
                  onChange={event => setBusca(event.target.value)}
                  placeholder="Buscar qualquer tela..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                />
              </label>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
              <div className="space-y-5">
                {relatoriosCombina && (
                  <Link href="/relatorios" onClick={fecharMenu} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${ativo('/relatorios') ? 'bg-blue-600 text-white' : 'text-slate-700 active:bg-slate-100'}`}>
                    <BarChart3 size={19}/> Relatórios
                  </Link>
                )}
                {consultoriaCombina && (
                  <Link href="/relatorios/esquadrifacio" onClick={fecharMenu} className={`ml-3 flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold ${ativo('/relatorios/esquadrifacio') ? 'bg-blue-600 text-white' : 'text-slate-700 active:bg-slate-100'}`}>
                    <BookOpen size={19}/> Esquadrifácio
                  </Link>
                )}
                {(iaCombina || supervisaoIaCombina) && (
                  <section aria-label="Inteligência Artificial">
                    <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                      Inteligência Artificial
                    </p>
                    <div className="space-y-1">
                      {iaCombina && (
                        <Link
                          href="/atlas-ia"
                          onClick={fecharMenu}
                          aria-current={ativo('/atlas-ia') ? 'page' : undefined}
                          className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${ativo('/atlas-ia') ? 'bg-blue-600 text-white' : 'text-slate-700 active:bg-slate-100'}`}
                        >
                          <Bot size={19} className="shrink-0" />
                          <span>IA Atlas</span>
                        </Link>
                      )}
                      {supervisaoIaCombina && (
                        <Link
                          href="/atlas-ia/supervisao"
                          onClick={fecharMenu}
                          aria-current={ativo('/atlas-ia/supervisao') ? 'page' : undefined}
                          className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${ativo('/atlas-ia/supervisao') ? 'bg-blue-600 text-white' : 'text-slate-700 active:bg-slate-100'}`}
                        >
                          <Eye size={19} className="shrink-0" />
                          <span>Supervisão da IA</span>
                        </Link>
                      )}
                    </div>
                  </section>
                )}
                {gruposVisiveis.filter(grupo => grupo.grupo === 'Geral').map(grupo => (
                  <section key={grupo.grupo}>
                    <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">{grupo.grupo}</p>
                    <div className="space-y-1">{grupo.itens.map(linkMenu)}</div>
                  </section>
                ))}
                <div className="space-y-1">
                  {gruposVisiveis.filter(grupo => grupo.grupo !== 'Geral').map(grupo => {
                    const aberto = !!termo || !!gruposAbertos[grupo.grupo]
                    const iaSetor = itemIADoGrupo(grupo.grupo)
                    return (
                      <section key={grupo.grupo}>
                        <button
                          type="button"
                          aria-expanded={aberto}
                          onClick={() => setGruposAbertos(prev => ({ ...prev, [grupo.grupo]: !prev[grupo.grupo] }))}
                          className="flex min-h-12 w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-bold text-slate-800 active:bg-slate-100"
                        >
                          <span>{grupo.grupo}</span>
                          {aberto ? <ChevronDown size={18} className="shrink-0"/> : <ChevronRight size={18} className="shrink-0"/>}
                        </button>
                        {aberto && (
                          <div className="mb-2 ml-3 space-y-1 border-l border-slate-200 pl-2">
                            {grupo.itens.map(linkMenu)}
                            {iaSetor && (
                              <Link
                                href={iaSetor.href}
                                onClick={fecharMenu}
                                className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-600 transition active:bg-slate-100"
                              >
                                <Bot size={19} className="shrink-0" />
                                <span>{iaSetor.label}</span>
                              </Link>
                            )}
                          </div>
                        )}
                      </section>
                    )
                  })}
                </div>

                {setoresExtras.length > 0 && (
                  <section>
                    <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Outros setores</p>
                    <div className="space-y-1">
                      {setoresExtras.map(setor => (
                        <Link
                          key={setor.id}
                          href={hrefSetor(setor)}
                          onClick={fecharMenu}
                          className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 active:bg-slate-100"
                        >
                          <LayoutGrid size={19} className="shrink-0" />
                          <span>{setor.nome}</span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {atalhosVisiveis.length > 0 && (
                  <section>
                    <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-600">Atalhos do Atlas</p>
                    <div className="space-y-1">
                      {atalhosVisiveis.map(item => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={fecharMenu}
                          className="flex items-start gap-3 rounded-xl px-3 py-3 text-slate-700 active:bg-slate-100"
                        >
                          <Search size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold leading-5">{item.label}</span>
                            <span className="block text-[10px] leading-4 text-slate-500">{item.grupo} · {item.descricao}</span>
                          </span>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {adminVisiveis.length > 0 && (
                  <section className="border-t border-slate-200 pt-4">
                    <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">Administração</p>
                    <div className="space-y-1">
                      {adminVisiveis.map(item => {
                        const Icon = item.icon
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={fecharMenu}
                            className="flex items-start gap-3 rounded-xl px-3 py-3 text-slate-700 active:bg-slate-100"
                          >
                            <Icon size={18} className="mt-0.5 shrink-0" />
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold leading-5">{item.label}</span>
                              <span className="block text-[10px] leading-4 text-slate-500">{item.descricao}</span>
                            </span>
                          </Link>
                        )
                      })}
                    </div>
                  </section>
                )}

                {!iaCombina && !supervisaoIaCombina && gruposVisiveis.length === 0 && setoresExtras.length === 0 && adminVisiveis.length === 0 && atalhosVisiveis.length === 0 && (
                  <div className="mx-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                    Nenhuma opção encontrada para “{busca}”.
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-200 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">{usuario?.nome || 'Usuário'}</p>
                  <p className="mt-0.5 text-[10px] uppercase tracking-wide text-slate-500">{usuario?.role === 'master' ? 'Acesso total' : 'Acesso por setor'}</p>
                </div>
                <button
                  type="button"
                  onClick={alternarTema}
                  className="atlas-theme-toggle inline-flex shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition active:bg-slate-100"
                  title={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
                  aria-label={tema === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro'}
                >
                  {tema === 'escuro' ? <Sun size={16}/> : <Moon size={16}/>}
                  {tema === 'escuro' ? 'Claro' : 'Escuro'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => { void sair() }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-slate-600 active:bg-red-50 active:text-red-600"
                aria-label="Sair do Atlas"
              >
                <LogOut size={18} className="shrink-0" />
                Sair
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  )
}