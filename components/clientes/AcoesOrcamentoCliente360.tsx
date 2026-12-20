'use client'
// Ações de um orçamento dentro do Cliente 360:
// - "Marcar como vendido": abre a MESMA confirmação de venda do Kanban
//   (/vendas/confirmar), que cria a venda e move o card para Vendido.
// - "Versão nova do W.Vetro": mostra o que mudou depois da conferência e deixa
//   aceitar (esquadrias iguais continuam conferidas) ou descartar.
import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'

type Resumo = {
  recebidaEm: string | null
  situacaoAntes: string | null
  situacaoDepois: string | null
  virouVenda: boolean
  valorAntes: number | null
  valorDepois: number | null
  barrasAntes: number
  barrasDepois: number
  iguais: number
  alterados: Array<{ item: string; campos: Record<string, { antes: unknown; depois: unknown }>; valorAntes: number | null; valorDepois: number | null
    composicaoAntes: { perfis: number; acessorios: number; vidros: number }; composicaoDepois: { perfis: number; acessorios: number; vidros: number } }>
  novos: string[]
  removidos: string[]
}

const moeda = (v: number | null | undefined) => v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const situacao = (s: string | null) => ({ O: 'Orçamento', V: 'Vendido', F: 'Faturado', C: 'Cancelado' } as Record<string, string>)[String(s || '').toUpperCase()] || s || '—'
const CAMPO: Record<string, string> = {
  ambiente: 'Ambiente', tipo_esquadria: 'Tipologia', tipo_outro_texto: 'Modelo', folhas: 'Folhas', largura_mm: 'Largura (mm)',
  altura_mm: 'Altura (mm)', quantidade: 'Quantidade', cor: 'Cor', descricao: 'Descrição', observacao_producao: 'Obs. produção',
  contramarco: 'Contramarco', linha_nome: 'Linha', configuracao_nome: 'Configuração', variaveis: 'Variáveis', observacao_tempera: 'Obs. têmpera',
}
const texto = (v: unknown) => v == null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v)

