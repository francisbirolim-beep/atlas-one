'use client'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, FileSpreadsheet, FileText, Printer, RefreshCw, Search } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import {
  GRUPOS_RELATORIOS, RELATORIOS_FINANCEIRO, definicaoRelatorio, fluxoPorDia, formatarCelula,
  type ColunaRelatorio, type ResultadoRelatorio,
} from '@/lib/relatoriosFinanceiro'
import { baixarArquivo, gerarPdf, gerarXlsx, imprimirRelatorio, nomeArquivo, type MetaExportacao } from '@/lib/exportarRelatorio'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function periodoPreset(p: string): { inicio: string; fim: string } {
  const h = new Date()
  const y = h.getFullYear(), m = h.getMonth()
  if (p === 'mes_passado') return { inicio: iso(new Date(y, m - 1, 1)), fim: iso(new Date(y, m, 0)) }
  if (p === 'proximos30') return { inicio: iso(h), fim: iso(new Date(y, m, h.getDate() + 30)) }
  if (p === 'ano') return { inicio: `${y}-01-01`, fim: `${y}-12-31` }
  if (p === 'ultimos12') return { inicio: iso(new Date(y, m - 11, 1)), fim: iso(new Date(y, m + 1, 0)) }
  return { inicio: iso(new Date(y, m, 1)), fim: iso(new Date(y, m + 1, 0)) }
}
const PRESETS = [
  { valor: 'mes', rotulo: 'Este mês' }, { valor: 'mes_passado', rotulo: 'Mês passado' }, { valor: 'proximos30', rotulo: 'Próximos 30 dias' },
  { valor: 'ano', rotulo: 'Este ano' }, { valor: 'ultimos12', rotulo: 'Últimos 12 meses' }, { valor: 'personalizado', rotulo: 'Escolher datas' },
]

export default function RelatoriosFinanceiroPage() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Carregando relatórios...</p>}><Conteudo /></Suspense>
}

function Conteudo() {
  const busca = useSearchParams()
  const router = useRouter()
  const id = busca.get('r') || ''
  const def = definicaoRelatorio(id)
  if (!def) return <Catalogo />
  return <Relatorio key={def.id} id={def.id} voltar={() => router.push('/financeiro/relatorios')} />
}

