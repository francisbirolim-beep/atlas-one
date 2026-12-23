'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, CircleAlert, FlaskConical, Loader2, RefreshCw, Scale } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { usuarioAtual } from '@/lib/auth'
import { temAcessoTotal } from '@/lib/perfilAcesso'
import ImagemProdutoTecnico from '@/components/engenharia/ImagemProdutoTecnico'
import { descreverMedida, descreverQuantidade, descreverVariantes, folgaDe, medidaEscolhida, modulosDe, opcaoFolga, opcaoInformada, opcaoMedida, opcaoModulos, type LinhaCalculada, type LinhaComparacao, type Regra } from '@/lib/cloneWvetro'

type Tipologia = { id: string; wvetro_codigo: string; nome: string; linha: string; amostras: number; acerto_perfis: number | null; acerto_vidros: number | null; acerto_acessorios: number | null; status: string; aprendido_em: string | null }
type Disponivel = { codigo: string; nome: string; linha: string; itens: number }
type Execucao = { id: string; origem: string; tipologias: number; itens: number; itens_perfeitos: number; pecas_iguais: number; pecas_total: number; acerto_perfis: number | null; acerto_vidros: number | null; acerto_acessorios: number | null; created_at: string }
type Componente = { id: string; categoria: 'perfil' | 'vidro' | 'acessorio'; chave: string; codigo: string; nome: string; posicao: string; corte: string; regra: Regra; presenca: number; amostras: number; acertos: number; preco_sugerido: number | null; preco_unidade: string; preco_validado: number | null; preco_status: string }
type ItemTeste = { itemId: string; orcamentoId: string | null; largura: number; altura: number; igual: number; diferente: number; so_wvetro: number; so_atlas: number; perfeito: boolean; origem: string }
type Detalhe = { tipologia: Tipologia; componentes: Componente[]; produtos: Record<string, { id: string; foto_url: string | null; nome: string; tamanho_barra_mm: number | null }>; teste: { total: Record<string, number>; itens: ItemTeste[]; itensPerfeitos: number; itensTotal: number } }
type Plano = { barras: { codigo: string; comprimento_mm: number; usado_mm: number; sobra_mm: number; reaproveitavel: boolean; cortes: number[] }[]; compra: { codigo: string; comprimento_barra_mm: number; quantidade: number }[]; barrasNovas: number; aproveitamento: number | null; sobraTotalMm: number; barraPendente: string[]; pendencias: string[] }
type Comparacao = { item: { largura: number; altura: number; quantidade: number }; opcoes: string[]; linhas: LinhaComparacao[]; resumo: Record<string, number> }

const CAT: Record<string, string> = { perfil: 'Perfis', vidro: 'Vidros', acessorio: 'Acessórios' }
const pct = (v: number | null) => (v === null || v === undefined ? '—' : `${String(v).replace('.', ',')}%`)
const n = (v?: number) => (v === undefined || v === null || Number.isNaN(v) ? '—' : String(Math.round(v * 1000) / 1000).replace('.', ','))
const brl = (v: number | null) => (v === null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2, maximumFractionDigits: 4 }))
const corAcerto = (v: number | null) => (v === null ? 'text-slate-400' : v >= 95 ? 'text-emerald-700' : v >= 80 ? 'text-amber-700' : 'text-red-700')

