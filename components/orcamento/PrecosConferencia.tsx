'use client'

import { useMemo, useState } from 'react'
import { Check, Pencil, Ruler, Shuffle, Trash2, TriangleAlert } from 'lucide-react'
import { ehProvisorio, idadeEmDias, nomeDoVidro, situacaoPreco, type PrecoTabela, type SituacaoPreco } from '@/lib/orcamentoPrecoAcessorio'
import { rotuloVidro } from '@/lib/orcamentoVidro'
import type { ComponentePrecificacao } from '@/lib/orcamentoPrecificacao'

type Preco = { componente: ComponentePrecificacao; custo: number }
type Props = {
  tipo: 'acessorio' | 'vidro'
  componentes: ComponentePrecificacao[]
  tabelaDe: (c: ComponentePrecificacao) => PrecoTabela
  nomeItem: (ref?: string | null) => string
  podeValidar: boolean
  diasAlerta: number
  ocupado: boolean
  onSalvar: (precos: Preco[], definitivo: boolean) => Promise<boolean>
  onTrocar: (c: ComponentePrecificacao) => void
  onTamanho?: (c: ComponentePrecificacao) => void
  onRemover: (c: ComponentePrecificacao) => void
}

const SELOS: Record<SituacaoPreco, { label: string; cls: string }> = {
  sem_preco: { label: 'Sem preço', cls: 'bg-red-100 text-red-800' },
  a_validar: { label: 'A validar', cls: 'bg-amber-100 text-amber-900' },
  provisorio: { label: 'Provisório', cls: 'bg-violet-100 text-violet-800' },
  validado: { label: 'Validado', cls: 'bg-emerald-100 text-emerald-800' },
}
const ORDEM: SituacaoPreco[] = ['sem_preco', 'a_validar', 'provisorio', 'validado']
const money = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const quantidade = (v: unknown) => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const dia = (v: string | null) => v ? new Date(v).toLocaleDateString('pt-BR') : ''
export const lerValor = (v: string) => { const t = v.trim(), n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(n) ? n : 0 }

export function DataDoPreco({ data, por, dias }: { data: string | null; por?: string | null; dias: number }) {
  const idade = idadeEmDias(data), velho = idade !== null && idade > dias
  if (!data) return <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-900">Sem data de atualização</span>
  return <span className={velho ? 'inline-block rounded bg-red-100 px-1.5 py-0.5 font-semibold text-red-800' : 'text-slate-600'}>{velho && <TriangleAlert size={13} className="mr-1 inline" />}Atualizado em {dia(data)}{por ? ` por ${por}` : ''}{velho ? `, há ${idade} dias. Confira.` : ''}</span>
}

