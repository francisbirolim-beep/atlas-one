'use client'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, Camera, CheckCircle2, FileText, Landmark, RefreshCw, Undo2, X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import { enviarFotoCheque } from '@/lib/comprimirFoto'
import { rotuloSituacao } from '@/lib/financeiroCheques'

type Item = {
  id: string; tipo: 'cheque' | 'boleto'; cliente_id: string; cliente_nome: string; banco: string | null; agencia: string | null; conta: string | null
  numero: string | null; emitente_nome: string | null; emitente_documento: string | null; valor: number; data_recebido: string; data_emissao: string | null
  data_bom_para: string; status: string; data_deposito: string | null; data_compensacao: string | null; data_devolucao: string | null
  motivo_status: string | null; observacoes: string | null; criado_por_nome: string | null; aviso: 'depositar' | 'conferir' | null
  parcelas: { documento: string; valor: number }[]; foto_frente_path: string | null; foto_frente_url: string | null; foto_verso_url: string | null
}
type Filtro = 'avisos' | 'pendentes' | 'compensado' | 'devolvido' | 'todos'
type NovoStatus = 'depositado' | 'compensado' | 'devolvido' | 'cancelado' | 'em_aberto'

const moeda = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (v?: string | null) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—')
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'avisos', rotulo: 'Precisa de ação' },
  { valor: 'pendentes', rotulo: 'Em aberto' },
  { valor: 'compensado', rotulo: 'Compensados' },
  { valor: 'devolvido', rotulo: 'Devolvidos' },
  { valor: 'todos', rotulo: 'Todos' },
]
const COR: Record<string, string> = {
  em_aberto: 'bg-amber-100 text-amber-800', depositado: 'bg-blue-100 text-blue-800', compensado: 'bg-emerald-100 text-emerald-800',
  devolvido: 'bg-red-100 text-red-700', cancelado: 'bg-slate-100 text-slate-500',
}
function tituloAcao(tipo: string, s: NovoStatus) {
  if (s === 'compensado') return tipo === 'boleto' ? 'Boleto pago (caiu na conta)' : 'Cheque compensado (caiu na conta)'
  return ({ depositado: 'Marcar como depositado', devolvido: 'Cheque devolvido', cancelado: 'Cancelar boleto', em_aberto: 'Voltar para em aberto' } as Record<string, string>)[s]
}

export default function ChequesPage() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Carregando...</p>}><Conteudo /></Suspense>
}