export default function AcoesOrcamentoCliente360({ orcamento, vendido, podeVender, podeWVetro, onAtualizado }: {
  orcamento: { id: string; revisao_atual?: boolean | null; wvetro_fluxo?: any }
  vendido: boolean
  podeVender: boolean
  podeWVetro: boolean
  onAtualizado: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const [carregando, setCarregando] = useState(false)
  const [salvando, setSalvando] = useState<'' | 'aceitar' | 'descartar'>('')
  const [resumo, setResumo] = useState<Resumo | null>(null)
  const [erro, setErro] = useState('')
  const [mensagem, setMensagem] = useState('')
  const fluxo = orcamento.wvetro_fluxo || {}
  const pendente = fluxo.versao_pendente || null
  const vendidoNoWVetro = ['V', 'F'].includes(String(pendente?.situacao || fluxo.situacao || '').toUpperCase())
  if (orcamento.revisao_atual === false) return null

  async function chamar(acao: 'consultar' | 'aceitar' | 'descartar') {
    const token = await tokenAtual()
    if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
    const r = await fetch('/api/integracoes/wvetro/orcamentos/versao-pendente', {
      method: 'POST', cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ orcamentoId: orcamento.id, acao, payloadHash: pendente?.payload_hash || '' }),
    })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || 'Não foi possível consultar a versão do W.Vetro.')
    return j
  }

  async function abrir() {
    setAberto(true); setErro(''); setMensagem(''); setResumo(null); setCarregando(true)
    try { setResumo((await chamar('consultar')).resumo || null) }
    catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao consultar.') }
    finally { setCarregando(false) }
  }

  async function decidir(acao: 'aceitar' | 'descartar') {
    setSalvando(acao); setErro('')
    try {
      const j = await chamar(acao)
      setMensagem(j.mensagem || 'Feito.')
      onAtualizado()
    } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao gravar.') }
    finally { setSalvando('') }
  }

  const temAlgo = vendido || (podeVender && !vendido) || (podeWVetro && pendente)
  if (!temAlgo) return null

  return <>
    <div className="flex flex-wrap items-center gap-2 border-t border-dashed px-4 py-2.5">
      {vendido && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800"><CheckCircle2 size={13} /> Venda registrada no Atlas</span>}
      {!vendido && podeVender && podeWVetro && pendente && <span className="rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900">Aceite a versão nova antes de registrar a venda.</span>}
      {!vendido && podeVender && !(podeWVetro && pendente) && <Link href={`/vendas/confirmar?orcamento=${encodeURIComponent(orcamento.id)}`}
        className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold ${vendidoNoWVetro ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'}`}>
        <CheckCircle2 size={14} /> {vendidoNoWVetro ? 'Vendido no W.Vetro · registrar venda' : 'Marcar como vendido'}
      </Link>}
      {podeWVetro && pendente && <button type="button" onClick={() => void abrir()}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100">
        <AlertTriangle size={14} /> Versão nova do W.Vetro · ver o que mudou
      </button>}
    </div>

    {aberto && <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Versão nova do W.Vetro">
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b p-4">
          <div><h2 className="font-bold text-slate-900">Versão nova do W.Vetro #{fluxo.numero || ''}</h2>
            <p className="text-xs text-slate-500">Chegou depois da conferência. Nada foi alterado até você aceitar.</p></div>
          <button type="button" onClick={() => setAberto(false)} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Fechar"><X size={18} /></button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
          {carregando && <p className="flex items-center gap-2 text-slate-500"><Loader2 size={15} className="animate-spin" /> Comparando...</p>}
          {erro && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">{erro}</p>}
          {mensagem && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-emerald-800">{mensagem}</p>}
          {resumo && !mensagem && <>
            {resumo.virouVenda && <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 font-bold text-emerald-800">No W.Vetro este orçamento virou venda.</p>}
            <div className="grid gap-2 sm:grid-cols-3">
              <div className="rounded-xl border p-3"><p className="text-xs text-slate-500">Situação</p><p className="font-bold">{situacao(resumo.situacaoAntes)} → {situacao(resumo.situacaoDepois)}</p></div>
              <div className="rounded-xl border p-3"><p className="text-xs text-slate-500">Valor total</p><p className="font-bold">{moeda(resumo.valorAntes)} → {moeda(resumo.valorDepois)}</p></div>
              <div className="rounded-xl border p-3"><p className="text-xs text-slate-500">Plano de corte (barras)</p><p className="font-bold">{resumo.barrasAntes} → {resumo.barrasDepois}</p></div>
            </div>
            <p className="text-slate-700"><b>{resumo.iguais}</b> esquadria(s) iguais continuam conferidas.
              {resumo.alterados.length > 0 && <> <b>{resumo.alterados.length}</b> mudaram e voltam para conferir.</>}
              {resumo.novos.length > 0 && <> <b>{resumo.novos.length}</b> nova(s).</>}
              {resumo.removidos.length > 0 && <> <b>{resumo.removidos.length}</b> saíram.</>}</p>
            {resumo.alterados.map((a, i) => <div key={i} className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <p className="font-bold text-slate-900">{a.item}</p>
              <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
                {Object.entries(a.campos).map(([c, d]) => <li key={c}><b>{CAMPO[c] || c}:</b> {texto(d.antes)} → {texto(d.depois)}</li>)}
                {a.valorAntes !== a.valorDepois && <li><b>Valor:</b> {moeda(a.valorAntes)} → {moeda(a.valorDepois)}</li>}
                {(a.composicaoAntes.perfis !== a.composicaoDepois.perfis || a.composicaoAntes.acessorios !== a.composicaoDepois.acessorios || a.composicaoAntes.vidros !== a.composicaoDepois.vidros) &&
                  <li><b>Composição:</b> perfis {a.composicaoAntes.perfis} → {a.composicaoDepois.perfis}, acessórios {a.composicaoAntes.acessorios} → {a.composicaoDepois.acessorios}, vidros {a.composicaoAntes.vidros} → {a.composicaoDepois.vidros}</li>}
                {!Object.keys(a.campos).length && a.valorAntes === a.valorDepois && <li>Mudou a composição técnica (perfis, acessórios ou vidros).</li>}
              </ul>
            </div>)}
            {resumo.novos.length > 0 && <div className="rounded-xl border p-3"><p className="font-bold">Novas</p><ul className="text-xs text-slate-700">{resumo.novos.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
            {resumo.removidos.length > 0 && <div className="rounded-xl border p-3"><p className="font-bold">Saíram</p><ul className="text-xs text-slate-700">{resumo.removidos.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
          </>}
          {!carregando && !resumo && !erro && !mensagem && <p className="text-slate-500">Não há versão nova pendente.</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t p-4">
          {mensagem ? <button type="button" onClick={() => setAberto(false)} className="min-h-11 rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white">Fechar</button> : <>
            <button type="button" disabled={!resumo || !!salvando} onClick={() => void decidir('descartar')} className="min-h-11 rounded-lg border px-4 py-2 text-sm font-bold text-slate-700 disabled:opacity-50">{salvando === 'descartar' ? 'Descartando...' : 'Descartar e manter o atual'}</button>
            <button type="button" disabled={!resumo || !!salvando} onClick={() => void decidir('aceitar')} className="min-h-11 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{salvando === 'aceitar' ? 'Aceitando...' : 'Aceitar versão nova'}</button>
          </>}
        </div>
      </div>
    </div>}
  </>
}
