'use client'
// Tudo do fechamento numa tela só: margem, sobra, venda e o que sai na proposta.
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { ArrowLeft, Copy, FileText, Loader2, MoreVertical, Printer, Trash2 } from 'lucide-react'
import CalcularNovamente from '@/components/orcamento/CalcularNovamente'
import DadosProposta from '@/components/orcamento/DadosProposta'
import FluxoPrecificacaoEtapas from '@/components/orcamento/FluxoPrecificacaoEtapas'
import TipologiaMiniatura from '@/components/orcamento/TipologiaMiniatura'
import { carregarPrecificacaoOrcamento, duplicarItemOrcamento, excluirItemOrcamento, podeValidarPreco, salvarPoliticaGeral, salvarPoliticaItem, type PrecificacaoOrcamento } from '@/lib/orcamentoPrecificacao'
import VersoesOrcamento from '@/components/orcamento/VersoesOrcamento'
import { dadosDoItem, margemParaVenda, numeroDaVersao, orcamentoTravado } from '@/lib/orcamentoProposta'
import { carregarContextoProposta, type ContextoProposta } from '@/lib/orcamentoPropostaDados'

const money = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pct = (v: unknown) => `${Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`
const numero = (v: string) => { const s = v.trim(); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0 }
const entrada = 'min-h-11 w-28 rounded-lg border border-slate-300 px-2 text-right text-sm disabled:bg-slate-100'