function Conteudo() {
  const busca = useSearchParams()
  const clienteId = busca.get('clienteId') || ''
  const [filtro, setFiltro] = useState<Filtro>(clienteId ? 'pendentes' : 'avisos')
  const [tipo, setTipo] = useState<'' | 'cheque' | 'boleto'>('')
  const [itens, setItens] = useState<Item[]>([])
  const [pendentesTodos, setPendentesTodos] = useState<Item[]>([])
  const [hoje, setHoje] = useState('')
  const [podeMovimentar, setPodeMovimentar] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [texto, setTexto] = useState('')
  const [acao, setAcao] = useState<{ item: Item; status: NovoStatus } | null>(null)
  const [dataAcao, setDataAcao] = useState('')
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [foto, setFoto] = useState<string | null>(null)

  const buscar = useCallback(async (f: Filtro) => {
    const token = await tokenAtual()
    if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
    const q = new URLSearchParams()
    if (f !== 'todos') q.set('status', f)
    if (tipo) q.set('tipo', tipo)
    if (clienteId) q.set('clienteId', clienteId)
    const r = await fetch('/api/financeiro/cheques?' + q.toString(), { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
    const j = await r.json()
    if (!r.ok) throw new Error(j.error || 'Não foi possível carregar.')
    return j as { itens: Item[]; hoje: string; podeMovimentar: boolean }
  }, [tipo, clienteId])

  const carregar = useCallback(async () => {
    setCarregando(true); setErro('')
    try {
      const [lista, pend] = await Promise.all([buscar(filtro), filtro === 'pendentes' ? null : buscar('pendentes')])
      setItens(lista.itens || []); setHoje(lista.hoje); setPodeMovimentar(lista.podeMovimentar === true)
      setPendentesTodos((pend || lista).itens || [])
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao consultar.'); setItens([]) }
    finally { setCarregando(false) }
  }, [buscar, filtro])
  useEffect(() => { void carregar() }, [carregar])

  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return t ? itens.filter(c => [c.cliente_nome, c.emitente_nome, c.banco, c.numero].join(' ').toLowerCase().includes(t)) : itens
  }, [itens, texto])
  const soma = (xs: Item[]) => xs.reduce((s, c) => s + c.valor, 0)
  const depositar = pendentesTodos.filter(c => c.aviso === 'depositar')
  const conferir = pendentesTodos.filter(c => c.aviso === 'conferir')
  const resumo = [
    { nome: 'Em aberto (a compensar)', valor: soma(pendentesTodos), qtd: pendentesTodos.length, cor: 'text-slate-900' },
    { nome: 'Cheques para depositar', valor: soma(depositar), qtd: depositar.length, cor: depositar.length ? 'text-amber-700' : 'text-slate-900' },
    { nome: 'Conferir no extrato', valor: soma(conferir), qtd: conferir.length, cor: conferir.length ? 'text-red-700' : 'text-slate-900' },
  ]

  function abrir(item: Item, status: NovoStatus) { setAcao({ item, status }); setDataAcao(hoje); setMotivo(''); setAviso(''); setErro('') }

  async function confirmar() {
    if (!acao) return
    setSalvando(true); setErro('')
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada.')
      const r = await fetch('/api/financeiro/cheques', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'situacao', id: acao.item.id, status: acao.status, data: dataAcao, motivo }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Não foi possível atualizar.')
      const nome = acao.item.tipo === 'cheque' ? `Cheque nº ${acao.item.numero}` : `Boleto ${acao.item.numero || ''}`.trim()
      setAviso(j.simulado ? 'Prévia: nada foi gravado.'
        : acao.status === 'compensado' ? `${nome} compensado. ${moeda(acao.item.valor)} baixado na conta de ${acao.item.cliente_nome}.`
        : acao.status === 'devolvido' ? `${nome} devolvido. As parcelas de ${acao.item.cliente_nome} continuam em aberto.`
        : `${nome}: ${rotuloSituacao(acao.status, acao.item.tipo).toLowerCase()}.`)
      setAcao(null)
      await carregar()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao salvar.') }
    finally { setSalvando(false) }
  }

  async function trocarFoto(item: Item, lado: 'frente' | 'verso', arquivo?: File | null) {
    if (!arquivo) return
    setErro(''); setAviso('')
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada.')
      const path = await enviarFotoCheque(arquivo, item.tipo === 'boleto' ? 'boleto' : lado, token)
      const r = await fetch('/api/financeiro/cheques', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'foto', id: item.id, lado, path }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Não foi possível salvar.')
      setAviso('Arquivo salvo.')
      await carregar()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao enviar.') }
  }

  const botao = 'inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold'
  const ehPdf = (path?: string | null) => !!path && path.endsWith('.pdf')
  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Financeiro</div>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-950">Cheques e boletos</h1>
            <p className="mt-1 text-sm text-slate-600">Igual ao banco: a parcela do cliente só baixa quando você confirmar aqui que compensou. Até lá aparece como previsto no Fluxo de Caixa.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/financeiro/fluxo-caixa" className="rounded-xl border bg-white px-3 py-2 text-sm">Fluxo de Caixa</Link>
            <Link href="/financeiro/contas-receber" className="rounded-xl border bg-white px-3 py-2 text-sm">Contas a Receber</Link>
            <button onClick={() => void carregar()} disabled={carregando} className="rounded-xl border bg-white px-3 py-2 text-sm"><RefreshCw size={15} className={'mr-1 inline ' + (carregando ? 'animate-spin' : '')} />Atualizar</button>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          {resumo.map(r => <div key={r.nome} className="rounded-xl border bg-white p-4"><p className="text-xs font-semibold text-slate-500">{r.nome}</p><p className={'mt-2 text-xl font-bold tabular-nums ' + r.cor}>{moeda(r.valor)}</p><p className="text-xs text-slate-500">{r.qtd} item(ns)</p></div>)}
        </div>

        <section className="flex flex-col gap-3 rounded-xl border bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">{FILTROS.map(f => <button key={f.valor} onClick={() => setFiltro(f.valor)} className={'rounded-lg px-3 py-2 text-xs font-bold ' + (filtro === f.valor ? 'bg-blue-700 text-white' : 'border bg-white text-slate-600')}>{f.rotulo}</button>)}</div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <select value={tipo} onChange={e => setTipo(e.target.value as '' | 'cheque' | 'boleto')} aria-label="Tipo" className="rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-sm"><option value="">Cheques e boletos</option><option value="cheque">Só cheques</option><option value="boleto">Só boletos</option></select>
            <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Buscar cliente, emitente, banco ou nº" aria-label="Buscar" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:w-72 sm:text-sm" />
          </div>
        </section>
        {clienteId && <p className="text-sm text-slate-600">Mostrando só um cliente. <Link href="/financeiro/cheques" className="font-semibold text-blue-700">Ver todos</Link></p>}
        {erro && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</div>}
        {aviso && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{aviso}</div>}

        {carregando ? <p className="p-5 text-sm text-slate-500">Carregando...</p> : (
          <div className="space-y-3">
            {!lista.length && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">{filtro === 'avisos' ? 'Nada precisa de ação hoje.' : 'Nada neste filtro.'}</p>}
            {lista.map(c => {
              const aberto = c.status === 'em_aberto' || c.status === 'depositado'
              return (
                <article key={c.id} className="rounded-xl border bg-white p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-800 px-2 py-1 text-xs font-bold text-white">{c.tipo === 'cheque' ? 'Cheque' : 'Boleto'}</span>
                        <span className={'rounded-full px-2 py-1 text-xs font-bold ' + (COR[c.status] || '')}>{rotuloSituacao(c.status, c.tipo)}</span>
                        {c.aviso === 'depositar' && <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-800"><AlertTriangle size={12} />Já pode depositar</span>}
                        {c.aviso === 'conferir' && <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-1 text-xs font-bold text-red-700"><AlertTriangle size={12} />Conferir no extrato se compensou</span>}
                      </div>
                      <p className="mt-2 text-lg font-bold tabular-nums text-slate-900">{moeda(c.valor)} <span className="text-sm font-semibold text-slate-500">· {c.tipo === 'cheque' ? 'bom para' : 'vence'} {dataBR(c.data_bom_para)}</span></p>
                      <p className="text-sm text-slate-700"><Link href={`/clientes/${c.cliente_id}`} className="font-semibold text-blue-700 hover:underline">{c.cliente_nome}</Link>{c.emitente_nome ? ` · Emitente: ${c.emitente_nome}${c.emitente_documento ? ` (${c.emitente_documento})` : ''}` : ''}</p>
                      <p className="text-xs text-slate-500">{c.tipo === 'cheque' ? `${c.banco} · Ag. ${c.agencia || '—'} · Conta ${c.conta || '—'} · Cheque nº ${c.numero}` : `${c.banco || 'Banco não informado'}${c.numero ? ` · nº ${c.numero}` : ''}`}{c.data_emissao ? ` · emitido em ${dataBR(c.data_emissao)}` : ''}</p>
                      <p className="text-xs text-slate-500">Recebido em {dataBR(c.data_recebido)}{c.criado_por_nome ? ` por ${c.criado_por_nome}` : ''}{c.data_deposito ? ` · depositado ${dataBR(c.data_deposito)}` : ''}{c.data_compensacao ? ` · compensado ${dataBR(c.data_compensacao)}` : ''}{c.data_devolucao ? ` · ${c.status === 'cancelado' ? 'cancelado' : 'devolvido'} ${dataBR(c.data_devolucao)}` : ''}</p>
                      {!!c.parcelas?.length && <p className="text-xs text-slate-600">Paga: {c.parcelas.map(p => `${p.documento} (${moeda(p.valor)})`).join(' · ')}</p>}
                      {c.motivo_status && <p className="mt-1 text-xs text-slate-600">Motivo: {c.motivo_status}</p>}
                      {c.observacoes && <p className="mt-1 text-xs text-slate-600">Obs.: {c.observacoes}</p>}
                    </div>
                    <div className="flex gap-2">
                      {(c.tipo === 'cheque' ? (['frente', 'verso'] as const) : (['frente'] as const)).map(lado => {
                        const url = lado === 'frente' ? c.foto_frente_url : c.foto_verso_url
                        const rotulo = c.tipo === 'boleto' ? 'boleto' : lado
                        if (url && c.tipo === 'boleto' && ehPdf(c.foto_frente_path)) return <a key={lado} href={url} target="_blank" rel="noopener noreferrer" className="flex h-20 w-32 flex-col items-center justify-center rounded-lg border text-[11px] font-semibold text-blue-700"><FileText size={20} />Abrir boleto</a>
                        return url
                          ? <button key={lado} onClick={() => setFoto(url)} className="text-center text-[11px] font-semibold text-slate-600"><img src={url} alt={`${rotulo} ${c.numero || ''}`} className="h-20 w-32 rounded-lg border object-cover" />{rotulo}</button>
                          : <label key={lado} className={'flex h-20 w-32 flex-col items-center justify-center rounded-lg border border-dashed text-center text-[11px] font-semibold text-slate-500 ' + (podeMovimentar ? 'cursor-pointer' : 'opacity-60')}><Camera size={18} />{c.tipo === 'boleto' ? 'Anexar boleto' : `Sem foto do ${lado}`}{podeMovimentar && <input type="file" accept={c.tipo === 'boleto' ? 'application/pdf,image/*' : 'image/*'} className="sr-only" onChange={e => { void trocarFoto(c, lado, e.target.files?.[0]); e.target.value = '' }} />}</label>
                      })}
                    </div>
                  </div>
                  {podeMovimentar && aberto && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                      {c.tipo === 'cheque' && c.status === 'em_aberto' && <button onClick={() => abrir(c, 'depositado')} className={botao + ' bg-blue-700 text-white'}><Landmark size={14} />Depositei</button>}
                      <button onClick={() => abrir(c, 'compensado')} className={botao + ' bg-emerald-700 text-white'}><CheckCircle2 size={14} />{c.tipo === 'cheque' ? 'Compensou' : 'Foi pago'}</button>
                      {c.tipo === 'cheque' && <button onClick={() => abrir(c, 'devolvido')} className={botao + ' border border-red-200 text-red-700'}><Undo2 size={14} />Voltou (devolvido)</button>}
                      {c.tipo === 'boleto' && <button onClick={() => abrir(c, 'cancelado')} className={botao + ' border border-red-200 text-red-700'}><X size={14} />Cancelar boleto</button>}
                      {c.status === 'depositado' && <button onClick={() => abrir(c, 'em_aberto')} className={botao + ' border text-slate-700'}>Voltar para em aberto</button>}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      {acao && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={tituloAcao(acao.item.tipo, acao.status)}>
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3"><h2 className="font-bold text-slate-900">{tituloAcao(acao.item.tipo, acao.status)}</h2><button onClick={() => setAcao(null)} aria-label="Fechar"><X size={18} /></button></div>
            <p className="mt-1 text-sm text-slate-600">{acao.item.tipo === 'cheque' ? `Cheque nº ${acao.item.numero} · ${acao.item.banco}` : `Boleto ${acao.item.numero || ''}`} · {moeda(acao.item.valor)} · {acao.item.cliente_nome}</p>
            {acao.status === 'compensado' && <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">Confira no extrato do banco. Ao confirmar, {moeda(acao.item.valor)} é baixado nas parcelas do cliente com esta data.</p>}
            {acao.status === 'devolvido' && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">As parcelas do cliente continuam em aberto. Cobre o cliente.</p>}
            {acao.status !== 'em_aberto' && <label className="mt-3 block text-sm font-medium text-slate-700">Data<input type="date" value={dataAcao} max={hoje} onChange={e => setDataAcao(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" /></label>}
            {(acao.status === 'devolvido' || acao.status === 'cancelado') && <label className="mt-3 block text-sm font-medium text-slate-700">Motivo *<input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder={acao.status === 'devolvido' ? 'Ex.: sem fundos (alínea 11)' : 'Ex.: cliente pagou de outra forma'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" /></label>}
            <div className="mt-5 flex gap-2"><button onClick={() => setAcao(null)} className="flex-1 rounded-xl border px-4 py-3 text-sm font-bold">Cancelar</button><button disabled={salvando || ((acao.status === 'devolvido' || acao.status === 'cancelado') && motivo.trim().length < 3)} onClick={() => void confirmar()} className="flex-1 rounded-xl bg-brand-navy px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{salvando ? 'Salvando...' : 'Confirmar'}</button></div>
          </div>
        </div>
      )}
      {foto && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setFoto(null)} role="dialog" aria-label="Foto ampliada"><img src={foto} alt="Foto ampliada" className="max-h-full max-w-full rounded-lg" /></div>}
    </main>
  )
}
