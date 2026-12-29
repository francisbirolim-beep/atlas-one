import {
  History,
  Building2,
  Columns3,
  Factory,
  FileText,
  GraduationCap,
  Home,
  Landmark,
  MapPinned,
  PackageSearch,
  PackageCheck,
  ReceiptText,
  ClipboardList,
  Ruler,
  BarChart3,
  BookOpen,
  Settings,
  ShoppingCart,
  Store,
  Target,
  Users,
  WalletCards,
  Wrench,
} from 'lucide-react'

export type Guia = {
  href: string
  label: string
  icon: typeof Home
  masterOnly?: boolean
  gerenteOnly?: boolean
  grupo: string
}

// Navegação principal do dia a dia. "Geral" concentra acessos rápidos;
// os demais grupos representam setores e ficam recolhíveis no menu lateral.
export const GUIAS: Guia[] = [
  { href: '/', label: 'Início', icon: Home, grupo: 'Geral' },
  { href: '/balcao', label: 'Venda Balcão', icon: Store, grupo: 'Geral' },
  { href: '/relatorios', label: 'Relatórios', icon: BarChart3, grupo: 'Geral' },
  { href: '/relatorios/esquadrifacio', label: 'Esquadrifácio', icon: BookOpen, grupo: 'Geral', masterOnly: true },
  // Nova rota documental isolada. Somente Master enquanto não existir autorização no backend.
  { href: '/processos', label: 'Processos da Empresa', icon: ClipboardList, grupo: 'Geral', masterOnly: true },
  // Atlas Academy: aberta a todos; o que cada um vê é decidido pelo RLS (setor, restrito, rascunho).
  { href: '/academy', label: 'Atlas Academy', icon: GraduationCap, grupo: 'Academy' },
  { href: '/historico', label: 'Histórico de alterações', icon: History, grupo: 'Geral', gerenteOnly: true },

  { href: '/clientes', label: 'Clientes', icon: Users, grupo: 'Comercial' },
  { href: '/obras', label: 'Obras', icon: Building2, grupo: 'Comercial' },
  { href: '/crm/comercial', label: 'CRM Comercial', icon: BarChart3, grupo: 'Comercial' },
  { href: '/prospeccao', label: 'Prospecção', icon: MapPinned, grupo: 'Comercial' },
  // Metas: Master e gestores autorizados veem tudo; vendedor vê só as próprias (controlado pela API).
  { href: '/crm/metas', label: 'Metas', icon: Target, grupo: 'Comercial' },
  // Relatórios comerciais: Master/gestores veem todos; vendedor vê só o próprio (controlado pela API).
  { href: '/crm/relatorios', label: 'Relatórios', icon: BarChart3, grupo: 'Comercial' },
  // Comissões: o acesso é decidido pela própria tela/API (Master e autorizados).
  { href: '/crm/comissoes', label: 'Comissões', icon: WalletCards, grupo: 'Comercial' },
  // Visão integrada por área: inicialmente visível só para o Master.
  { href: '/mapa-geral', label: 'Mapa Geral', icon: MapPinned, grupo: 'Comercial', masterOnly: true },
  { href: '/orcamento/pesquisar', label: 'Orçamentos', icon: FileText, grupo: 'Comercial' },
  { href: '/kanban', label: 'Kanban', icon: Columns3, grupo: 'Comercial' },
  { href: '/whatsapp/configuracao', label: 'Configuração WhatsApp', icon: Settings, grupo: 'Comercial', masterOnly: true },

  { href: '/producao/medicao-final', label: 'Medição Final', icon: Ruler, grupo: 'Produção' },
  { href: '/producao', label: 'Produção', icon: Factory, grupo: 'Produção' },
  { href: '/producao/separacao', label: 'Separação de Materiais', icon: PackageCheck, grupo: 'Produção' },
  { href: '/relatorios?setor=producao', label: 'Relatórios', icon: BarChart3, grupo: 'Produção' },

  { href: '/engenharia', label: 'Engenharia', icon: Landmark, grupo: 'Engenharia' },
  { href: '/engenharia/validar-tipologias', label: 'Validar tipologias', icon: ClipboardList, grupo: 'Engenharia', gerenteOnly: true },
  // Clone W.Vetro (rascunho): fórmulas aprendidas dos orçamentos W.Vetro. Master e gerente.
  { href: '/engenharia/clone-wvetro', label: 'Clone W.Vetro', icon: Ruler, grupo: 'Engenharia', gerenteOnly: true },
  { href: '/relatorios?setor=engenharia', label: 'Relatórios', icon: BarChart3, grupo: 'Engenharia' },

  { href: '/compras', label: 'Pedido de compra', icon: ShoppingCart, grupo: 'Compras' },
  { href: '/compras/notas', label: 'Notas fiscais', icon: ReceiptText, grupo: 'Compras' },
  { href: '/compras/entrada', label: 'Entrada de NF', icon: FileText, grupo: 'Compras' },
  { href: '/compras/entrada-manual', label: 'Entrada Manual', icon: ClipboardList, grupo: 'Compras' },
  { href: '/estoque', label: 'Estoque', icon: PackageSearch, grupo: 'Compras' },
  { href: '/cadastro/fornecedores', label: 'Fornecedores', icon: Building2, grupo: 'Compras' },
  { href: '/relatorios?setor=compras', label: 'Relatórios', icon: BarChart3, grupo: 'Compras' },

  { href: '/rh/pessoas', label: 'Cadastro de funcionários', icon: Users, grupo: 'RH', masterOnly: true },
  { href: '/ponto/equipe', label: 'Atlas Ponto (teste)', icon: ClipboardList, grupo: 'RH', masterOnly: true },
  { href: '/rh/holerites', label: 'Holerites manuais', icon: FileText, grupo: 'RH', masterOnly: true },
  { href: '/rh/adiantamentos', label: 'Recibos de adiantamento', icon: ReceiptText, grupo: 'RH', masterOnly: true },

  { href: '/financeiro/fluxo-caixa', label: 'Fluxo de Caixa', icon: BarChart3, grupo: 'Financeiro' },
  { href: '/financeiro/dre', label: 'DRE', icon: BarChart3, grupo: 'Financeiro' },
  { href: '/financeiro/inadimplencia', label: 'Inadimplência', icon: BarChart3, grupo: 'Financeiro' },
  { href: '/financeiro/contas-pagar', label: 'Contas a pagar', icon: WalletCards, grupo: 'Financeiro' },
  { href: '/financeiro/contas-receber', label: 'Contas a receber', icon: WalletCards, grupo: 'Financeiro' },
  { href: '/financeiro/cheques', label: 'Cheques e boletos', icon: WalletCards, grupo: 'Financeiro' },
  { href: '/financeiro/relatorios', label: 'Relatórios', icon: BarChart3, grupo: 'Financeiro' },

  // Documentação por setor: links adicionais, sem alterar RH nem rotas operacionais.
  { href: '/processos?area=organograma-geral', label: 'Organograma Geral', icon: Building2, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=producao', label: 'Produção', icon: Factory, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=rh', label: 'RH', icon: Users, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=financeiro', label: 'Financeiro', icon: WalletCards, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=comercial', label: 'Comercial', icon: Store, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=compras', label: 'Compras', icon: ShoppingCart, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=estoque', label: 'Estoque', icon: PackageSearch, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=instalacao', label: 'Instalação', icon: Wrench, grupo: 'Processos', masterOnly: true },
  { href: '/processos?area=orcamentos', label: 'Orçamentos', icon: FileText, grupo: 'Processos', masterOnly: true },

  { href: '/consultoria/central', label: 'Central de Consultoria', icon: BookOpen, grupo: 'Consultoria' },

  { href: '/assistencias', label: 'Assistências', icon: Wrench, grupo: 'Assistência' },
  { href: '/relatorios?setor=assistencia', label: 'Relatórios', icon: BarChart3, grupo: 'Assistência' },

  { href: '/cadastros', label: 'Cadastros 360', icon: PackageSearch, grupo: 'Cadastros' },
  { href: '/cadastro', label: 'Cadastros', icon: Settings, grupo: 'Cadastros', masterOnly: true },
]

export const GRUPOS_ORDEM_GUIAS = [
  'Geral',
  'Academy',
  'Comercial',
  'Produção',
  'Engenharia',
  'Compras',
  'Financeiro',
  'RH',
  'Processos',
  'Consultoria',
  'Assistência',
  'Cadastros',
]

export const CHAVE_OCULTOS = 'atlas_guias_ocultos'
export const EVENTO_OCULTOS_MUDOU = 'guias-ocultos-changed'
export const EVENTO_ABRIR_FAVORITOS_MOBILE = 'atlas-mobile-favorites-open'

export function lerOcultos(): string[] {
  try {
    const salvo = localStorage.getItem(CHAVE_OCULTOS)
    if (salvo) return JSON.parse(salvo)
  } catch {}
  return GUIAS.map((g) => g.href)
}

export function salvarOcultos(ocultos: string[]) {
  try {
    localStorage.setItem(CHAVE_OCULTOS, JSON.stringify(ocultos))
  } catch {}
}

export function alternarOculto(href: string): string[] {
  const atuais = lerOcultos()
  const novo = atuais.includes(href) ? atuais.filter((h) => h !== href) : [...atuais, href]
  salvarOcultos(novo)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(EVENTO_OCULTOS_MUDOU))
  return novo
}

