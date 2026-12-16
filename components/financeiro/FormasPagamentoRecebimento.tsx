'use client'
import { useState } from 'react'
import { Camera, Plus, Trash2, Wallet } from 'lucide-react'
import CampoMoeda from '@/components/CampoMoeda'
import { tokenAtual } from '@/lib/auth'
import { enviarFotoCheque } from '@/lib/comprimirFoto'
import { aCompensar, recebivelVazio, type DadosRecebivel, type LinhaPagamento } from '@/lib/financeiroCheques'

const FORMAS = [
  { valor: 'pix', rotulo: 'PIX' },
  { valor: 'dinheiro', rotulo: 'Dinheiro' },
  { valor: 'cheque', rotulo: 'Cheque (a compensar)' },
  { valor: 'boleto_a_receber', rotulo: 'Boleto (aguarda pagamento)' },
  { valor: 'boleto', rotulo: 'Boleto já pago' },
  { valor: 'cartao_debito', rotulo: 'Cartão débito' },
  { valor: 'cartao_credito', rotulo: 'Cartão crédito' },
  { valor: 'transferencia', rotulo: 'Transferência' },
  { valor: 'cartao', rotulo: 'Cartão' },
  { valor: 'outro', rotulo: 'Outro' },
]

const moeda = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const cent = (v: string) => Math.round((Number(String(v || '0').replace(',', '.')) || 0) * 100)
const campo = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm'

type Props = {
  linhas: LinhaPagamento[]
  onChange: (linhas: LinhaPagamento[]) => void
  total: number
  dataRecebimento: string
  disabled?: boolean
}

