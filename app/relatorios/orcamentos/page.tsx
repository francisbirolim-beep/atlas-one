'use client'
// Resultado dos orçamentos: custo, venda, desconto e margem. Só para quem valida preço.
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Download, Loader2, Printer } from 'lucide-react'
import { autorizarExportacaoRelatorio, useRelatoriosAcesso } from '@/components/relatorios/RelatoriosAcesso'
import SoDocumentoNaImpressao from '@/components/orcamento/SoDocumentoNaImpressao'
import { podeValidarPreco } from '@/lib/orcamentoPrecificacao'
import { numeroDaVersao } from '@/lib/orcamentoProposta'
import { resumoOrcamentos, type LinhaResultado } from '@/lib/resultadoOrcamentos'
import { baixarCsv } from '@/lib/relatorios'
import { supabase } from '@/lib/supabase'

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }), pct = (v: number | null) => v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
const dia = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
const SITUACAO: Record<string, string> = { rascunho: 'Em aberto', enviado: 'Enviado', vendido: 'Vendido', convertido: 'Vendido', aprovado: 'Vendido', recusado: 'Perdido' }

export default function ResultadoOrcamentosPage() {
  const acesso = useRelatoriosAcesso(), hoje = dia(new Date()), [de, setDe] = useState(hoje.slice(0, 8) + '01'), [ate, setAte] = useState(hoje), [situacao, setSituacao] = useState('todos'), [vendedor, setVendedor] = useState('')
  const [pode, setPode] = useState<boolean | null>(null), [linhas, setLinhas] = useState<LinhaResultado[] | null>(null), [erro, setErro] = useState('')
  useEffect(() => { void podeValidarPreco().then(v => setPode(v && acesso.comercial.consultar)) }, [acesso])
  useEffect(() => {
    if (!pode || !de || !ate) return
    let vivo = true; setLinhas(null); setErro('')
    void (async () => {
      const { data: us } = await supabase.from('usuarios').select('id,nome'), nomes = new Map((us || []).map(u => [u.id, u.nome])), out: LinhaResultado[] = []
      for (let i = 0; ; i += 500) {
        const { data, error } = await supabase.from('orcamentos').select('id,numero,revisao_versao,created_at,cliente_nome,cidade,status,valor_estimado,custo_estimado,proposta,vendedor_id,criado_por_nome').eq('revisao_atual', true).gte('created_at', `${de}T00:00:00-03:00`).lte('created_at', `${ate}T23:59:59-03:00`).order('created_at', { ascending: false }).order('id').range(i, i + 499)
        if (error) throw error
        for (const o of (data || []) as any[]) out.push({ id: o.id, numero: numeroDaVersao(o), data: o.created_at, cliente: o.cliente_nome || '', cidade: o.cidade || '', situacao: SITUACAO[o.status] || o.status || '', vendedor: nomes.get(o.vendedor_id) || o.criado_por_nome || 'Sem vendedor', venda: Number(o.valor_estimado || 0), custo: Number(o.custo_estimado || 0), desconto: Number(o.proposta?.desconto_aplicado || 0) })
        if ((data || []).length < 500) break
      }
      if (vivo) setLinhas(out)
    })().catch(() => { if (vivo) { setErro('Não foi possível carregar os orçamentos.'); setLinhas([]) } })
    return () => { vivo = false }
  }, [pode, de, ate])
  const vendedores = useMemo(() => [...new Set((linhas || []).map(l => l.vendedor))].sort(), [linhas]), filtradas = useMemo(() => (linhas || []).filter(l => (situacao === 'todos' || l.situacao === situacao) && (!vendedor || l.vendedor === vendedor)), [linhas, situacao, vendedor]), t = resumoOrcamentos(filtradas)
  if (pode === null) return <main className="p-6"><Loader2 className="animate-spin" /></main>
  if (!pode) return <main className="p-6"><p role="alert">Este relatório mostra custo e margem. Só quem valida preços pode abrir.</p></main>
  async function exportar() {
    try { await autorizarExportacaoRelatorio('comercial'); const n = (v: number | null) => v === null ? '' : v.toFixed(2).replace('.', ','); baixarCsv(`resultado-orcamentos-${de}-a-${ate}.csv`, [['Orçamento', 'Data', 'Cliente', 'Cidade', 'Vendedor', 'Situação', 'Custo', 'Desconto', 'Venda', 'Lucro bruto', 'Sobre o custo (%)', 'Da venda (%)'], ...filtradas.map(l => { const r = resumoOrcamentos([l]); return [l.numero, new Date(l.data).toLocaleDateString('pt-BR'), l.cliente, l.cidade, l.vendedor, l.situacao, l.custo > 0 ? n(l.custo) : '', n(l.desconto), n(l.venda), l.custo > 0 ? n(r.lucro) : '', n(r.sobreCusto), n(r.daVenda)] })]) } catch (e) { setErro(e instanceof Error ? e.message : 'Exportação não autorizada.') }
  }
  const campo = 'mt-1 block min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-base', kpi = (n: string, v: string, o?: string) => <div className="rounded-xl border bg-white p-3"><p className="text-xs text-slate-600">{n}</p><b className="text-lg">{v}</b>{o && <p className="text-xs text-slate-600">{o}</p>}</div>
  return <main className="mx-auto max-w-7xl space-y-4 p-4 pb-28 md:p-7"><SoDocumentoNaImpressao paisagem />
    <header><Link href="/relatorios" className="inline-flex min-h-11 items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Relatórios</Link><h1 className="text-2xl font-bold">Resultado dos orçamentos</h1></header>
    <section className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4 text-sm font-semibold"><label>De<input type="date" value={de} onChange={e => setDe(e.target.value)} className={campo} /></label><label>Até<input type="date" value={ate} onChange={e => setAte(e.target.value)} className={campo} /></label><label>Situação<select value={situacao} onChange={e => setSituacao(e.target.value)} className={campo}><option value="todos">Todas</option>{[...new Set(Object.values(SITUACAO))].map(s => <option key={s}>{s}</option>)}</select></label><label>Vendedor<select value={vendedor} onChange={e => setVendedor(e.target.value)} className={campo}><option value="">Todos</option>{vendedores.map(v => <option key={v}>{v}</option>)}</select></label><button type="button" onClick={() => window.print()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4"><Printer size={16} /> Imprimir</button>{acesso.comercial.exportar && <button type="button" onClick={() => void exportar()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border px-4"><Download size={16} /> Planilha</button>}</section>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {!linhas ? <Loader2 className="animate-spin" /> : <div className="documento-impresso space-y-4"><h2 className="hidden font-bold print:block">Resultado dos orçamentos, {de.split('-').reverse().join('/')} a {ate.split('-').reverse().join('/')}</h2><section className="grid grid-cols-2 gap-3 lg:grid-cols-5">{kpi('Orçamentos', String(filtradas.length), t.semCusto ? `${t.semCusto} sem custo calculado` : undefined)}{kpi('Total de venda', money(t.venda))}{kpi('Descontos dados', money(t.desconto))}{kpi('Lucro bruto', money(t.lucro), 'só dos que têm custo')}{kpi('Margem', pct(t.sobreCusto), `sobre o custo · ${pct(t.daVenda)} da venda`)}</section>
      <div className="overflow-x-auto rounded-2xl border bg-white"><table className="w-full min-w-[900px] text-sm print:min-w-0 print:text-[9pt]"><thead className="bg-slate-50 text-left text-xs"><tr>{['Orçamento', 'Data', 'Cliente', 'Vendedor', 'Situação', 'Custo', 'Desconto', 'Venda', 'Lucro', 'Sobre o custo'].map((h, i) => <th key={h} className={`p-2.5 ${i > 4 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead><tbody className="divide-y">{filtradas.map(l => { const r = resumoOrcamentos([l]), sem = !(l.custo > 0); return <tr key={l.id} className="break-inside-avoid"><td className="p-2.5"><Link href={`/orcamento/${l.id}/precificacao-final`} className="font-bold underline">{l.numero}</Link></td><td className="p-2.5">{new Date(l.data).toLocaleDateString('pt-BR')}</td><td className="p-2.5">{l.cliente}</td><td className="p-2.5">{l.vendedor}</td><td className="p-2.5">{l.situacao}</td><td className="p-2.5 text-right">{sem ? 'Sem custo' : money(l.custo)}</td><td className="p-2.5 text-right">{l.desconto > 0 ? money(l.desconto) : '—'}</td><td className="p-2.5 text-right font-semibold">{money(l.venda)}</td><td className={`p-2.5 text-right ${!sem && r.lucro < 0 ? 'font-bold text-red-800' : ''}`}>{sem ? '—' : money(r.lucro)}</td><td className="p-2.5 text-right">{pct(r.sobreCusto)}</td></tr> })}{!filtradas.length && <tr><td colSpan={10} className="p-8 text-center text-slate-600">Nenhum orçamento neste período.</td></tr>}</tbody></table></div><p className="text-xs text-slate-600">Venda já com desconto. Lucro bruto é a venda menos o custo calculado no orçamento, antes de impostos, comissão e despesas da empresa.</p></div>}
  </main>
}