async function api(caminho: string, init?: RequestInit) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw Error('Sessão expirada. Entre novamente.')
  const res = await fetch(caminho, { ...init, headers: { ...(init?.headers || {}), Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(j.erro || 'Não foi possível concluir')
  return j
}

function Imagem({ codigo, produtos }: { codigo: string; produtos: Detalhe['produtos'] }) {
  const p = produtos[codigo]
  return <div className="flex w-14 shrink-0 flex-col items-center gap-0.5">
    <ImagemProdutoTecnico codigo={codigo} produto={p ? { id: p.id, foto_url: p.foto_url } : null} pequeno />
    {!p?.foto_url && <span className="text-center text-[9px] font-semibold leading-tight text-amber-700">Imagem pendente</span>}
  </div>
}

function regraTexto(c: Pick<Componente, 'categoria' | 'regra'>) {
  if (c.categoria === 'perfil') return descreverMedida(c.regra.medida)
  if (c.categoria === 'vidro') return `${descreverMedida(c.regra.largura)} × ${descreverMedida(c.regra.altura)}`
  return ''
}

export default function CloneWvetroPage() {
  const [role, setRole] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [tipologias, setTipologias] = useState<Tipologia[]>([])
  const [disponiveis, setDisponiveis] = useState<Disponivel[]>([])
  const [minAmostras, setMinAmostras] = useState(3)
  const [execucoes, setExecucoes] = useState<Execucao[]>([])
  const [aprendendo, setAprendendo] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null)
  const [aba, setAba] = useState<'formulas' | 'teste' | 'simular'>('teste')
  const [comparacao, setComparacao] = useState<Comparacao | null>(null)
  const [comparando, setComparando] = useState<string | null>(null)
  const [simL, setSimL] = useState('1200')
  const [simH, setSimH] = useState('1000')
  const [simOpcoes, setSimOpcoes] = useState<Set<string>>(new Set())
  const [simulacao, setSimulacao] = useState<LinhaCalculada[] | null>(null)
  const [plano, setPlano] = useState<Plano | null>(null)
  const [simQtd, setSimQtd] = useState('1')
  const [simPerda, setSimPerda] = useState('0')
  const [simSobra, setSimSobra] = useState('0')
  const [precos, setPrecos] = useState<Record<string, string>>({})
  const master = role === 'master'

  const carregarLista = useCallback(async () => {
    setErro('')
    try {
      const j = await api('/api/engenharia/clone-wvetro')
      setTipologias(j.tipologias); setDisponiveis(j.disponiveis); setMinAmostras(j.minAmostras); setExecucoes(j.execucoes || [])
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao carregar') }
  }, [])

  useEffect(() => {
    (async () => {
      const me = await usuarioAtual()
      setRole(me?.role || null)
      if (me && temAcessoTotal(me.role)) await carregarLista()
      setCarregando(false)
    })()
  }, [carregarLista])

  async function abrir(id: string) {
    setErro(''); setComparacao(null); setSimulacao(null); setSimOpcoes(new Set()); setDetalhe(null); setAba('teste')
    setAprendendo('abrir:' + id)
    try { const d = await api('/api/engenharia/clone-wvetro/' + id); setDetalhe(d); setSimOpcoes(new Set()) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao abrir') }
    finally { setAprendendo(null) }
  }

  async function aprender(codigo: string | null) {
    setErro(''); setAviso(''); setAprendendo(codigo || 'todas')
    try {
      const j = await api('/api/engenharia/clone-wvetro', { method: 'POST', body: JSON.stringify(codigo ? { codigo } : { todas: true }) })
      await carregarLista()
      if (codigo && j.id) await abrir(j.id)
      else setAviso(`Fórmulas aprendidas em ${j.feitas} de ${j.total} tipologias.${j.feitas < j.total ? ' Clique de novo para continuar as restantes.' : ''}`)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao aprender') }
    finally { setAprendendo(null) }
  }

  async function revisarAgora() {
    setErro(''); setAviso(''); setAprendendo('revisar')
    try {
      const j = await api('/api/engenharia/clone-wvetro', { method: 'POST', body: JSON.stringify({ revisar: true }) })
      await carregarLista()
      setAviso(`Revisão feita em ${j.tipologias} de ${j.disponiveis} tipologias: ${j.itens_perfeitos} de ${j.itens} itens batem em todas as peças.`)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro na revisão') }
    finally { setAprendendo(null) }
  }

  async function compararItem(itemId: string) {
    if (!detalhe) return
    setComparando(itemId); setErro('')
    try { setComparacao(await api('/api/engenharia/clone-wvetro/' + detalhe.tipologia.id, { method: 'POST', body: JSON.stringify({ acao: 'comparar', itemId }) })) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao comparar') }
    finally { setComparando(null) }
  }

  async function simular() {
    if (!detalhe) return
    setErro('')
    try {
      const j = await api('/api/engenharia/clone-wvetro/' + detalhe.tipologia.id, { method: 'POST', body: JSON.stringify({ acao: 'simular', largura: Number(simL), altura: Number(simH), opcoes: [...simOpcoes], esquadrias: Number(simQtd) || 1, perdaCorte: Number(simPerda.replace(',', '.')) || 0, sobraMinima: Number(simSobra) || 0 }) })
      setSimulacao(j.linhas); setPlano(j.plano)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao simular') }
  }

  async function validarPreco(c: Componente) {
    if (!detalhe) return
    const valor = Number((precos[c.id] ?? String(c.preco_validado ?? c.preco_sugerido ?? '')).replace(',', '.'))
    if (!(valor >= 0)) { setErro('Informe um preço válido.'); return }
    setErro('')
    try {
      await api('/api/engenharia/clone-wvetro/' + detalhe.tipologia.id, { method: 'POST', body: JSON.stringify({ acao: 'validar_preco', componenteId: c.id, preco: valor }) })
      setDetalhe({ ...detalhe, componentes: detalhe.componentes.map(x => x.id === c.id ? { ...x, preco_validado: valor, preco_status: 'validado' } : x) })
    } catch (e) { setErro(e instanceof Error ? e.message : 'Erro ao validar preço') }
  }

  const opcoes = useMemo(() => (detalhe?.componentes || []).filter(c => c.regra.opcao && c.regra.opcao === c.chave), [detalhe])
  const modulos = useMemo(() => detalhe?.componentes.find(c => c.regra.modulos)?.regra.modulos, [detalhe])
  const escolhas = useMemo(() => (detalhe?.componentes || []).filter(c => c.regra.escolhas), [detalhe])
  const informada = useMemo(() => detalhe?.componentes.find(c => c.regra.informada), [detalhe])
  const valorInformado = informada ? [...simOpcoes].find(o => o.startsWith('informada:') && o.endsWith('|' + informada.chave))?.slice('informada:'.length).split('|')[0] ?? '' : ''
  // Folga do vão (medida digitada do vão; o clone desconta antes de calcular). Vazio: medida da esquadria.
  const folga = folgaDe(simOpcoes)
  const mudarFolga = (eixo: 'dL' | 'dH', texto: string) => {
    const v = Number(texto.replace(/\D/g, '')) || 0
    const f = { ...folga, [eixo]: Math.min(v, 200) }
    setSimOpcoes(new Set([...simOpcoes].filter(o => !o.startsWith('folga:')).concat(f.dL || f.dH ? [opcaoFolga(f.dL, f.dH)] : [])))
  }
  const naoAprendidas = useMemo(() => {
    const feitas = new Set(tipologias.map(t => t.wvetro_codigo))
    return disponiveis.filter(d => !feitas.has(d.codigo))
  }, [tipologias, disponiveis])

  if (carregando) return <div className="flex items-center gap-2 p-6 text-sm text-slate-500"><Loader2 className="animate-spin" size={16} /> Carregando...</div>
  if (!temAcessoTotal(role)) return <div className="p-6 text-sm text-slate-600">Acesso restrito ao Master e ao gerente (acesso total).</div>

  return <main className="mx-auto max-w-6xl space-y-4 p-3 sm:p-6">
    <header className="space-y-1">
      <div className="flex items-center gap-2 text-xs text-slate-500"><Link href="/engenharia" className="inline-flex items-center gap-1 underline"><ArrowLeft size={14} /> Engenharia</Link></div>
      <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900"><FlaskConical size={22} /> Clone W.Vetro <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">rascunho</span></h1>
      <p className="text-sm text-slate-600">Fórmulas aprendidas dos orçamentos que o W.Vetro já calculou. Nada aqui altera orçamentos, produtos ou preços em uso. Preço sugerido vem do W.Vetro e fica pendente até o Master validar.</p>
    </header>

    {erro && <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><CircleAlert size={16} className="mt-0.5 shrink-0" />{erro}</p>}
    {aviso && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{aviso}</p>}

    {!detalhe && <>
      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-semibold text-slate-800">Evolução até 100%</h2>
            <p className="text-xs text-slate-500">Todo dia, depois da atualização do W.Vetro, o Atlas reaprende as tipologias em rascunho com os orçamentos novos e compara tudo de novo.</p>
          </div>
          {master && <button type="button" disabled={!!aprendendo} onClick={() => void revisarAgora()} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50">
            {aprendendo === 'revisar' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Revisar agora
          </button>}
        </div>
        {!execucoes.length ? <p className="text-sm text-slate-500">Nenhuma revisão ainda.</p> :
          <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-xs">
            <thead className="text-left text-slate-500"><tr><th className="p-1.5">Quando</th><th className="p-1.5">Tipologias</th><th className="p-1.5">Itens 100% iguais</th><th className="p-1.5">Peças iguais</th><th className="p-1.5">Perfis</th><th className="p-1.5">Vidros</th><th className="p-1.5">Acessórios</th></tr></thead>
            <tbody className="divide-y">{execucoes.slice(0, 10).map(e => <tr key={e.id}>
              <td className="p-1.5">{new Date(e.created_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}{e.origem === 'manual' ? ' (manual)' : ''}</td>
              <td className="p-1.5">{e.tipologias}</td>
              <td className="p-1.5 font-semibold">{e.itens_perfeitos}/{e.itens} ({e.itens ? Math.round(100 * e.itens_perfeitos / e.itens) : 0}%)</td>
              <td className="p-1.5">{e.pecas_total ? Math.round(1000 * e.pecas_iguais / e.pecas_total) / 10 : 0}%</td>
              <td className={'p-1.5 font-semibold ' + corAcerto(e.acerto_perfis)}>{pct(e.acerto_perfis)}</td>
              <td className={'p-1.5 font-semibold ' + corAcerto(e.acerto_vidros)}>{pct(e.acerto_vidros)}</td>
              <td className={'p-1.5 font-semibold ' + corAcerto(e.acerto_acessorios)}>{pct(e.acerto_acessorios)}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-slate-800">Tipologias aprendidas ({tipologias.length})</h2>
          {master && <button type="button" disabled={!!aprendendo} onClick={() => void aprender(null)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
            {aprendendo === 'todas' ? <Loader2 size={16} className="animate-spin" /> : <RefreshCw size={16} />} Aprender todas
          </button>}
        </div>
        {!tipologias.length && <p className="rounded-lg border border-dashed p-4 text-sm text-slate-500">Nenhuma tipologia aprendida ainda.{master ? ' Use "Aprender todas" ou escolha uma abaixo.' : ''}</p>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {tipologias.map(t => <button key={t.id} type="button" onClick={() => void abrir(t.id)} className="rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-blue-300">
            <p className="text-xs font-semibold text-slate-500">{t.wvetro_codigo} · {t.amostras} itens orçados</p>
            <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-slate-800">{t.nome}</p>
            <div className="mt-2 grid grid-cols-3 gap-1 text-center text-[11px]">
              <span>Perfis<br /><b className={corAcerto(t.acerto_perfis)}>{pct(t.acerto_perfis)}</b></span>
              <span>Vidros<br /><b className={corAcerto(t.acerto_vidros)}>{pct(t.acerto_vidros)}</b></span>
              <span>Acessórios<br /><b className={corAcerto(t.acerto_acessorios)}>{pct(t.acerto_acessorios)}</b></span>
            </div>
            {aprendendo === 'abrir:' + t.id && <Loader2 size={14} className="mt-1 animate-spin" />}
          </button>)}
        </div>
      </section>

      {master && naoAprendidas.length > 0 && <section className="space-y-2">
        <h2 className="font-semibold text-slate-800">Tipologias do W.Vetro ainda não aprendidas ({naoAprendidas.length})</h2>
        <ul className="divide-y rounded-xl border border-slate-200 bg-white">
          {naoAprendidas.slice(0, 80).map(d => <li key={d.codigo} className="flex flex-wrap items-center justify-between gap-2 p-2.5 text-sm">
            <span className="min-w-0 flex-1"><b>{d.codigo}</b> · {d.itens} itens<br /><span className="text-xs text-slate-500">{d.nome}</span></span>
            <button type="button" disabled={!!aprendendo || d.itens < minAmostras} onClick={() => void aprender(d.codigo)} className="min-h-[36px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-40">
              {aprendendo === d.codigo ? 'Aprendendo...' : d.itens < minAmostras ? `Precisa de ${minAmostras} itens` : 'Aprender'}
            </button>
          </li>)}
        </ul>
      </section>}
    </>}

    {detalhe && <section className="space-y-3">
      <button type="button" onClick={() => { setDetalhe(null); setComparacao(null) }} className="inline-flex items-center gap-1 text-sm text-blue-700 underline"><ArrowLeft size={14} /> Voltar à lista</button>
      <div className="rounded-xl border border-slate-200 bg-white p-3">
        <p className="text-xs font-semibold text-slate-500">{detalhe.tipologia.wvetro_codigo} · {detalhe.tipologia.linha} · aprendida de {detalhe.tipologia.amostras} itens</p>
        <h2 className="text-base font-bold text-slate-900">{detalhe.tipologia.nome}</h2>
        <p className="mt-1 text-sm text-slate-700">Teste nos orçamentos do W.Vetro: <b>{detalhe.teste.itensPerfeitos} de {detalhe.teste.itensTotal}</b> itens batem em todas as peças · {detalhe.teste.total.igual} peças iguais, {detalhe.teste.total.diferente} diferentes, {detalhe.teste.total.so_wvetro} só no W.Vetro, {detalhe.teste.total.so_atlas} só no clone.</p>
        {master && <button type="button" disabled={!!aprendendo} onClick={() => void aprender(detalhe.tipologia.wvetro_codigo)} className="mt-2 inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14} /> Aprender de novo</button>}
      </div>

      <div className="flex gap-1 overflow-x-auto" role="tablist">
        {([['teste', 'Comparar com o W.Vetro'], ['formulas', 'Fórmulas e preços'], ['simular', 'Simular medida']] as const).map(([k, t]) =>
          <button key={k} role="tab" aria-selected={aba === k} type="button" onClick={() => setAba(k)} className={'min-h-[40px] shrink-0 rounded-lg px-3 py-2 text-sm font-semibold ' + (aba === k ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-700')}>{t}</button>)}
      </div>

      {aba === 'teste' && <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <ul className="max-h-[70vh] divide-y overflow-y-auto rounded-xl border border-slate-200 bg-white">
          {detalhe.teste.itens.map(i => <li key={i.itemId} className="flex items-center justify-between gap-2 p-2.5 text-sm">
            <span className="min-w-0">
              <b>{i.largura} × {i.altura} mm</b> {i.perfeito ? <CheckCircle2 size={14} className="inline text-emerald-600" aria-label="bate em tudo" /> : <span className="text-xs text-red-700">({i.diferente + i.so_wvetro + i.so_atlas} diferenças)</span>}
              {i.origem && <span className="block truncate text-xs text-slate-500">{i.origem}</span>}
            </span>
            <button type="button" onClick={() => void compararItem(i.itemId)} disabled={comparando === i.itemId} className="min-h-[36px] shrink-0 rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold"><Scale size={13} className="mr-1 inline" />{comparando === i.itemId ? '...' : 'Comparar'}</button>
          </li>)}
        </ul>
        <div className="space-y-2">
          {!comparacao && <p className="rounded-xl border border-dashed p-4 text-sm text-slate-500">Escolha um item para ver, peça por peça, o que o clone calculou e o que o W.Vetro calculou.</p>}
          {comparacao && <>
            <p className="text-sm font-semibold text-slate-800">{comparacao.item.largura} × {comparacao.item.altura} mm · {comparacao.resumo.igual} iguais · <span className="text-red-700">{comparacao.resumo.diferente + comparacao.resumo.so_wvetro + comparacao.resumo.so_atlas} diferenças</span></p>
            {(['perfil', 'vidro', 'acessorio'] as const).map(cat => {
              const linhas = comparacao.linhas.filter(l => l.categoria === cat)
              if (!linhas.length) return null
              return <div key={cat} className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full min-w-[520px] text-xs">
                  <thead className="bg-slate-50 text-left text-slate-600"><tr><th className="p-2" colSpan={2}>{CAT[cat]}</th><th className="p-2">Clone (Atlas)</th><th className="p-2">W.Vetro</th></tr></thead>
                  <tbody className="divide-y">
                    {linhas.map(l => {
                      const dif = l.situacao !== 'igual'
                      const val = (x: LinhaCalculada | null) => !x ? '—' : cat === 'perfil' ? `${n(x.quantidade)} × ${n(x.medida)} mm` : cat === 'vidro' ? `${n(x.quantidade)} × ${n(x.largura)} × ${n(x.altura)}` : n(x.quantidade)
                      return <tr key={l.chave} className={dif ? 'bg-red-50' : ''}>
                        <td className="p-1.5"><Imagem codigo={l.codigo} produtos={detalhe.produtos} /></td>
                        <td className="p-1.5"><b>{l.codigo}</b> {l.posicao && <span className="text-slate-500">{l.posicao} {l.corte}</span>}<br /><span className="text-slate-600">{l.nome}</span></td>
                        <td className={'p-1.5 font-semibold ' + (dif ? 'text-red-700' : 'text-emerald-700')}>{val(l.atlas)}</td>
                        <td className="p-1.5 font-semibold text-slate-800">{val(l.wvetro)}{l.situacao === 'so_wvetro' && <span className="block font-normal text-red-700">falta no clone</span>}{l.situacao === 'so_atlas' && <span className="block font-normal text-red-700">só no clone</span>}</td>
                      </tr>
                    })}
                  </tbody>
                </table>
              </div>
            })}
          </>}
        </div>
      </div>}

      {aba === 'formulas' && (['perfil', 'vidro', 'acessorio'] as const).map(cat => {
        const lista = detalhe.componentes.filter(c => c.categoria === cat)
        if (!lista.length) return null
        return <div key={cat} className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[720px] text-xs">
            <thead className="bg-slate-50 text-left text-slate-600"><tr>
              <th className="p-2" colSpan={2}>{CAT[cat]}</th><th className="p-2">Medida</th><th className="p-2">Quantidade</th><th className="p-2">Acerto</th><th className="p-2">Opção</th><th className="p-2">Preço (por {cat === 'perfil' ? 'metro' : cat === 'vidro' ? 'm²' : 'unidade'})</th>
            </tr></thead>
            <tbody className="divide-y">
              {lista.map(c => <tr key={c.id} className="align-top">
                <td className="p-1.5"><Imagem codigo={c.codigo} produtos={detalhe.produtos} /></td>
                <td className="p-1.5"><b>{c.codigo}</b> {c.posicao && <span className="text-slate-500">{c.posicao} {c.corte}</span>}<br /><span className="text-slate-600">{c.nome}</span></td>
                <td className="p-1.5 font-mono">{regraTexto(c) || '—'}</td>
                <td className="p-1.5">{descreverQuantidade(c.regra.quantidade)}{descreverVariantes(c.regra).map(v => <span key={v} className="block text-xs text-slate-500">{v}</span>)}</td>
                <td className={'p-1.5 font-semibold ' + corAcerto(c.amostras ? (100 * c.acertos) / c.amostras : null)}>{c.acertos}/{c.amostras}</td>
                <td className="p-1.5 text-slate-600">{c.regra.opcao ? `${c.regra.opcaoNome || 'opção'} (${String(c.presenca).replace('.', ',')}% dos itens)` : c.regra.saiCom ? `sempre, menos com ${c.regra.saiComNome || 'a opção'}` : c.regra.informada ? 'sempre (medida informada no orçamento)' : 'sempre'}</td>
                <td className="p-1.5">
                  <span className="block text-slate-500">Sugerido W.Vetro: {brl(c.preco_sugerido)}</span>
                  {c.preco_status === 'validado'
                    ? <span className="font-semibold text-emerald-700">Validado: {brl(c.preco_validado)}</span>
                    : <span className="font-semibold text-amber-700">Pendente</span>}
                  {master && <span className="mt-1 flex gap-1">
                    <input inputMode="decimal" aria-label={'Preço de ' + c.codigo} value={precos[c.id] ?? String(c.preco_validado ?? c.preco_sugerido ?? '').replace('.', ',')} onChange={e => setPrecos({ ...precos, [c.id]: e.target.value })} className="w-24 rounded border border-slate-300 px-1.5 py-1" />
                    <button type="button" onClick={() => void validarPreco(c)} className="rounded border border-emerald-600 px-2 py-1 font-semibold text-emerald-700">Validar</button>
                  </span>}
                </td>
              </tr>)}
            </tbody>
          </table>
        </div>
      })}

      {aba === 'simular' && <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-semibold text-slate-600">Largura (mm)<input inputMode="numeric" value={simL} onChange={e => setSimL(e.target.value.replace(/\D/g, ''))} className="mt-1 block w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">Altura (mm)<input inputMode="numeric" value={simH} onChange={e => setSimH(e.target.value.replace(/\D/g, ''))} className="mt-1 block w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">Folga do vão na largura (mm)<input inputMode="numeric" placeholder="0" value={folga.dL || ''} onChange={e => mudarFolga('dL', e.target.value)} className="mt-1 block w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">Folga do vão na altura (mm)<input inputMode="numeric" placeholder="0" value={folga.dH || ''} onChange={e => mudarFolga('dH', e.target.value)} className="mt-1 block w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          {modulos && <label className="text-xs font-semibold text-slate-600">Módulos<select value={modulosDe(detalhe.componentes, simOpcoes)} onChange={e => setSimOpcoes(new Set([...simOpcoes].filter(o => !o.startsWith('modulos:')).concat(opcaoModulos(Number(e.target.value)))))} className="mt-1 block min-h-[40px] w-24 rounded-lg border border-slate-300 px-2 py-2 text-sm">
            {modulos.vistos.map(m => <option key={m} value={m}>{m}</option>)}
          </select></label>}
          {informada && <label className="text-xs font-semibold text-slate-600">{informada.nome || informada.codigo} (mm)<input inputMode="numeric" placeholder="calcular" value={valorInformado} onChange={e => { const v = Number(e.target.value.replace(/\D/g, '')); setSimOpcoes(new Set([...simOpcoes].filter(o => !o.startsWith('informada:')).concat(v > 0 ? [opcaoInformada(informada.chave, v)] : []))) }} className="mt-1 block w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>}
          {escolhas.map(c => <label key={c.chave} className="text-xs font-semibold text-slate-600">{c.nome || c.codigo} (mm)<select value={medidaEscolhida(c, simOpcoes)} onChange={e => setSimOpcoes(new Set([...simOpcoes].filter(o => !c.regra.escolhas!.vistos.some(v => o === opcaoMedida(c.chave, v))).concat(opcaoMedida(c.chave, Number(e.target.value)))))} className="mt-1 block min-h-[40px] w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm">
            {c.regra.escolhas!.vistos.map(v => <option key={v} value={v}>{String(v).replace('.', ',')}</option>)}
          </select></label>)}
          <label className="text-xs font-semibold text-slate-600">Quantidade<input inputMode="numeric" value={simQtd} onChange={e => setSimQtd(e.target.value.replace(/\D/g, ''))} className="mt-1 block w-20 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">Perda por corte (mm)<input inputMode="decimal" value={simPerda} onChange={e => setSimPerda(e.target.value.replace(/[^0-9,.]/g, ''))} className="mt-1 block w-24 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          <label className="text-xs font-semibold text-slate-600">Sobra aproveitável a partir de (mm)<input inputMode="numeric" value={simSobra} onChange={e => setSimSobra(e.target.value.replace(/\D/g, ''))} className="mt-1 block w-28 rounded-lg border border-slate-300 px-2 py-2 text-sm" /></label>
          <button type="button" onClick={() => void simular()} className="min-h-[40px] rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white">Calcular</button>
        </div>
        {opcoes.length > 0 && <fieldset className="flex flex-wrap gap-3 text-sm"><legend className="mb-1 text-xs font-semibold text-slate-600">Opções</legend>
          {opcoes.map(o => <label key={o.chave} className="inline-flex items-center gap-1.5"><input type="checkbox" checked={simOpcoes.has(o.chave)} onChange={e => { const s = new Set(simOpcoes); if (e.target.checked) s.add(o.chave); else s.delete(o.chave); setSimOpcoes(s) }} /> {o.regra.opcaoNome || o.codigo}</label>)}
        </fieldset>}
        {simulacao && <ul className="divide-y text-sm">
          {simulacao.map(l => <li key={l.chave} className="flex items-center gap-2 py-1.5">
            <Imagem codigo={l.codigo} produtos={detalhe.produtos} />
            <span className="min-w-0 flex-1"><b>{l.codigo}</b> {l.nome}{l.posicao && <span className="text-slate-500"> · {l.posicao} {l.corte}</span>}</span>
            <span className="shrink-0 font-semibold">{l.categoria === 'perfil' ? `${n(l.quantidade)} × ${n(l.medida)} mm` : l.categoria === 'vidro' ? `${n(l.quantidade)} × ${n(l.largura)} × ${n(l.altura)} mm` : n(l.quantidade)}</span>
          </li>)}
        </ul>}
        {plano && <div className="space-y-2 border-t pt-3">
          <h3 className="text-sm font-bold text-slate-800">Plano de corte · {plano.barrasNovas} barras · aproveitamento {plano.aproveitamento === null ? '—' : String(plano.aproveitamento).replace('.', ',') + '%'}</h3>
          {plano.barraPendente.length > 0 && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Tamanho de barra não cadastrado para {plano.barraPendente.join(', ')}: calculado com 6.000 mm. Conferir no cadastro do produto.</p>}
          {plano.pendencias.length > 0 && <p className="rounded-lg bg-red-50 p-2 text-xs text-red-800">{plano.pendencias.join(' · ')}</p>}
          <p className="text-xs text-slate-600">Compra: {plano.compra.map(c => `${c.quantidade} × ${c.codigo} (${c.comprimento_barra_mm} mm)`).join(' · ') || '—'}</p>
          <ul className="space-y-1.5">
            {plano.barras.map((b, i) => <li key={i} className="text-xs">
              <div className="flex justify-between gap-2"><b>{b.codigo}</b><span className="text-slate-500">sobra {b.sobra_mm} mm{b.reaproveitavel ? ' (aproveitável)' : ''}</span></div>
              <div className="mt-0.5 flex h-6 overflow-hidden rounded border border-slate-300 bg-slate-100" role="img" aria-label={`Barra ${b.codigo} de ${b.comprimento_mm} mm: cortes ${b.cortes.join(', ')} mm, sobra ${b.sobra_mm} mm`}>
                {b.cortes.map((c, j) => <span key={j} style={{ width: `${(100 * c) / b.comprimento_mm}%` }} className="flex items-center justify-center overflow-hidden border-r border-white bg-blue-500 text-[10px] font-semibold text-white">{c}</span>)}
              </div>
            </li>)}
          </ul>
        </div>}
      </div>}
    </section>}
  </main>
}
