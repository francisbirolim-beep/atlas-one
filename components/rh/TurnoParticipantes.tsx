'use client'
import { useMemo, useState } from 'react'
import { correspondeBuscaAtlas } from '@/lib/buscaAtlas'
import { resumoJornada, rotuloHorario, type Jornada, type Turno } from '@/lib/rhJornada'
import { campoRH } from './EditorSemana'
import { apiRH, mensagemErro } from './apiRH'

export type FuncionarioTurno = { id: string; nome: string; cargo?: string | null; setor?: string | null }

/** Escolhe quem vai fazer o turno e lança o horário de todos de uma vez. */
export default function TurnoParticipantes({ turno, funcionarios, jornadas, inicioSugerido, aoSalvar, voltar }: { turno: Turno; funcionarios: FuncionarioTurno[]; jornadas: Jornada[]; inicioSugerido: string; aoSalvar: (quantos: number) => Promise<void>; voltar: () => void }) {
  const ultima = useMemo(() => {
    const m = new Map<string, Jornada>()
    for (const j of jornadas) { const x = m.get(j.rh_pessoa_id); if (!x || j.vigente_desde > x.vigente_desde) m.set(j.rh_pessoa_id, j) }
    return m
  }, [jornadas])
  const igual = (j?: Jornada) => !!j && j.turno_id === turno.id && j.tolerancia_min === turno.tolerancia_min && JSON.stringify(j.dias.map(d => [d.trabalha, d.entrada, d.saida, d.intervalo_min, d.intervalo_inicio])) === JSON.stringify(turno.dias.map(d => [d.trabalha, d.entrada, d.saida, d.intervalo_min, d.intervalo_inicio]))
  // Quem já é do turno, mas com o horário antigo, vem marcado.
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set(funcionarios.filter(f => { const j = ultima.get(f.id); return j?.turno_id === turno.id && !igual(j) }).map(f => f.id)))
  const [busca, setBusca] = useState(''), [desde, setDesde] = useState(inicioSugerido), [erro, setErro] = useState(''), [salvando, setSalvando] = useState(false)
  const visiveis = funcionarios.filter(f => correspondeBuscaAtlas(busca, f.nome, f.cargo, f.setor)), livres = visiveis.filter(f => !igual(ultima.get(f.id)))
  const todos = livres.length > 0 && livres.every(f => marcados.has(f.id))
  const alternar = (ids: string[], sim: boolean) => setMarcados(m => { const n = new Set(m); for (const id of ids) if (sim) n.add(id); else n.delete(id); return n })
  const trocas = [...marcados].filter(id => jornadas.some(j => j.rh_pessoa_id === id && j.vigente_desde === desde)).length
  async function salvar(e: React.FormEvent) {
    e.preventDefault(); setErro(''); setSalvando(true)
    try { const r = await apiRH<{ gravados: number }>('jornadas/lote', 'POST', { turno_id: turno.id, vigente_desde: desde, pessoas: [...marcados] }); await aoSalvar(r.gravados) }
    catch (x) { setErro(mensagemErro(x)) } finally { setSalvando(false) }
  }
  return <form onSubmit={salvar} className="space-y-3">
    <div className="rounded-xl bg-slate-50 p-3"><p className="font-semibold">Quem vai fazer o turno {turno.nome}?</p><p className="text-xs text-slate-600">{resumoJornada(turno.dias)}</p></div>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-xs font-semibold">Começa a valer em<input required type="date" value={desde} onChange={e => setDesde(e.target.value)} className={campoRH} /></label>
      <label className="text-xs font-semibold">Pesquisar funcionário<input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome, cargo ou setor" className={campoRH} /></label>
    </div>
    <label className="flex min-h-10 items-center gap-3 rounded-xl border px-3 text-sm font-semibold"><input type="checkbox" className="h-5 w-5" disabled={!livres.length} checked={todos} onChange={e => alternar(livres.map(f => f.id), e.target.checked)} />{busca ? 'Marcar todos da pesquisa' : 'Marcar todos'} ({livres.length})</label>
    <ul className="divide-y rounded-xl border">{visiveis.map(f => { const j = ultima.get(f.id), ja = igual(j); return <li key={f.id}><label className="flex min-h-12 items-center gap-3 p-3"><input type="checkbox" className="h-5 w-5 shrink-0" disabled={ja} checked={ja || marcados.has(f.id)} onChange={e => alternar([f.id], e.target.checked)} /><span className="min-w-0"><span className="block break-words text-sm font-semibold">{f.nome}</span><span className="block text-xs text-slate-600">{ja ? 'Já está neste turno' : j ? `Hoje: ${rotuloHorario(j)}` : 'Sem horário definido'}</span></span></label></li> })}
      {!visiveis.length && <li className="p-4 text-center text-sm text-slate-600">Nenhum funcionário encontrado.</li>}</ul>
    <p className="text-xs text-slate-600">Não achou alguém? Só aparece aqui quem está no cadastro como Funcionário e ativo.</p>
    {trocas > 0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{trocas === 1 ? '1 funcionário já tem' : `${trocas} funcionários já têm`} horário lançado para esta data. Ele será trocado por este turno.</p>}
    <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t bg-white py-3"><p className="text-sm"><strong>{marcados.size}</strong> {marcados.size === 1 ? 'escolhido' : 'escolhidos'}</p>
      <div className="flex gap-2"><button type="button" onClick={voltar} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button disabled={salvando || !marcados.size} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Salvando...' : 'Aplicar turno'}</button></div></div>
  </form>
}