function Numero({ valor, rotulo, desativado, aoSalvar, destaque }: { valor: number; rotulo: string; desativado: boolean; aoSalvar: (v: number) => void; destaque?: boolean }) {
  const inicial = valor.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: rotulo.startsWith('Venda') ? 2 : 0 }), [v, setV] = useState(inicial)
  useEffect(() => setV(inicial), [inicial])
  return <input aria-label={rotulo} inputMode="decimal" disabled={desativado} value={v} onChange={e => setV(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onBlur={() => { if (v !== inicial) aoSalvar(numero(v)) }} className={`${entrada} ${destaque ? 'border-blue-500 bg-blue-50 font-bold text-blue-900' : ''}`} />
}

export default function PrecificacaoFinalPage() {
  const id = String(useParams()?.id || ''), router = useRouter()
  const [dados, setDados] = useState<PrecificacaoOrcamento | null>(null), [contexto, setContexto] = useState<ContextoProposta | null>(null), [carregando, setCarregando] = useState(true), [vez, setVez] = useState(0)
  const [verCusto, setVerCusto] = useState(false), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(''), [marcados, setMarcados] = useState<string[]>([])

  async function carregar() {
    const d = await carregarPrecificacaoOrcamento(id), c = d ? await carregarContextoProposta(d.orcamento) : null
    setDados(d); setContexto(c); setVez(n => n + 1); setCarregando(false); return d
  }
  useEffect(() => { if (id) { void carregar().catch(() => setCarregando(false)); void podeValidarPreco().then(setVerCusto) } }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  const politicas = useMemo(() => new Map((dados?.politicas || []).map(p => [p.item_ref, p])), [dados?.politicas])

  if (carregando) return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500"><Loader2 className="animate-spin" /></div>
  if (!dados || !contexto) return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">Orçamento não encontrado.</div>
  const o = dados.orcamento, itens: any[] = Array.isArray(o.itens) ? o.itens : [], vendido = orcamentoTravado(o), parado = ocupado || vendido
  const voltar = <Link href={`/orcamento/${id}/precificacao?etapa=perfis`} className="mb-2 inline-flex min-h-11 items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Conferência de custos</Link>
  if (dados.pendencias.length) return <main className="min-h-screen bg-slate-50 p-4 md:p-7"><div className="mx-auto max-w-7xl space-y-5">{voltar}<h1 className="text-2xl font-bold">Precificação final</h1><FluxoPrecificacaoEtapas orcamentoId={id} atual="final" pendencias={dados.pendencias} /><CalcularNovamente dados={dados} aoCalcular={carregar} /><Link href={`/orcamento/${id}/precificacao?etapa=perfis`} className="inline-flex min-h-11 items-center rounded-xl bg-slate-900 px-4 text-sm font-bold text-white">Resolver custos</Link></div></main>

  const agir = async (f: () => Promise<{ ok: boolean; error?: string }>) => { setOcupado(true); setErro(''); try { const r = await f(); if (!r.ok) setErro(r.error || 'Não foi possível salvar.'); else await carregar() } catch { setErro('Não foi possível salvar. Tente de novo.') } finally { setOcupado(false) } }
  const linhas = itens.map((item, i) => {
    const d = dadosDoItem(item, i, o), p: any = politicas.get(d.ref) || {}, base = Number(p.custo_produtivo || 0) + Number(p.custo_extras || 0), sobra = Number(p.custo_sobra || 0)
    const cobra = p.sobra_herda_geral === false ? !!p.cobrar_sobra : !!o.cobrar_sobra_padrao, margem = Number(p.margem_herda_geral === false ? p.margem_pct : o.margem_padrao_pct || 0)
    return { item, d, p, base, sobra, cobra, margem, propria: p.margem_herda_geral === false, custo: base + (cobra ? sobra : 0), venda: Number(p.preco_venda || 0) }
  })
  const gerais = dados.componentes.filter(c => !c.item_ref), custoGeral = gerais.reduce((s, c) => s + Number(c.custo_total || 0), 0), vendaGeral = gerais.reduce((s, c) => s + Number(c.preco_venda || 0), 0)
  const custo = linhas.reduce((s, l) => s + l.custo, custoGeral), total = Number(o.valor_estimado || 0), desconto = Number(o.proposta?.desconto_aplicado || 0)
  const m2 = itens.reduce((s, i) => s + Number(i?.largura_mm || 0) * Number(i?.altura_mm || 0) / 1e6 * Math.max(1, Number(i?.quantidade || 1)), 0), venda = linhas.reduce((s, l) => s + l.venda, 0)
  const proposta = `/orcamento/${id}/imprimir${marcados.length && marcados.length < itens.length ? `?itens=${marcados.map(encodeURIComponent).join(',')}` : ''}`
  const caixa = (t: string, v: string, extra?: string) => <div className="rounded-2xl border bg-white p-4"><p className="text-xs text-slate-600">{t}</p><p className="mt-1 text-xl font-bold text-slate-900">{v}</p>{extra && <p className="text-xs text-slate-600">{extra}</p>}</div>

  return <main className="min-h-screen bg-slate-50 p-4 pb-28 md:p-7"><div className="mx-auto max-w-7xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div>{voltar}<h1 className="text-2xl font-bold text-slate-900">Precificação final</h1><p className="text-sm text-slate-600">Orçamento {numeroDaVersao(o)} · {o.cliente_nome}</p></div><div className="flex flex-wrap gap-2"><Link href={`/orcamento/${id}/materiais`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border bg-white px-3 text-sm font-semibold"><FileText size={16} /> Lista de materiais</Link><Link href={proposta} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"><Printer size={16} /> {marcados.length ? `Proposta com ${marcados.length} marcado(s)` : 'Abrir proposta'}</Link></div></header>
    <FluxoPrecificacaoEtapas orcamentoId={id} atual="final" pendencias={[]} />
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}<CalcularNovamente dados={dados} aoCalcular={carregar} /><VersoesOrcamento orcamento={o} verCusto={verCusto} />

    <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">{verCusto && caixa('Custo total', money(custo), 'com a sobra cobrada')}{caixa('Total do cliente', money(total), desconto > 0 ? `já com ${money(desconto)} de desconto` : undefined)}{verCusto && caixa('Lucro bruto', money(total - custo), `${pct(custo > 0 ? (total / custo - 1) * 100 : 0)} sobre o custo · ${pct(total > 0 ? (1 - custo / total) * 100 : 0)} da venda`)}{m2 > 0 && caixa('Preço por m²', money(venda / m2), `${m2.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} m²`)}</section>

    <section className="rounded-2xl border bg-white">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b p-4"><div><h2 className="font-bold text-slate-900">Tipologias</h2><p className="text-xs text-slate-600">Marque as que quer imprimir. Sem marcar nenhuma, saem todas.</p></div>
        <div className="flex flex-wrap items-center gap-4 text-sm"><label className="flex items-center gap-2 font-semibold">Margem geral (%)<Numero valor={Number(o.margem_padrao_pct || 0)} rotulo="Margem geral" desativado={parado} aoSalvar={v => void agir(() => salvarPoliticaGeral(id, v, !!o.cobrar_sobra_padrao))} /></label><label className="flex min-h-11 items-center gap-2"><input type="checkbox" disabled={parado} checked={!!o.cobrar_sobra_padrao} onChange={e => void agir(() => salvarPoliticaGeral(id, Number(o.margem_padrao_pct || 0), e.target.checked, true))} /> Cobrar a sobra</label>{o.margem_padrao_origem === 'cidade' && <span className="text-xs text-slate-600">margem da cidade da obra</span>}</div></div>
      <label className="flex min-h-11 items-center gap-2 border-b px-4 text-sm"><input type="checkbox" checked={marcados.length === itens.length && itens.length > 0} onChange={e => setMarcados(e.target.checked ? linhas.map(l => l.d.ref) : [])} /> Selecionar todas</label>
      <ul className="divide-y">{linhas.map((l, i) => <li key={l.d.ref} className="grid gap-3 p-4 lg:grid-cols-[auto_112px_minmax(0,1fr)_auto_auto] lg:items-center">
        <input type="checkbox" aria-label={`Marcar item ${i + 1}`} className="h-5 w-5" checked={marcados.includes(l.d.ref)} onChange={e => setMarcados(m => e.target.checked ? [...m, l.d.ref] : m.filter(x => x !== l.d.ref))} />
        <div className="h-24 w-28 overflow-hidden rounded-lg border"><TipologiaMiniatura nome={`${l.d.nome} ${l.item?.configuracao_nome || ''}`} detalhes={{ folhas: l.item?.folhas || '', largura: String(l.item?.largura_mm || ''), altura: String(l.item?.altura_mm || ''), variaveis: l.item?.variaveis || {} }} /></div>
        <div className="min-w-0"><p className="font-bold text-slate-900">Item {i + 1} · {l.d.nome}{l.d.quantidade > 1 ? ` · ${l.d.quantidade} un.` : ''}</p>{l.d.descricao && <p className="text-xs text-slate-700">{l.d.descricao}</p>}<p className="mt-1 text-xs text-slate-600">{l.d.campos.map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>{l.d.observacao && <p className="mt-1 border-l-4 border-emerald-600 pl-2 text-xs">{l.d.observacao}</p>}</div>
        <div className="flex flex-wrap items-end gap-3 text-xs text-slate-600">
          {verCusto && <Link href={`/orcamento/${id}/precificacao?etapa=perfis&itemRef=${encodeURIComponent(l.d.ref)}`} className="min-h-11 rounded-lg px-1 hover:bg-slate-50">Custo<b className="mt-1 block text-sm text-slate-900 underline decoration-dotted">{money(l.custo)}</b></Link>}
          {l.sobra > 0 && <label className="flex min-h-11 flex-col">Sobra{verCusto ? ` ${money(l.sobra)}` : ''}<span className="mt-1 flex items-center gap-1 text-sm text-slate-900"><input type="checkbox" disabled={parado} checked={l.cobra} onChange={e => void agir(() => salvarPoliticaItem(id, l.d.ref, { sobra_herda_geral: false, cobrar_sobra: e.target.checked }))} /> Cobrar</span></label>}
          <label>Margem (%)<br /><Numero valor={l.margem} rotulo={`Margem do item ${i + 1}`} desativado={parado} destaque={l.propria} aoSalvar={v => void agir(() => salvarPoliticaItem(id, l.d.ref, { margem_herda_geral: false, margem_pct: v }))} /></label>
          <label>Venda (R$)<br /><Numero valor={l.venda} rotulo={`Venda do item ${i + 1}`} desativado={parado || l.base <= 0} destaque={l.propria} aoSalvar={v => { const m = margemParaVenda(v, l.base, l.cobra ? l.sobra : 0); if (m === null) { setErro('Esse valor de venda fica abaixo do custo.'); setVez(n => n + 1); return } void agir(() => salvarPoliticaItem(id, l.d.ref, { margem_herda_geral: false, margem_pct: m })) }} /></label>
          {l.propria && !vendido && <button type="button" disabled={ocupado} onClick={() => void agir(() => salvarPoliticaItem(id, l.d.ref, { margem_herda_geral: true }))} className="min-h-11 text-xs font-semibold text-blue-800 underline">Voltar à geral</button>}
        </div>
        <details className="relative justify-self-end"><summary aria-label={`Opções do item ${i + 1}`} title="Opções" className="grid h-11 w-11 cursor-pointer list-none place-items-center rounded-xl hover:bg-slate-100"><MoreVertical size={18} /></summary><div className="absolute right-0 z-20 w-60 rounded-xl border bg-white p-1 text-sm shadow-xl [&>*]:flex [&>*]:min-h-11 [&>*]:w-full [&>*]:items-center [&>*]:gap-2 [&>*]:rounded-lg [&>*]:px-3 [&>*]:text-left hover:[&>*]:bg-slate-50">
          <a href="#dados-proposta">Descrição e observação</a>
          {!vendido && <Link href={`/orcamento/${id}/sob-medida?item=${encodeURIComponent(l.d.ref)}`}>Medida, tipologia e variáveis</Link>}
          {(['perfis', 'acessorios', 'vidros'] as const).map(e => <Link key={e} href={`/orcamento/${id}/precificacao?etapa=${e}&itemRef=${encodeURIComponent(l.d.ref)}`}>{{ perfis: 'Perfis', acessorios: 'Acessórios', vidros: 'Vidro' }[e]}</Link>)}
          {!vendido && <button type="button" disabled={ocupado} onClick={() => void agir(() => duplicarItemOrcamento(id, l.d.ref))}><Copy size={15} /> Duplicar</button>}
          {!vendido && itens.length > 1 && <button type="button" disabled={ocupado} className="text-red-700" onClick={() => { if (window.confirm(`Tirar o item ${i + 1} (${l.d.nome}) deste orçamento?`)) void agir(() => excluirItemOrcamento(id, l.d.ref)) }}><Trash2 size={15} /> Excluir</button>}
        </div></details>
      </li>)}</ul>
      {gerais.length > 0 && <p className="flex justify-between border-t bg-slate-50 px-4 py-3 text-sm"><span>Serviços e avulsos do orçamento{verCusto ? ` (custo ${money(custoGeral)})` : ''}</span><b>{money(vendaGeral)}</b></p>}
    </section>

    <div id="dados-proposta" className="scroll-mt-4"><DadosProposta key={vez} orcamento={o} politicas={dados.politicas} componentes={dados.componentes} contexto={contexto} aoSalvar={async () => { await carregar() }} /></div>

    <section className="sticky bottom-3 z-10 mr-16 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white/95 p-3 shadow-lg backdrop-blur"><span className="text-sm">Total do cliente <b className="text-lg text-emerald-800">{money(total)}</b></span><button type="button" onClick={() => router.push(proposta)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"><Printer size={16} /> Continuar: proposta</button></section>
  </div></main>
}
