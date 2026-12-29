'use client'
import { useState } from 'react'
import { avisosFerias, contarDias, erroPeriodo, somarDias, textoDias, TIPOS_AFASTAMENTO, type TipoAfastamento } from '@/lib/rhAfastamento'
import { correspondeBuscaAtlas } from '@/lib/buscaAtlas'
import { campoRH } from './EditorSemana'
import type { FuncionarioTurno } from './TurnoParticipantes'
import { apiRH, mensagemErro } from './apiRH'

const EXPLICA: Record<TipoAfastamento, string> = {
  ferias: 'O ponto não espera batida nem cobra hora.', folga: 'O dia não conta como falta nem tira hora do saldo.', feriado: 'O ponto não espera batida nem cobra hora.',
  atestado: 'Não cobra hora. Não escreva a doença; guarde o documento em Contrato e documentos.', justificada: 'A empresa aceitou o motivo. Não cobra hora.', falta: 'As horas do dia ficam a menos no saldo.',
}

/** Lança férias, folga e outros dias parados: para a pessoa aberta ou para várias, quando recebe a lista. */
export default function FormAfastamento({ pessoaId, funcionarios, inicio: inicioPadrao = '', aoSalvar, voltar }: { pessoaId?: string; funcionarios?: FuncionarioTurno[]; inicio?: string; aoSalvar: (texto: string) => Promise<void>; voltar: () => void }) {
  const [tipo, setTipo] = useState<TipoAfastamento>('ferias'), [inicio, setInicio] = useState(inicioPadrao), [fim, setFim] = useState(inicioPadrao), [obs, setObs] = useState('')
  const [marcados, setMarcados] = useState<Set<string>>(new Set()), [busca, setBusca] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false), [conflito, setConflito] = useState<{ jaTem: string[]; livres: number } | null>(null)
  const dias = contarDias(inicio, fim), avisos = avisosFerias(tipo, inicio, fim)
  const visiveis = (funcionarios || []).filter(f => correspondeBuscaAtlas(busca, f.nome, f.cargo, f.setor)), ids = pessoaId ? [pessoaId] : [...marcados]
  const alternar = (l: string[], sim: boolean) => { setConflito(null); setMarcados(m => { const n = new Set(m); for (const id of l) if (sim) n.add(id); else n.delete(id); return n }) }
  function mudarInicio(v: string) { setConflito(null); setInicio(v); if (v) setFim(dias ? somarDias(v, dias - 1) : fim && fim >= v ? fim : v) }
  async function salvar(pular = false) {
    const e = erroPeriodo(inicio, fim); if (e) { setErro(e); return }
    setErro(''); setSalvando(true)
    try {
      const r = await apiRH<{ gravados: number; jaTem?: string[]; livres?: number }>('afastamentos', 'POST', { tipo, inicio, fim, observacao: obs, pessoas: ids, pular })
      if (!r.gravados) { setConflito({ jaTem: r.jaTem || [], livres: r.livres || 0 }); return }
      await aoSalvar(`${TIPOS_AFASTAMENTO[tipo]}: ${textoDias(dias)}${pessoaId ? '' : r.gravados === 1 ? ' para 1 funcionário' : ` para ${r.gravados} funcionários`}.`)
    } catch (x) { setErro(mensagemErro(x)) } finally { setSalvando(false) }
  }
  return <form onSubmit={e => { e.preventDefault(); void salvar() }} className="space-y-3">
    <div role="group" aria-label="Tipo" className="flex flex-wrap gap-2">{(Object.entries(TIPOS_AFASTAMENTO) as [TipoAfastamento, string][]).map(([v, t]) => <button key={v} type="button" aria-pressed={tipo === v} onClick={() => setTipo(v)} className={'min-h-10 rounded-lg border px-3 py-2 text-sm font-bold ' + (tipo === v ? 'border-blue-900 bg-blue-900 text-white' : 'bg-white')}>{t}</button>)}</div>
    <p className="text-xs text-slate-600">{EXPLICA[tipo]}</p>
    <div className="grid gap-3 min-[400px]:grid-cols-2 sm:grid-cols-3">
      <label className="min-w-0 text-xs font-semibold">Primeiro dia<input required type="date" value={inicio} onChange={e => mudarInicio(e.target.value)} className={campoRH} /></label>
      <label className="min-w-0 text-xs font-semibold">Último dia<input required type="date" min={inicio || undefined} value={fim} onChange={e => { setConflito(null); setFim(e.target.value) }} className={campoRH} /></label>
      <label className="min-w-0 text-xs font-semibold">Quantos dias<input type="number" inputMode="numeric" min={1} max={366} disabled={!inicio} value={dias || ''} onChange={e => { const n = Number(e.target.value); setConflito(null); if (n >= 1 && n <= 366) setFim(somarDias(inicio, n - 1)) }} className={campoRH + ' disabled:bg-slate-100'} /></label>
    </div>
    {avisos.length > 0 && <ul role="status" className="list-disc space-y-1 rounded-xl bg-amber-50 p-3 pl-7 text-xs text-amber-900">{avisos.map(a => <li key={a}>{a}</li>)}<li>Confira com o contador. Dá para salvar assim mesmo.</li></ul>}
    <label className="block text-xs font-semibold">Observação (opcional)<input maxLength={300} value={obs} onChange={e => setObs(e.target.value)} className={campoRH} /></label>
    {funcionarios && <>
      <label className="block text-xs font-semibold">Quem participa<input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Pesquisar por nome, cargo ou setor" className={campoRH} /></label>
      <label className="flex min-h-10 items-center gap-3 rounded-xl border px-3 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" disabled={!visiveis.length} checked={visiveis.length > 0 && visiveis.every(f => marcados.has(f.id))} onChange={e => alternar(visiveis.map(f => f.id), e.target.checked)} />{busca ? 'Marcar todos da pesquisa' : 'Marcar todos'} ({visiveis.length})</label>
      <ul className="divide-y rounded-xl border">{visiveis.map(f => <li key={f.id}><label className="flex min-h-12 items-center gap-3 p-3"><input type="checkbox" className="h-5 w-5 shrink-0" checked={marcados.has(f.id)} onChange={e => alternar([f.id], e.target.checked)} /><span className="min-w-0"><span className="block break-words text-sm font-semibold">{f.nome}</span><span className="block text-xs text-slate-600">{[f.cargo, f.setor].filter(Boolean).join(' · ')}</span></span></label></li>)}{!visiveis.length && <li className="p-4 text-center text-sm text-slate-600">Nenhum funcionário encontrado.</li>}</ul>
    <p className="text-xs text-slate-600">Não achou alguém? Só aparece aqui quem está no cadastro como Funcionário e ativo.</p>
    </>}
    <div className="sticky bottom-0 z-10 space-y-2 border-t bg-white py-3">
      {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
      {conflito && <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-950"><p>{pessoaId ? 'Já existe um lançamento nesses dias. Cancele o anterior antes de lançar outro.' : <><strong>Já têm lançamento nesses dias:</strong> {conflito.jaTem.join(', ')}. O deles fica como está.</>}</p>{!pessoaId && conflito.livres > 0 && <button type="button" disabled={salvando} onClick={() => void salvar(true)} className="min-h-10 rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white">{conflito.livres === 1 ? 'Lançar só para o outro' : `Lançar para os outros ${conflito.livres}`}</button>}</div>}
      <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm">{dias ? <strong>{textoDias(dias)}</strong> : 'Escolha as datas'}{!pessoaId && ` · ${marcados.size} ${marcados.size === 1 ? 'escolhido' : 'escolhidos'}`}</p>
        <div className="flex gap-2"><button type="button" onClick={voltar} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button disabled={salvando || !ids.length} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Salvando...' : 'Salvar'}</button></div></div>
    </div>
  </form>
}
