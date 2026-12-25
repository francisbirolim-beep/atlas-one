'use client'
import { useState } from 'react'
import { X } from 'lucide-react'
import { contarDias, textoDias, textoPeriodo, TIPOS_AFASTAMENTO, type Afastamento } from '@/lib/rhAfastamento'
import { hojeBrasil } from '@/lib/rhJornada'
import FormAfastamento from './FormAfastamento'
import type { FuncionarioTurno } from './TurnoParticipantes'
import { apiRH, mensagemErro } from './apiRH'

const quando = (a: Afastamento, hoje: string) => a.fim < hoje ? 'Terminou' : a.inicio > hoje ? 'Vai começar' : 'Agora'

/** Lista com cancelamento. Lançamento feito para várias pessoas aparece em uma linha só. */
export function ListaAfastamentos({ itens, nomes, podeEditar, aoMudar }: { itens: Afastamento[]; nomes?: Map<string, string>; podeEditar: boolean; aoMudar: (texto: string) => Promise<void> }) {
  const [confirmar, setConfirmar] = useState(''), [abertos, setAbertos] = useState(''), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false), hoje = hojeBrasil()
  const grupos = new Map<string, Afastamento[]>()
  for (const a of itens) { const k = (nomes && a.lote_id) || a.id; grupos.set(k, [...(grupos.get(k) || []), a]) }
  async function cancelar(q: string) {
    setErro(''); setOcupado(true)
    try { await apiRH('afastamentos?' + q, 'DELETE'); setConfirmar(''); await aoMudar('Lançamento cancelado.') } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false) }
  }
  const botao = (q: string, rotulo: string) => podeEditar && (confirmar === q
    ? <span className="flex gap-2"><button type="button" disabled={ocupado} onClick={() => void cancelar(q)} className="min-h-10 rounded-lg bg-red-700 px-3 py-2 text-xs font-bold text-white">Confirmar</button><button type="button" onClick={() => setConfirmar('')} className="min-h-10 rounded-lg border px-3 py-2 text-xs">Voltar</button></span>
    : <button type="button" onClick={() => setConfirmar(q)} className="min-h-10 rounded-lg border px-3 py-2 text-xs">{rotulo}</button>)
  return <div className="space-y-2">
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <ul className="divide-y rounded-xl border">{[...grupos].map(([k, l]) => { const a = l[0], varios = l.length > 1; return <li key={k} className="p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><p className="break-words font-semibold">{TIPOS_AFASTAMENTO[a.tipo]}{nomes && ' · ' + (varios ? `${l.length} funcionários` : nomes.get(a.rh_pessoa_id) || 'Cadastro inativo')}</p><p className="text-xs text-slate-600">{textoPeriodo(a)} · {textoDias(contarDias(a.inicio, a.fim))} · {quando(a, hoje)}{a.criado_por_nome ? ' · lançado por ' + a.criado_por_nome : ''}</p>{a.observacao && <p className="break-words text-xs">{a.observacao}</p>}</div>
        <div className="flex flex-wrap gap-2">{varios && <button type="button" aria-expanded={abertos === k} onClick={() => setAbertos(x => x === k ? '' : k)} className="min-h-10 rounded-lg border px-3 py-2 text-xs font-bold">Ver nomes</button>}{botao(varios ? 'lote=' + a.lote_id : 'id=' + a.id, varios ? 'Cancelar de todos' : 'Cancelar')}</div></div>
      {varios && abertos === k && <ul className="mt-2 divide-y border-t">{l.map(x => <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 break-words">{nomes?.get(x.rh_pessoa_id) || 'Cadastro inativo'}</span>{botao('id=' + x.id, 'Tirar')}</li>)}</ul>}
    </li> })}{!itens.length && <li className="p-4 text-center text-sm text-slate-600">Nenhum lançamento.</li>}</ul>
  </div>
}

export default function FeriasFolgas({ funcionarios, nomes, afastamentos, podeEditar, aoMudar, fechar }: { funcionarios: FuncionarioTurno[]; nomes: Map<string, string>; afastamentos: Afastamento[]; podeEditar: boolean; aoMudar: () => Promise<void>; fechar: () => void }) {
  const [novo, setNovo] = useState(false), [aviso, setAviso] = useState('')
  return <div role="dialog" aria-modal="true" aria-label="Férias e folgas" className="fixed inset-0 z-[90] overflow-y-auto bg-slate-950/60 p-3 sm:p-8"><section className="mx-auto max-w-3xl rounded-2xl border bg-white p-4 shadow-xl sm:p-5">
    <header className="mb-4 flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Férias e folgas</h2><button onClick={fechar} title="Fechar" className="rounded-lg border p-2"><X size={18} /></button></header>
    {novo ? <FormAfastamento funcionarios={funcionarios} voltar={() => setNovo(false)} aoSalvar={async t => { await aoMudar(); setNovo(false); setAviso('Lançado. ' + t) }} /> : <div className="space-y-3">
      {aviso && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
      {podeEditar && <button onClick={() => { setAviso(''); setNovo(true) }} className="min-h-11 rounded-lg bg-blue-900 px-4 py-2 text-sm font-bold text-white">Lançar para um ou vários</button>}
      <ListaAfastamentos itens={afastamentos} nomes={nomes} podeEditar={podeEditar} aoMudar={async t => { await aoMudar(); setAviso(t) }} />
      <p className="text-xs text-slate-600">Aparece aqui o que vale agora, o que vai começar e o que terminou nos últimos 60 dias. O histórico completo fica no cadastro de cada pessoa.</p>
    </div>}
  </section></div>
}
