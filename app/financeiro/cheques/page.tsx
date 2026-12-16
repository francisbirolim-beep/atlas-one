'use client'
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Camera, CheckCircle2, RefreshCw, Undo2, Landmark, AlertTriangle, X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import { isoLocal } from '@/lib/financeiroPeriodo'
import { enviarFotoCheque } from '@/lib/comprimirFoto'
import { rotuloSituacaoCheque } from '@/lib/financeiroCheques'

type Cheque = {
  id: string; recebimento_id: string; cliente_id: string; cliente_nome: string; banco: string; agencia: string | null; conta: string | null
  numero: string; emitente_nome: string; emitente_documento: string | null; valor: number; data_emissao: string | null; data_bom_para: string
  status: string; data_deposito: string | null; data_compensacao: string | null; data_devolucao: string | null; motivo_status: string | null
  conta_receber_reaberta_id: string | null; observacoes: string | null; criado_por_nome: string | null; created_at: string
  foto_frente_url: string | null; foto_verso_url: string | null
}
type Filtro = 'aguardando' | 'em_carteira' | 'depositado' | 'compensado' | 'devolvido' | 'todos'
type Acao = { cheque: Cheque; status: 'depositado' | 'compensado' | 'devolvido' | 'repassado' | 'em_carteira' }

const moeda = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (v?: string | null) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '—')
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'aguardando', rotulo: 'A cair' },
  { valor: 'em_carteira', rotulo: 'Em carteira' },
  { valor: 'depositado', rotulo: 'Depositados' },
  { valor: 'compensado', rotulo: 'Compensados' },
  { valor: 'devolvido', rotulo: 'Devolvidos' },
  { valor: 'todos', rotulo: 'Todos' },
]
const COR: Record<string, string> = {
  em_carteira: 'bg-amber-100 text-amber-800', depositado: 'bg-blue-100 text-blue-800', compensado: 'bg-emerald-100 text-emerald-800',
  devolvido: 'bg-red-100 text-red-700', repassado: 'bg-slate-200 text-slate-700', cancelado: 'bg-slate-100 text-slate-500',
}
const TITULO_ACAO: Record<Acao['status'], string> = {
  depositado: 'Marcar como depositado', compensado: 'Marcar como compensado (caiu na conta)',
  devolvido: 'Cheque devolvido', repassado: 'Cheque repassado a terceiro', em_carteira: 'Voltar para a carteira',
}

export default function ChequesPage() {
  return <Suspense fallback={<p className="p-8 text-sm text-slate-500">Carregando cheques...</p>}><ChequesConteudo /></Suspense>
}