const CHAVE_ORDEM = 'atlas_guias_ordem'
export const EVENTO_ORDEM_MUDOU = 'atlas_guias_ordem_mudou'

export function lerOrdem(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const bruto = window.localStorage.getItem(CHAVE_ORDEM)
    if (!bruto) return []
    const lista = JSON.parse(bruto)
    return Array.isArray(lista) ? lista : []
  } catch {
    return []
  }
}

function salvarOrdem(lista: string[]) {
  window.localStorage.setItem(CHAVE_ORDEM, JSON.stringify(lista))
  window.dispatchEvent(new Event(EVENTO_ORDEM_MUDOU))
}

export function ordenarPorPreferencia<T extends { href: string }>(itens: T[], ordem: string[]): T[] {
  const posicao = new Map(ordem.map((href, i) => [href, i]))
  return [...itens].sort((a, b) => {
    const pa = posicao.has(a.href) ? posicao.get(a.href)! : Infinity
    const pb = posicao.has(b.href) ? posicao.get(b.href)! : Infinity
    if (pa !== pb) return pa - pb
    return 0
  })
}

export function moverGuia(itensOrdenados: { href: string }[], href: string, direcao: 'cima' | 'baixo') {
  const lista = itensOrdenados.map(i => i.href)
  const pos = lista.indexOf(href)
  if (pos === -1) return
  const novaPos = direcao === 'cima' ? pos - 1 : pos + 1
  if (novaPos < 0 || novaPos >= lista.length) return
  const nova = [...lista]
  const tmp = nova[novaPos]
  nova[novaPos] = nova[pos]
  nova[pos] = tmp
  salvarOrdem(nova)
}

export function guiasFavoritos(ocultos: string[], isMaster: boolean): Guia[] {
  return GUIAS.filter((g) => (!g.masterOnly || isMaster) && !ocultos.includes(g.href))
}

export function agruparGuias(guias: Guia[]): { grupo: string; itens: Guia[] }[] {
  return GRUPOS_ORDEM_GUIAS
    .map((grupo) => ({ grupo, itens: guias.filter((g) => g.grupo === grupo) }))
    .filter((g) => g.itens.length > 0)
}