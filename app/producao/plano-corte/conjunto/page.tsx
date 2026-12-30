'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Loader2, Printer } from 'lucide-react'
import DesenhoPerfil, { useDesenhosPerfis } from '@/components/DesenhoPerfil'
import { DesenhoBarras, nomeDoPerfil } from '@/components/orcamento/BarrasOrcamento'
import SoDocumentoNaImpressao from '@/components/orcamento/SoDocumentoNaImpressao'
import { juntarObras, type CorteDaObra } from '@/lib/corteConjunto'
import { regrasDoOrcamento } from '@/lib/orcamentoPrecificacao'
import { agruparBarras, type RegrasSobra } from '@/lib/orcamentoSobra'
import { supabase } from '@/lib/supabase'

type Obra = { orcamentoId: string; pacoteId: string; final: boolean; nome: string; numero: string; quando: string }
const um = (v: any) => Array.isArray(v) ? v[0] : v
async function todas<T>(f: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: unknown }>) { const out: T[] = []; for (let i = 0; ; i += 1000) { const { data, error } = await f(i, i + 999); if (error) throw error; out.push(...(data || [])); if ((data || []).length < 1000) return out } }

export default function CorteConjuntoPage() {
  const [obras, setObras] = useState<Obra[] | null>(null), [busca, setBusca] = useState(''), [marcadas, setMarcadas] = useState<string[]>([]), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState('')
  const [r, setR] = useState<{ plano: ReturnType<typeof juntarObras>; obras: Obra[]; produtos: Map<string, any> } | null>(null), [regras, setRegras] = useState<RegrasSobra | null>(null)
  useEffect(() => {
    void (async () => {
      const { data: v, error } = await supabase.from('vendas_obras').select('orcamento_id,confirmado_em,clientes(nome),obras(nome,status),orcamentos(numero)').eq('status', 'ativa').is('excluida_em', null).order('confirmado_em', { ascending: false }).limit(500)
      if (error) throw error
      const abertas = (v || []).filter((x: any) => !['concluida', 'cancelada', 'finalizada'].includes(String(um(x.obras)?.status))), ids = abertas.map((x: any) => x.orcamento_id), pac: any[] = []
      for (let i = 0; i < ids.length; i += 100) { const p = await supabase.from('pacotes_tecnicos').select('id,orcamento_id,origem,versao').in('orcamento_id', ids.slice(i, i + 100)).neq('status', 'substituido').order('versao', { ascending: false }); if (p.error) throw p.error; pac.push(...(p.data || [])) }
      // Vale a medida final quando já existe; antes dela, a do orçamento.
      setObras(abertas.flatMap((x: any) => { const meus = pac.filter(p => p.orcamento_id === x.orcamento_id), p = meus.find(q => q.origem === 'medicao_final') || meus[0]; return p ? [{ orcamentoId: x.orcamento_id, pacoteId: p.id, final: p.origem === 'medicao_final', nome: [um(x.clientes)?.nome, um(x.obras)?.nome].filter(Boolean).join(' · '), numero: String(um(x.orcamentos)?.numero || ''), quando: x.confirmado_em }] : [] }))
      setRegras(await regrasDoOrcamento({}))
    })().catch(() => { setErro('Não foi possível carregar as obras.'); setObras([]) })
  }, [])
  const lista = useMemo(() => { const b = busca.trim().toLowerCase(); return (obras || []).filter(o => !b || `${o.numero} ${o.nome}`.toLowerCase().includes(b)) }, [obras, busca])
  async function calcular() {
    if (!regras) return
    setOcupado(true); setErro(''); setR(null)
    try {
      const sel = (obras || []).filter(o => marcadas.includes(o.orcamentoId)), pacotes = sel.map(o => o.pacoteId), dono = new Map(sel.map(o => [o.pacoteId, o.orcamentoId]))
      const barras = await todas<any>((a, b) => supabase.from('pacote_tecnico_barras').select('id,pacote_id,produto_id,cor_ref,comprimento_inicial_mm').in('pacote_id', pacotes).order('id').range(a, b)), mapa = new Map(barras.map(b => [b.id, b]))
      const cortes = await todas<any>((a, b) => supabase.from('pacote_tecnico_cortes').select('id,barra_id,comprimento_mm,pacote_tecnico_barras!inner(pacote_id)').in('pacote_tecnico_barras.pacote_id', pacotes).order('id').range(a, b))
      const cs: CorteDaObra[] = cortes.flatMap(c => { const b = mapa.get(c.barra_id); return b ? [{ obra: dono.get(b.pacote_id)!, produto_id: b.produto_id, cor_ref: b.cor_ref, comprimento_mm: Number(c.comprimento_mm), barra_mm: Number(b.comprimento_inicial_mm) }] : [] })
      const vazias = sel.filter(o => !cs.some(c => c.obra === o.orcamentoId)); if (!cs.length) { setErro('As obras marcadas ainda não têm lista de corte.'); return }
      const ids = [...new Set(cs.map(c => c.produto_id))], produtos = new Map<string, any>(); for (let i = 0; i < ids.length; i += 100) for (const p of (await supabase.from('produtos').select('id,codigo,nome').in('id', ids.slice(i, i + 100))).data || []) produtos.set(p.id, p)
      setR({ plano: juntarObras(cs, regras), obras: sel, produtos }); if (vazias.length) setErro(`Sem lista de corte, ficaram de fora: ${vazias.map(o => o.numero || o.nome).join(', ')}.`)
    } catch { setErro('Não foi possível montar o corte. Tente de novo.') } finally { setOcupado(false) }
  }
  const desenho = useDesenhosPerfis(r?.plano.porPerfil.map(p => p.produtoId) || []), grupos = r ? agruparBarras(r.plano.barras, r.plano.cortes).sort((a, b) => String(r.produtos.get(a.produtoId)?.codigo).localeCompare(String(r.produtos.get(b.produtoId)?.codigo))) : []
  const nomeObra = (id: string | null) => { const o = r?.obras.find(x => x.orcamentoId === id); return o ? `${o.numero} ${o.nome}` : '' }, economia = r ? r.plano.separado - r.plano.junto : 0
  return <main className="mx-auto max-w-6xl space-y-4 p-4 pb-28 md:p-7">
    <header><Link href="/producao/plano-corte" className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Plano de corte</Link><h1 className="text-2xl font-bold">Corte juntando obras</h1><p className="text-sm text-slate-700">Marque as obras que vão para a serra juntas. O Atlas encaixa os cortes do mesmo perfil e da mesma cor e mostra quantas barras economiza.</p></header>
    {erro && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{erro}</p>}
    {!obras ? <Loader2 className="animate-spin" aria-label="Carregando" /> : <section className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap items-end justify-between gap-3"><label className="min-w-0 flex-1 basis-60 text-sm font-semibold">Procurar cliente, obra ou número<input type="search" value={busca} onChange={e => setBusca(e.target.value)} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base" /></label><button type="button" disabled={ocupado || marcadas.length < 2} onClick={() => void calcular()} className="min-h-11 rounded-xl bg-blue-900 px-5 text-sm font-bold text-white disabled:opacity-50">{ocupado ? 'Encaixando…' : marcadas.length < 2 ? 'Marque 2 obras ou mais' : `Juntar ${marcadas.length} obras`}</button></div>
      <ul className="mt-3 max-h-80 divide-y overflow-y-auto border-y">{lista.map(o => <li key={o.orcamentoId}><label className="flex min-h-12 items-center gap-3 py-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={marcadas.includes(o.orcamentoId)} onChange={e => setMarcadas(m => e.target.checked ? [...m, o.orcamentoId] : m.filter(x => x !== o.orcamentoId))} /><span className="min-w-0"><b>{o.numero}</b> · {o.nome}<span className={`block text-xs ${o.final ? 'text-emerald-800' : 'text-amber-800'}`}>{o.final ? 'Medida final' : 'Ainda na medida do orçamento'}</span></span></label></li>)}{!lista.length && <li className="py-6 text-center text-sm text-slate-600">Nenhuma obra vendida em aberto com lista de materiais.</li>}</ul></section>}
    {r && <><SoDocumentoNaImpressao paisagem /><div className="documento-impresso space-y-4"><section className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">{economia > 0 ? `Economiza ${economia} ${economia === 1 ? 'barra' : 'barras'}` : 'Juntar não economiza barra nestas obras'}</h2><p className="text-sm text-slate-700">Separadas: {r.plano.separado} barras. Juntas: {r.plano.junto} barras.</p><p className="text-xs text-slate-600">{r.obras.map(o => `${o.numero} ${o.nome}`).join(' | ')}</p></div><button type="button" onClick={() => window.print()} className="nao-imprimir inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white"><Printer size={16} /> Imprimir</button></div>{r.obras.some(o => !o.final) && <p className="mt-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-950">Tem obra ainda na medida do orçamento. Use só como previsão de compra; não corte antes da medida final.</p>}{r.plano.pendencias.length > 0 && <p className="mt-2 text-sm text-red-800">{r.plano.pendencias.length} corte(s) não couberam na barra cadastrada.</p>}</section>
      {grupos.map(g => { const p = r.produtos.get(g.produtoId), c = r.plano.porPerfil.find(x => x.produtoId === g.produtoId && x.cor === g.cor); return <section key={g.chave} className="rounded-xl border bg-white p-3"><div className="mb-2 flex items-center gap-3"><DesenhoPerfil url={desenho(g.produtoId)} nome={nomeDoPerfil(p)} tamanho="h-16 w-16" /><div><h3 className="font-bold">{nomeDoPerfil(p)} · {g.cor || 'sem cor'}</h3><p className="text-sm">{g.barras} {g.barras === 1 ? 'barra' : 'barras'}{c && c.separado > c.junto ? `, em vez de ${c.separado}` : ''}</p></div></div><DesenhoBarras grupo={g} nomeItem={nomeObra} mostrarDono /></section> })}</div></>}
  </main>
}