function ChequesConteudo() {
  const busca = useSearchParams()
  const clienteId = busca.get('clienteId') || ''
  const [filtro, setFiltro] = useState<Filtro>('aguardando')
  const [cheques, setCheques] = useState<Cheque[]>([])
  const [podeMovimentar, setPodeMovimentar] = useState(false)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [texto, setTexto] = useState('')
  const [acao, setAcao] = useState<Acao | null>(null)
  const [dataAcao, setDataAcao] = useState(isoLocal(new Date()))
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [foto, setFoto] = useState<string | null>(null)
  const hoje = isoLocal(new Date())

  const carregar = useCallback(async () => {
    setCarregando(true); setErro('')
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const q = new URLSearchParams()
      if (filtro !== 'todos') q.set('status', filtro)
      if (clienteId) q.set('clienteId', clienteId)
      const r = await fetch('/api/financeiro/cheques?' + q.toString(), { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      const j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Não foi possível carregar os cheques.')
      setCheques(j.cheques || []); setPodeMovimentar(j.podeMovimentar === true)
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao consultar.'); setCheques([]) }
    finally { setCarregando(false) }
  }, [filtro, clienteId])
  useEffect(() => { void carregar() }, [carregar])

  const lista = useMemo(() => {
    const t = texto.trim().toLowerCase()
    return t ? cheques.filter(c => [c.cliente_nome, c.emitente_nome, c.banco, c.numero].join(' ').toLowerCase().includes(t)) : cheques
  }, [cheques, texto])
  const aguardando = cheques.filter(c => c.status === 'em_carteira' || c.status === 'depositado')
  const emSete = isoLocal(new Date(Date.now() + 7 * 86400000))
  const resumo = [
    { nome: 'Total da lista', valor: lista.reduce((s, c) => s + c.valor, 0), qtd: lista.length },
    { nome: 'Pode depositar hoje', valor: aguardando.filter(c => c.status === 'em_carteira' && c.data_bom_para <= hoje).reduce((s, c) => s + c.valor, 0), qtd: aguardando.filter(c => c.status === 'em_carteira' && c.data_bom_para <= hoje).length },
    { nome: 'A cair em 7 dias', valor: aguardando.filter(c => c.data_bom_para > hoje && c.data_bom_para <= emSete).reduce((s, c) => s + c.valor, 0), qtd: aguardando.filter(c => c.data_bom_para > hoje && c.data_bom_para <= emSete).length },
  ]

  function abrir(cheque: Cheque, status: Acao['status']) { setAcao({ cheque, status }); setDataAcao(hoje); setMotivo(''); setAviso(''); setErro('') }

  async function confirmar() {
    if (!acao) return
    setSalvando(true); setErro('')
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada.')
      const r = await fetch('/api/financeiro/cheques', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'situacao', id: acao.cheque.id, status: acao.status, data: dataAcao, motivo }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Não foi possível atualizar o cheque.')
      setAviso(j.simulado ? 'Prévia: nada foi gravado.' : acao.status === 'devolvido' ? `Cheque nº ${acao.cheque.numero} devolvido. A dívida de ${moeda(acao.cheque.valor)} voltou para o Contas a Receber do cliente.` : `Cheque nº ${acao.cheque.numero}: ${rotuloSituacaoCheque(acao.status).toLowerCase()}.`)
      setAcao(null)
      await carregar()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao salvar.') }
    finally { setSalvando(false) }
  }

  async function trocarFoto(cheque: Cheque, lado: 'frente' | 'verso', arquivo?: File | null) {
    if (!arquivo) return
    setErro(''); setAviso('')
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada.')
      const path = await enviarFotoCheque(arquivo, lado, token)
      const r = await fetch('/api/financeiro/cheques', { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: 'foto', id: cheque.id, lado, path }) })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'Não foi possível salvar a foto.')
      setAviso(`Foto do ${lado} do cheque nº ${cheque.numero} salva.`)
      await carregar()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao enviar a foto.') }
  }

  const botao = 'inline-flex min-h-[40px] items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold'
  return (
    <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-5">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-slate-500">Financeiro</div>
            <h1 className="mt-1 text-2xl font-extrabold text-slate-950">Cheques recebidos</h1>
            <p className="mt-1 text-sm text-slate-600">Cheques dos clientes com foto, data para depositar e situação. Os que ainda não caíram aparecem como previstos no Fluxo de Caixa.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/financeiro/fluxo-caixa" className="rounded-xl border bg-white px-3 py-2 text-sm">Fluxo de Caixa</Link>
            <Link href="/financeiro/contas-receber" className="rounded-xl border bg-white px-3 py-2 text-sm">Contas a Receber</Link>
            <button onClick={() => void carregar()} disabled={carregando} className="rounded-xl border bg-white px-3 py-2 text-sm"><RefreshCw size={15} className={'mr-1 inline ' + (carregando ? 'animate-spin' : '')} />Atualizar</button>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-3">
          {resumo.map(r => <div key={r.nome} className="rounded-xl border bg-white p-4"><p className="text-xs font-semibold text-slate-500">{r.nome}</p><p className="mt-2 text-xl font-bold tabular-nums text-slate-900">{moeda(r.valor)}</p><p className="text-xs text-slate-500">{r.qtd} cheque(s)</p></div>)}
        </div>

        <section className="flex flex-col gap-3 rounded-xl border bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">{FILTROS.map(f => <button key={f.valor} onClick={() => setFiltro(f.valor)} className={'rounded-lg px-3 py-2 text-xs font-bold ' + (filtro === f.valor ? 'bg-blue-700 text-white' : 'border bg-white text-slate-600')}>{f.rotulo}</button>)}</div>
          <input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Buscar cliente, emitente, banco ou nº" aria-label="Buscar cheques" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:w-72 sm:text-sm" />
        </section>
        {clienteId && <p className="text-sm text-slate-600">Mostrando só os cheques de um cliente. <Link href="/financeiro/cheques" className="font-semibold text-blue-700">Ver todos</Link></p>}
        {erro && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</div>}
        {aviso && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{aviso}</div>}

        {carregando ? <p className="p-5 text-sm text-slate-500">Carregando cheques...</p> : (
          <div className="space-y-3">
            {!lista.length && <p className="rounded-xl border bg-white p-8 text-center text-sm text-slate-500">Nenhum cheque neste filtro.</p>}
            {lista.map(c => {
              const vencido = (c.status === 'em_carteira') && c.data_bom_para <= hoje
              return (
                <article key={c.id} className="rounded-xl border bg-white p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={'rounded-full px-2 py-1 text-xs font-bold ' + (COR[c.status] || '')}>{rotuloSituacaoCheque(c.status)}</span>
                        {vencido && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-800"><AlertTriangle size={12} />Já pode depositar</span>}
                      </div>
                      <p className="mt-2 text-lg font-bold tabular-nums text-slate-900">{moeda(c.valor)} <span className="text-sm font-semibold text-slate-500">· bom para {dataBR(c.data_bom_para)}</span></p>
                      <p className="text-sm text-slate-700"><Link href={`/clientes/${c.cliente_id}`} className="font-semibold text-blue-700 hover:underline">{c.cliente_nome}</Link> · Emitente: {c.emitente_nome}{c.emitente_documento ? ` (${c.emitente_documento})` : ''}</p>
                      <p className="text-xs text-slate-500">{c.banco} · Ag. {c.agencia || '—'} · Conta {c.conta || '—'} · Cheque nº {c.numero}{c.data_emissao ? ` · emitido em ${dataBR(c.data_emissao)}` : ''}</p>
                      <p className="text-xs text-slate-500">Recebido em {dataBR(c.created_at)}{c.criado_por_nome ? ` por ${c.criado_por_nome}` : ''}{c.data_deposito ? ` · depositado ${dataBR(c.data_deposito)}` : ''}{c.data_compensacao ? ` · compensado ${dataBR(c.data_compensacao)}` : ''}{c.data_devolucao ? ` · devolvido ${dataBR(c.data_devolucao)}` : ''}</p>
                      {c.motivo_status && <p className="mt-1 text-xs text-slate-600">Motivo: {c.motivo_status}</p>}
                      {c.observacoes && <p className="mt-1 text-xs text-slate-600">Obs.: {c.observacoes}</p>}
                      {c.conta_receber_reaberta_id && <p className="mt-1 text-xs font-semibold text-red-700">Dívida reaberta no Contas a Receber do cliente.</p>}
                    </div>
                    <div className="flex gap-2">
                      {(['frente', 'verso'] as const).map(lado => {
                        const url = lado === 'frente' ? c.foto_frente_url : c.foto_verso_url
                        return url
                          ? <button key={lado} onClick={() => setFoto(url)} className="text-center text-[11px] font-semibold text-slate-600"><img src={url} alt={`${lado} do cheque ${c.numero}`} className="h-20 w-32 rounded-lg border object-cover" />{lado}</button>
                          : <label key={lado} className={'flex h-20 w-32 flex-col items-center justify-center rounded-lg border border-dashed text-[11px] font-semibold text-slate-500 ' + (podeMovimentar ? 'cursor-pointer' : 'opacity-60')}><Camera size={18} />Sem foto do {lado}{podeMovimentar && <input type="file" accept="image/*" className="sr-only" onChange={e => { void trocarFoto(c, lado, e.target.files?.[0]); e.target.value = '' }} />}</label>
                      })}
                    </div>
                  </div>
                  {podeMovimentar && !['devolvido', 'cancelado'].includes(c.status) && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                      {c.status === 'em_carteira' && <button onClick={() => abrir(c, 'depositado')} className={botao + ' bg-blue-700 text-white'}><Landmark size={14} />Depositei</button>}
                      {c.status !== 'compensado' && <button onClick={() => abrir(c, 'compensado')} className={botao + ' bg-emerald-700 text-white'}><CheckCircle2 size={14} />Compensou</button>}
                      <button onClick={() => abrir(c, 'devolvido')} className={botao + ' border border-red-200 text-red-700'}><Undo2 size={14} />Voltou (devolvido)</button>
                      {c.status === 'em_carteira' && <button onClick={() => abrir(c, 'repassado')} className={botao + ' border text-slate-700'}>Repassei</button>}
                      {c.status === 'depositado' && <button onClick={() => abrir(c, 'em_carteira')} className={botao + ' border text-slate-700'}>Voltar para a carteira</button>}
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        )}
      </div>

      {acao && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={TITULO_ACAO[acao.status]}>
          <div className="w-full max-w-md rounded-t-2xl bg-white p-5 sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3"><h2 className="font-bold text-slate-900">{TITULO_ACAO[acao.status]}</h2><button onClick={() => setAcao(null)} aria-label="Fechar"><X size={18} /></button></div>
            <p className="mt-1 text-sm text-slate-600">Cheque nº {acao.cheque.numero} · {acao.cheque.banco} · {moeda(acao.cheque.valor)} · {acao.cheque.cliente_nome}</p>
            {acao.status === 'devolvido' && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">O valor de {moeda(acao.cheque.valor)} volta como dívida em aberto no Contas a Receber do cliente.</p>}
            {acao.status !== 'em_carteira' && <label className="mt-3 block text-sm font-medium text-slate-700">Data<input type="date" value={dataAcao} max={hoje} onChange={e => setDataAcao(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" /></label>}
            {(acao.status === 'devolvido' || acao.status === 'repassado') && <label className="mt-3 block text-sm font-medium text-slate-700">{acao.status === 'devolvido' ? 'Motivo da devolução *' : 'Para quem foi repassado *'}<input value={motivo} onChange={e => setMotivo(e.target.value)} placeholder={acao.status === 'devolvido' ? 'Ex.: sem fundos (alínea 11)' : 'Ex.: fornecedor de vidro'} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm" /></label>}
            <div className="mt-5 flex gap-2"><button onClick={() => setAcao(null)} className="flex-1 rounded-xl border px-4 py-3 text-sm font-bold">Cancelar</button><button disabled={salvando || ((acao.status === 'devolvido' || acao.status === 'repassado') && motivo.trim().length < 3)} onClick={() => void confirmar()} className="flex-1 rounded-xl bg-brand-navy px-4 py-3 text-sm font-bold text-white disabled:opacity-40">{salvando ? 'Salvando...' : 'Confirmar'}</button></div>
          </div>
        </div>
      )}
      {foto && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setFoto(null)} role="dialog" aria-label="Foto do cheque"><img src={foto} alt="Foto do cheque ampliada" className="max-h-full max-w-full rounded-lg" /></div>}
    </main>
  )
}