function Catalogo() {
  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header>
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Financeiro</div>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-950">Relatórios do Financeiro</h1>
          <p className="mt-1 text-sm text-slate-600">Escolha o relatório, o período e a situação. Todos podem ser impressos, salvos em PDF ou baixados em Excel.</p>
        </header>
        {GRUPOS_RELATORIOS.map(g => (
          <section key={g} className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">{g}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {RELATORIOS_FINANCEIRO.filter(r => r.grupo === g).map(r => (
                <Link key={r.id} href={`/financeiro/relatorios?r=${r.id}`} className="flex min-h-[96px] flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-blue-400 hover:shadow">
                  <span className="flex items-center gap-2 font-bold text-slate-900"><FileText size={16} className="text-blue-700" />{r.nome}</span>
                  <span className="mt-1 text-sm text-slate-600">{r.descricao}</span>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </main>
  )
}

function Relatorio({ id, voltar }: { id: string; voltar: () => void }) {
  const def = definicaoRelatorio(id)!
  const [preset, setPreset] = useState(id === 'receber' || id === 'pagar' || id === 'cheques' ? 'proximos30' : 'mes')
  const [inicio, setInicio] = useState(periodoPreset(preset).inicio)
  const [fim, setFim] = useState(periodoPreset(preset).fim)
  const [status, setStatus] = useState(def.status[0].valor)
  const [texto, setTexto] = useState('')
  const [rel, setRel] = useState<ResultadoRelatorio | null>(null)
  const [meta, setMeta] = useState<MetaExportacao>({})
  const [carregando, setCarregando] = useState(false)
  const [exportando, setExportando] = useState('')
  const [erro, setErro] = useState('')
  const [ordem, setOrdem] = useState<{ col: string; asc: boolean } | null>(null)

  function escolherPreset(p: string) {
    setPreset(p)
    if (p !== 'personalizado') { const x = periodoPreset(p); setInicio(x.inicio); setFim(x.fim) }
  }

  const gerar = useCallback(async () => {
    if (!inicio || !fim || inicio > fim) { setErro('Escolha um período válido.'); return }
    setCarregando(true); setErro('')
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const h = { Authorization: `Bearer ${token}` }
      if (id === 'fluxo') {
        const r = await fetch(`/api/financeiro/fluxo-caixa?inicio=${inicio}&fim=${fim}`, { headers: h, cache: 'no-store' })
        const j = await r.json()
        if (!r.ok) throw new Error(j.error || 'Não foi possível gerar o fluxo.')
        const movs = (j.movimentos || []).filter((m: any) => !texto.trim() || [m.descricao, m.categoria, m.origem].join(' ').toLowerCase().includes(texto.trim().toLowerCase()))
        const linhas = fluxoPorDia(movs, status)
        const colunas: ColunaRelatorio[] = [
          { id: 'data', rotulo: 'Dia', tipo: 'data', largura: 10 }, { id: 'movimentos', rotulo: 'Movimentos', tipo: 'numero', largura: 8 },
          { id: 'entradas', rotulo: 'Entradas', tipo: 'moeda', largura: 14 }, { id: 'saidas', rotulo: 'Saídas', tipo: 'moeda', largura: 14 },
          { id: 'saldo_dia', rotulo: 'Saldo do dia', tipo: 'moeda', largura: 14 }, { id: 'acumulado', rotulo: 'Acumulado no período', tipo: 'moeda', largura: 14 },
        ]
        const ent = linhas.reduce((s, l) => s + l.entradas, 0), sai = linhas.reduce((s, l) => s + l.saidas, 0)
        const r2 = (v: number) => Math.round(v * 100) / 100
        setRel({
          titulo: 'Fluxo de caixa por dia',
          subtitulo: `${def.baseData}: ${inicio.split('-').reverse().join('/')} a ${fim.split('-').reverse().join('/')} · ${def.status.find(s => s.valor === status)?.rotulo}`,
          colunas, linhas, totais: { entradas: r2(ent), saidas: r2(sai), saldo_dia: r2(ent - sai) },
          resumo: [{ rotulo: 'Entradas', valor: r2(ent), tipo: 'moeda' }, { rotulo: 'Saídas', valor: r2(sai), tipo: 'moeda' }, { rotulo: 'Resultado do período', valor: r2(ent - sai), tipo: 'moeda' }, { rotulo: 'Dias com movimento', valor: linhas.length, tipo: 'numero' }],
          avisos: (j.avisos || []).slice(0, 3),
        })
        setMeta({ geradoEm: new Date().toISOString() })
      } else {
        const q = new URLSearchParams({ tipo: id, inicio, fim, status })
        if (texto.trim()) q.set('busca', texto.trim())
        const r = await fetch('/api/financeiro/relatorios?' + q.toString(), { headers: h, cache: 'no-store' })
        const j = await r.json()
        if (!r.ok) throw new Error(j.error || 'Não foi possível gerar o relatório.')
        setRel(j.relatorio); setMeta({ geradoEm: j.geradoEm, geradoPor: j.geradoPor })
      }
      setOrdem(null)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao gerar.'); setRel(null) }
    finally { setCarregando(false) }
  }, [id, inicio, fim, status, texto, def])

  useEffect(() => { void gerar() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const linhas = useMemo(() => {
    if (!rel || !ordem) return rel?.linhas || []
    const c = rel.colunas.find(x => x.id === ordem.col)
    return [...rel.linhas].sort((a, b) => {
      const va = a[ordem.col], vb = b[ordem.col]
      const r = c && (c.tipo === 'moeda' || c.tipo === 'numero') ? (Number(va) || 0) - (Number(vb) || 0) : String(va ?? '').localeCompare(String(vb ?? ''), 'pt-BR', { numeric: true })
      return ordem.asc ? r : -r
    })
  }, [rel, ordem])
  const exibido = rel ? { ...rel, linhas } : null

  async function exportar(tipo: 'pdf' | 'xlsx' | 'imprimir') {
    if (!exibido) return
    setExportando(tipo); setErro('')
    try {
      if (tipo === 'imprimir') imprimirRelatorio(exibido, meta)
      else if (tipo === 'pdf') baixarArquivo(await gerarPdf(exibido, meta), nomeArquivo(exibido.titulo, 'pdf'))
      else baixarArquivo(await gerarXlsx(exibido, meta), nomeArquivo(exibido.titulo, 'xlsx'))
    } catch { setErro('Não foi possível exportar. Tente de novo.') }
    finally { setExportando('') }
  }

  const campo = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm'
  const botao = 'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-40'
  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <button onClick={voltar} className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700"><ArrowLeft size={15} />Todos os relatórios</button>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-950">{def.nome}</h1>
            <p className="text-sm text-slate-600">{def.descricao}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => void exportar('imprimir')} disabled={!rel || !!exportando} className={botao + ' border bg-white text-slate-800'}><Printer size={16} />Imprimir</button>
            <button onClick={() => void exportar('pdf')} disabled={!rel || !!exportando} className={botao + ' bg-red-700 text-white'}><FileText size={16} />{exportando === 'pdf' ? 'Gerando...' : 'PDF'}</button>
            <button onClick={() => void exportar('xlsx')} disabled={!rel || !!exportando} className={botao + ' bg-emerald-700 text-white'}><FileSpreadsheet size={16} />{exportando === 'xlsx' ? 'Gerando...' : 'Excel'}</button>
          </div>
        </header>

        <section className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1.3fr_auto] lg:items-end">
          <label className="text-sm font-medium text-slate-700">Período<select value={preset} onChange={e => escolherPreset(e.target.value)} className={campo}>{PRESETS.map(p => <option key={p.valor} value={p.valor}>{p.rotulo}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">De<input type="date" value={inicio} onChange={e => { setInicio(e.target.value); setPreset('personalizado') }} className={campo} /></label>
          <label className="text-sm font-medium text-slate-700">Até<input type="date" value={fim} onChange={e => { setFim(e.target.value); setPreset('personalizado') }} className={campo} /></label>
          <label className="text-sm font-medium text-slate-700">Situação<select value={status} onChange={e => setStatus(e.target.value)} className={campo}>{def.status.map(s => <option key={s.valor} value={s.valor}>{s.rotulo}</option>)}</select></label>
          <label className="text-sm font-medium text-slate-700">Buscar<span className="relative block"><Search size={15} className="absolute left-3 top-1/2 mt-0.5 -translate-y-1/2 text-slate-400" /><input value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void gerar() }} placeholder="Nome, documento..." className={campo + ' pl-9'} /></span></label>
          <button onClick={() => void gerar()} disabled={carregando} className={botao + ' bg-blue-700 text-white sm:col-span-2 lg:col-span-1'}><RefreshCw size={16} className={carregando ? 'animate-spin' : ''} />{carregando ? 'Gerando...' : 'Gerar'}</button>
          <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-6">O período filtra por: {def.baseData}.</p>
        </section>

        {erro && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</div>}

        {exibido && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {exibido.resumo.map(r => <div key={r.rotulo} className="rounded-xl border bg-white p-3"><p className="text-xs font-semibold text-slate-500">{r.rotulo}</p><p className="mt-1 break-words text-lg font-bold tabular-nums text-slate-900">{formatarCelula(r.valor, r.tipo)}</p></div>)}
            </div>
            {exibido.avisos.map(a => <p key={a} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{a}</p>)}
            <section className="rounded-xl border bg-white">
              <p className="border-b px-4 py-2 text-xs text-slate-500">{exibido.subtitulo} · {exibido.linhas.length} linha(s). Toque no título da coluna para ordenar.</p>
              <div className="max-h-[70vh] overflow-auto">
                <table className="w-full min-w-[720px] text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-xs uppercase text-slate-600">
                    <tr>{exibido.colunas.map(c => {
                      const n = c.tipo === 'moeda' || c.tipo === 'numero'
                      return <th key={c.id} className={'whitespace-nowrap px-3 py-2 font-semibold ' + (n ? 'text-right' : 'text-left')}>
                        <button onClick={() => setOrdem(o => o?.col === c.id ? { col: c.id, asc: !o.asc } : { col: c.id, asc: !n })} className="uppercase">{c.rotulo}{ordem?.col === c.id ? (ordem.asc ? ' ▲' : ' ▼') : ''}</button>
                      </th>
                    })}</tr>
                  </thead>
                  <tbody>
                    {!exibido.linhas.length && <tr><td colSpan={exibido.colunas.length} className="px-3 py-8 text-center text-slate-500">Nenhum registro no período e filtros escolhidos.</td></tr>}
                    {exibido.linhas.map((l, i) => (
                      <tr key={i} className="border-t border-slate-100 odd:bg-white even:bg-slate-50/60">
                        {exibido.colunas.map(c => {
                          const n = c.tipo === 'moeda' || c.tipo === 'numero'
                          const v = l[c.id]
                          const cor = c.id === 'situacao' && v === 'Vencido' ? ' font-semibold text-red-700' : c.id === 'resultado' || c.id === 'saldo_dia' || c.id === 'acumulado' ? (Number(v) < 0 ? ' text-red-700' : '') : ''
                          return <td key={c.id} className={'px-3 py-2 ' + (n ? 'whitespace-nowrap text-right tabular-nums' : '') + cor}>{formatarCelula(v, c.tipo)}</td>
                        })}
                      </tr>
                    ))}
                  </tbody>
                  {exibido.linhas.length > 0 && Object.keys(exibido.totais).length > 0 && (
                    <tfoot className="sticky bottom-0 bg-slate-100 font-bold">
                      <tr>{exibido.colunas.map((c, i) => <td key={c.id} className={'whitespace-nowrap px-3 py-2 ' + (c.tipo === 'moeda' || c.tipo === 'numero' ? 'text-right tabular-nums' : '')}>{i === 0 ? 'Total' : exibido.totais[c.id] !== undefined ? formatarCelula(exibido.totais[c.id], 'moeda') : ''}</td>)}</tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>
          </>
        )}
        {!exibido && carregando && <p className="p-5 text-sm text-slate-500">Gerando relatório...</p>}
        <p className="text-xs text-slate-500"><Link href="/financeiro/relatorios" className="font-semibold text-blue-700">Ver todos os relatórios do Financeiro</Link></p>
      </div>
    </main>
  )
}