// Composição do pagamento: uma ou várias formas (ex.: dinheiro + vários cheques).
// Cada cheque guarda banco, número, emitente, data para depósito e foto da frente e do verso.
export default function FormasPagamentoRecebimento({ linhas, onChange, total, dataRecebimento, disabled }: Props) {
  const [enviando, setEnviando] = useState<string>('')
  const [erroFoto, setErroFoto] = useState('')
  const [previas, setPrevias] = useState<Record<string, string>>({})
  const unica = linhas.length === 1
  const distribuido = linhas.reduce((s, l) => s + cent(l.valor), 0)
  const falta = Math.round(total * 100) - distribuido

  function atualizar(i: number, parcial: Partial<LinhaPagamento>) {
    onChange(linhas.map((l, k) => (k === i ? { ...l, ...parcial } : l)))
  }
  function atualizarCheque(i: number, parcial: Partial<DadosRecebivel>) {
    const atual = linhas[i].recebivel || recebivelVazio(dataRecebimento)
    atualizar(i, { recebivel: { ...atual, ...parcial } })
  }
  function trocarForma(i: number, forma: string) {
    const l = linhas[i]
    atualizar(i, {
      forma,
      parcelas: forma === 'cartao_credito' ? l.parcelas || '1' : undefined,
      recebivel: aCompensar(forma) ? l.recebivel || recebivelVazio(dataRecebimento) : undefined,
    })
  }
  function adicionar(forma: string) {
    // Saindo de uma forma só: ela fica com o total e o restante aparece para ajustar.
    const base = unica ? [{ ...linhas[0], valor: total ? total.toFixed(2) : linhas[0].valor }] : linhas
    const restante = unica ? 0 : Math.max(0, falta) / 100
    // Novo cheque repete banco, conta e emitente do anterior: o cliente costuma pagar com o mesmo talão.
    const anterior = [...linhas].reverse().find(l => l.forma === forma)?.recebivel
    const recebivel = forma === 'cheque'
      ? { ...recebivelVazio(dataRecebimento), ...(anterior ? { banco: anterior.banco, agencia: anterior.agencia, conta: anterior.conta, emitente_nome: anterior.emitente_nome, emitente_documento: anterior.emitente_documento } : {}) }
      : forma === 'boleto_a_receber' ? { ...recebivelVazio(dataRecebimento), banco: anterior?.banco || '' } : undefined
    onChange([...base, { forma, valor: restante > 0 ? restante.toFixed(2) : '', recebivel, parcelas: forma === 'cartao_credito' ? '1' : undefined }])
  }
  function remover(i: number) {
    if (linhas.length === 1) return
    onChange(linhas.filter((_, k) => k !== i))
  }
  async function foto(i: number, lado: 'frente' | 'verso' | 'boleto', arquivo?: File | null) {
    if (!arquivo) return
    const chave = `${i}-${lado}`
    setErroFoto('')
    setEnviando(chave)
    try {
      const token = await tokenAtual()
      if (!token) throw new Error('Sessão expirada. Entre novamente.')
      const path = await enviarFotoCheque(arquivo, lado, token)
      if (arquivo.type.startsWith('image/')) setPrevias(p => ({ ...p, [path]: URL.createObjectURL(arquivo) }))
      atualizarCheque(i, lado === 'verso' ? { foto_verso_path: path } : { foto_frente_path: path })
    } catch (e) {
      setErroFoto(e instanceof Error ? e.message : 'Não foi possível enviar a foto.')
    } finally {
      setEnviando('')
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" aria-label="Formas de pagamento">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 font-bold text-slate-900"><Wallet size={18} /> Como o cliente pagou</h2>
          <p className="text-xs text-slate-500">Dinheiro, PIX e cartão dão baixa na hora. Cheque e boleto ficam registrados no cliente, mas a parcela só baixa quando o financeiro confirmar que compensou.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={disabled} onClick={() => adicionar('cheque')} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"><Plus size={14} /> Adicionar cheque</button>
          <button type="button" disabled={disabled} onClick={() => adicionar('boleto_a_receber')} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40"><Plus size={14} /> Adicionar boleto</button>
          <button type="button" disabled={disabled} onClick={() => adicionar('dinheiro')} className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-40"><Plus size={14} /> Outra forma</button>
        </div>
      </div>

      <div className="mt-4 space-y-3">
        {linhas.map((l, i) => {
          const c = l.recebivel
          const numeroCheque = linhas.slice(0, i + 1).filter(x => x.forma === l.forma).length
          return (
            <div key={i} className={`rounded-xl border p-3 ${l.forma === 'cheque' ? 'border-emerald-200 bg-emerald-50/40' : l.forma === 'boleto_a_receber' ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200'}`}>
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                <label className="text-sm font-medium text-slate-700">Forma {linhas.length > 1 ? i + 1 : ''}
                  <select value={l.forma} disabled={disabled} onChange={e => trocarForma(i, e.target.value)} className={campo}>
                    {FORMAS.map(f => <option key={f.valor} value={f.valor}>{f.rotulo}</option>)}
                  </select>
                </label>
                <label className="text-sm font-medium text-slate-700">{l.forma === 'cheque' ? `Valor do cheque ${numeroCheque}` : l.forma === 'boleto_a_receber' ? `Valor do boleto ${numeroCheque}` : 'Valor'}
                  {unica
                    ? <div className={campo + ' bg-slate-50 text-right font-semibold'}>{moeda(total)}</div>
                    : <CampoMoeda disabled={disabled} value={l.valor} onValue={v => atualizar(i, { valor: v })} ariaLabel={`Valor da forma ${i + 1}`} className={campo + ' text-right font-semibold'} />}
                </label>
                {linhas.length > 1 && falta !== 0 && cent(l.valor) + falta > 0 && <button type="button" disabled={disabled} onClick={() => atualizar(i, { valor: ((cent(l.valor) + falta) / 100).toFixed(2) })} className="inline-flex min-h-[40px] items-center justify-center rounded-lg border px-3 py-2 text-xs font-bold text-slate-700">{falta > 0 ? 'Completar aqui' : 'Descontar aqui'}</button>}
                {linhas.length > 1 && <button type="button" disabled={disabled} onClick={() => remover(i)} aria-label={`Remover forma ${i + 1}`} className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-bold text-red-700"><Trash2 size={14} /> Remover</button>}
              </div>
              {l.forma === 'cartao_credito' && (
                <label className="mt-3 block text-sm font-medium text-slate-700 sm:w-40">Parcelas do cartão
                  <input type="number" inputMode="numeric" min={1} max={18} value={l.parcelas || '1'} disabled={disabled} onChange={e => atualizar(i, { parcelas: e.target.value })} className={campo} />
                </label>
              )}
              {l.forma === 'boleto_a_receber' && c && (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-sm font-medium text-slate-700">Vencimento *<input type="date" value={c.data_bom_para} disabled={disabled} onChange={e => atualizarCheque(i, { data_bom_para: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Emitido em<input type="date" value={c.data_emissao} disabled={disabled} onChange={e => atualizarCheque(i, { data_emissao: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Banco<input value={c.banco} disabled={disabled} onChange={e => atualizarCheque(i, { banco: e.target.value })} placeholder="Ex.: Sicredi" className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Nº do boleto / nosso número<input value={c.numero} disabled={disabled} onChange={e => atualizarCheque(i, { numero: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-4">Observação<input value={c.observacoes} disabled={disabled} onChange={e => atualizarCheque(i, { observacoes: e.target.value })} className={campo} /></label>
                  </div>
                  <label className="flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-3 text-sm font-semibold text-slate-700">
                    <span className="flex h-12 w-16 items-center justify-center rounded-md bg-slate-100 text-slate-400"><Camera size={20} /></span>
                    <span>{enviando === `${i}-boleto` ? 'Enviando...' : c.foto_frente_path ? 'Boleto anexado · trocar' : 'Anexar boleto (PDF ou foto)'}</span>
                    <input type="file" accept="application/pdf,image/*" className="sr-only" disabled={disabled || !!enviando} onChange={e => { void foto(i, 'boleto', e.target.files?.[0]); e.target.value = '' }} />
                  </label>
                </div>
              )}
              {l.forma === 'cheque' && c && (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <label className="text-sm font-medium text-slate-700">Banco *<input value={c.banco} disabled={disabled} onChange={e => atualizarCheque(i, { banco: e.target.value })} placeholder="Ex.: 001 Banco do Brasil" className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Agência<input value={c.agencia} inputMode="numeric" disabled={disabled} onChange={e => atualizarCheque(i, { agencia: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Conta<input value={c.conta} inputMode="numeric" disabled={disabled} onChange={e => atualizarCheque(i, { conta: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Nº do cheque *<input value={c.numero} inputMode="numeric" disabled={disabled} onChange={e => atualizarCheque(i, { numero: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">Emitente (nome no cheque) *<input value={c.emitente_nome} disabled={disabled} onChange={e => atualizarCheque(i, { emitente_nome: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">CPF/CNPJ do emitente<input value={c.emitente_documento} inputMode="numeric" disabled={disabled} onChange={e => atualizarCheque(i, { emitente_documento: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Bom para (depositar em) *<input type="date" value={c.data_bom_para} disabled={disabled} onChange={e => atualizarCheque(i, { data_bom_para: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700">Emissão<input type="date" value={c.data_emissao} disabled={disabled} onChange={e => atualizarCheque(i, { data_emissao: e.target.value })} className={campo} /></label>
                    <label className="text-sm font-medium text-slate-700 sm:col-span-2">Observação<input value={c.observacoes} disabled={disabled} onChange={e => atualizarCheque(i, { observacoes: e.target.value })} placeholder="Ex.: cheque de terceiro" className={campo} /></label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(['frente', 'verso'] as const).map(lado => {
                      const path = lado === 'frente' ? c.foto_frente_path : c.foto_verso_path
                      const chave = `${i}-${lado}`
                      return (
                        <label key={lado} className="flex min-h-[88px] cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-white p-3 text-sm font-semibold text-slate-700">
                          {path && previas[path]
                            ? <img src={previas[path]} alt={`Foto do ${lado} do cheque ${numeroCheque}`} className="h-16 w-28 rounded-md object-cover" />
                            : <span className="flex h-16 w-28 items-center justify-center rounded-md bg-slate-100 text-slate-400"><Camera size={22} /></span>}
                          <span>{enviando === chave ? 'Enviando foto...' : path ? `Foto do ${lado} salva · trocar` : `Foto do ${lado}`}</span>
                          <input type="file" accept="image/*" className="sr-only" disabled={disabled || !!enviando} onChange={e => { void foto(i, lado, e.target.files?.[0]); e.target.value = '' }} />
                        </label>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {erroFoto && <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-700">{erroFoto}</p>}
      {!unica && (
        <div className={`mt-3 rounded-lg p-3 text-sm font-semibold ${falta === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
          Distribuído {moeda(distribuido / 100)} de {moeda(total)}
          {falta > 0 && ` · falta ${moeda(falta / 100)}`}
          {falta < 0 && ` · passou ${moeda(-falta / 100)}`}
        </div>
      )}
    </section>
  )
}