export default function PrecosConferencia({ tipo, componentes, tabelaDe, nomeItem, podeValidar, diasAlerta, ocupado, onSalvar, onTrocar, onTamanho, onRemover }: Props) {
  const [editando, setEditando] = useState(''), [valor, setValor] = useState(''), [soFalta, setSoFalta] = useState(false)
  const linhas = useMemo(() => componentes.map(c => { const tabela = tabelaDe(c); return { c, tabela, situacao: situacaoPreco(c, tabela) } })
    .sort((a, b) => ORDEM.indexOf(a.situacao) - ORDEM.indexOf(b.situacao)), [componentes, tabelaDe])
  const contar = (s: SituacaoPreco) => linhas.filter(l => l.situacao === s).length
  const aValidar = linhas.filter(l => l.situacao === 'a_validar'), noCadastro = (c: ComponentePrecificacao) => tipo === 'vidro' ? !!nomeDoVidro(c) : !!c.produto_id
  const vencido = (t: PrecoTabela) => { const i = idadeEmDias(t.atualizadoEm); return i !== null && i > diasAlerta }
  const visiveis = soFalta ? linhas.filter(l => l.situacao !== 'validado' || vencido(l.tabela)) : linhas

  function abrir(c: ComponentePrecificacao, sugerido: number) {
    const v = Number(c.custo_unitario) || sugerido
    setEditando(c.id); setValor(v ? String(Math.round(v * 100) / 100).replace('.', ',') : '')
  }
  async function salvar(c: ComponentePrecificacao, definitivo: boolean) {
    if (await onSalvar([{ componente: c, custo: lerValor(valor) }], definitivo)) setEditando('')
  }

  return <section className="rounded-2xl border bg-white">
    <div className="space-y-3 border-b p-4 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">{ORDEM.filter(contar).map(s => <span key={s} className={`rounded-full px-2.5 py-1 text-xs font-bold ${SELOS[s].cls}`}>{contar(s)} {s === 'validado' && contar(s) > 1 ? 'validados' : s === 'provisorio' && contar(s) > 1 ? 'provisórios' : SELOS[s].label.toLowerCase()}</span>)}
        <label className="ml-auto flex min-h-10 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={soFalta} onChange={e => setSoFalta(e.target.checked)} className="h-4 w-4" /> Só o que falta validar</label></div>
      {aValidar.length > 0 && <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
        <span>{aValidar.length === 1 ? 'Um preço veio' : `${aValidar.length} preços vieram`} do W.Vetro e ninguém validou ainda.</span>
        <span className="flex flex-col gap-2 sm:flex-row">
          <button type="button" disabled={ocupado} onClick={() => void onSalvar(aValidar.map(l => ({ componente: l.c, custo: Number(l.c.custo_unitario) })), false)} className="min-h-11 rounded-xl border border-amber-300 bg-amber-100 px-3 py-2 font-semibold disabled:opacity-50">Seguir como provisório</button>
          {podeValidar && aValidar.every(l => noCadastro(l.c)) && <button type="button" disabled={ocupado} onClick={() => { if (window.confirm(`Validar ${aValidar.length} preço(s) como estão? Eles passam a valer na tabela de preço.`)) void onSalvar(aValidar.map(l => ({ componente: l.c, custo: Number(l.c.custo_unitario) })), true) }} className="min-h-11 rounded-xl bg-emerald-700 px-3 py-2 font-bold text-white disabled:opacity-50">Validar todos como estão</button>}
        </span></div>}
    </div>
    <ul className="divide-y">{visiveis.map(({ c, tabela, situacao }) => {
      const aberto = editando === c.id, selo = SELOS[situacao], por = ehProvisorio(c) ? c.referencia_custo_dados?.preco_provisorio_por : null
      return <li key={c.id} className="p-4 sm:px-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-[minmax(0,1fr)_170px_170px_340px] lg:items-center">
          <div className="col-span-2 min-w-0 lg:col-span-1">
            <p className="font-semibold text-slate-900">{tipo === 'vidro' && nomeDoVidro(c) ? rotuloVidro(nomeDoVidro(c)) : c.descricao}</p>
            <p className="text-xs text-slate-600">{nomeItem(c.item_ref)} · {quantidade(c.quantidade)} {c.unidade === 'M2' ? 'm²' : c.unidade}{tipo === 'vidro' ? ` · ${c.descricao}` : ''}</p>
            <p className="mt-1 text-xs">{situacao === 'provisorio' ? <span className="inline-block rounded bg-violet-100 px-1.5 py-0.5 text-violet-800">Valor provisório{por ? ` de ${String(por)}` : ''}. Trava só a confirmação da venda.</span> : situacao === 'sem_preco' ? <span className="inline-block rounded bg-red-100 px-1.5 py-0.5 text-red-800">Informe um valor para continuar.</span> : <DataDoPreco data={tabela.atualizadoEm} por={tabela.por} dias={diasAlerta} />}</p>
          </div>
          <div className="text-sm"><p className="text-xs text-slate-600">Sugerido W.Vetro</p><p className="font-medium text-slate-700">{tabela.sugerido > 0 ? money(tabela.sugerido) : 'Sem sugestão'}</p>{tabela.sugeridoEm && <p className="text-xs text-slate-600">{dia(tabela.sugeridoEm)}</p>}{tabela.ultimaCompra > 0 && <p className="mt-1 text-xs text-slate-600">Última compra <b>{money(tabela.ultimaCompra)}</b> em {dia(tabela.ultimaCompraEm)}</p>}</div>
          <div className="text-sm"><p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">Preço <span className={`rounded-full px-2 py-0.5 font-bold ${selo.cls}`}>{selo.label}</span></p><p className={`text-base font-bold ${situacao !== 'provisorio' && vencido(tabela) ? 'inline-block rounded bg-red-100 px-1.5 text-red-800' : 'text-slate-900'}`}>{Number(c.custo_unitario) > 0 ? money(c.custo_unitario) : '—'}</p><p className="text-xs text-slate-600">Total {money(c.custo_total)}</p></div>
          <div className="col-span-2 flex gap-2 lg:col-span-1 lg:justify-end">
            {!aberto && podeValidar && noCadastro(c) && Number(c.custo_unitario) > 0 && (situacao === 'a_validar' || (situacao === 'validado' && vencido(tabela))) && <button type="button" disabled={ocupado} onClick={() => void onSalvar([{ componente: c, custo: Number(c.custo_unitario) }], true)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-2 sm:px-3 lg:flex-none text-sm font-bold text-white disabled:opacity-50"><Check size={14} /> {situacao === 'a_validar' ? 'Validar' : 'Mesmo valor'}</button>}
            {!aberto && <button type="button" disabled={ocupado} onClick={() => abrir(c, tabela.sugerido)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-2 sm:px-3 lg:flex-none text-sm font-semibold hover:bg-slate-50"><Pencil size={14} /> {situacao === 'sem_preco' ? 'Informar' : 'Alterar'}</button>}
            {c.item_ref && (tipo === 'vidro' || c.codigo) && <button type="button" onClick={() => onTrocar(c)} aria-label={`Trocar ${tipo === 'vidro' ? c.descricao : c.codigo}`} className="grid h-11 w-11 place-items-center rounded-xl border"><Shuffle size={15} /></button>}
            {tipo === 'vidro' && c.item_ref && onTamanho && <button type="button" onClick={() => onTamanho(c)} aria-label={`Mudar o tamanho de ${c.descricao}`} className="grid h-11 w-11 place-items-center rounded-xl border"><Ruler size={15} /></button>}
            <button type="button" onClick={() => onRemover(c)} aria-label={`Remover ${c.codigo || c.descricao}`} className="grid h-11 w-11 place-items-center rounded-xl border text-red-600"><Trash2 size={15} /></button>
          </div>
        </div>
        {aberto && <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <label className="block text-sm font-semibold text-slate-800">Preço por {c.unidade === 'M2' ? 'm²' : c.unidade}
            <input autoFocus inputMode="decimal" value={valor} onChange={e => setValor(e.target.value)} placeholder="0,00" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:w-48" /></label>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" disabled={ocupado || lerValor(valor) <= 0} onClick={() => void salvar(c, false)} className="min-h-11 rounded-xl border border-violet-300 bg-violet-100 px-4 text-sm font-semibold text-violet-800 disabled:opacity-50">Usar como provisório</button>
            {podeValidar && noCadastro(c) && <button type="button" disabled={ocupado || lerValor(valor) <= 0} onClick={() => void salvar(c, true)} className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white disabled:opacity-50"><Check size={15} /> Definitivo, atualizar tabela</button>}
            <button type="button" onClick={() => setEditando('')} className="min-h-11 rounded-xl px-4 text-sm font-semibold text-slate-700">Cancelar</button>
          </div>
          <p className="mt-2 text-xs text-slate-600">{!podeValidar ? 'O provisório vale só neste orçamento, até alguém autorizado validar.' : noCadastro(c) ? 'O provisório vale só neste orçamento. O definitivo muda a tabela de preço e os outros orçamentos em montagem.' : 'Este item não está no cadastro, então só aceita preço provisório.'}</p>
        </div>}
      </li>
    })}{visiveis.length === 0 && <li className="px-5 py-8 text-center text-sm text-slate-600">{soFalta ? 'Todos os preços desta etapa estão validados.' : 'Nenhum componente nesta etapa.'}</li>}</ul>
  </section>
}
