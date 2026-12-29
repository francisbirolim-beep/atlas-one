'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { apiPonto, mensagem } from '@/components/ponto/apiPonto'
import FolhaPonto, { AvisoTeste, diaBR, EscolherMes, LinhaBatida } from '@/components/ponto/FolhaPonto'
import ConfigLembretes from '@/components/ponto/ConfigLembretes'
import DiaSemBatida from '@/components/ponto/DiaSemBatida'
import ParticipantesPonto from '@/components/ponto/ParticipantesPonto'
import CartaoJustificativa from '@/components/ponto/CartaoJustificativa'
import type { Justificativa } from '@/lib/rhJustificativa'
import type { FolhaMes, ItemPonto } from '@/lib/rhPonto'

type Membro = { rh_pessoa_id: string; nome: string; ativo: boolean; proprio: boolean; folha: FolhaMes }
type Dados = { mes: string; hoje: string; ehMaster: boolean; equipe: Membro[]; justificativas?: Justificativa[] }
type Aba = 'pendentes' | 'folha' | 'participantes'

export default function EquipePonto() {
  const [dados, setDados] = useState<Dados | null>(null), [mes, setMes] = useState(''), [aba, setAba] = useState<Aba>('pendentes'), [pessoa, setPessoa] = useState(''), [erro, setErro] = useState(''), [salvando, setSalvando] = useState('')
  const [recusa, setRecusa] = useState<{ item: ItemPonto; nome: string } | null>(null), [motivo, setMotivo] = useState('')
  const pedido = useRef(0)
  const carregar = useCallback(async (m: string) => {
    const n = ++pedido.current
    try { const d = await apiPonto<Dados>('/equipe' + (m ? '?mes=' + m : '')); if (n === pedido.current) { setDados(d); setErro('') } }
    catch (e) { if (n === pedido.current) setErro(mensagem(e)) }
  }, [])
  useEffect(() => { void carregar(mes) }, [carregar, mes])
  async function decidir(id: string, decisao: 'aprovada' | 'recusada', texto = '') {
    setSalvando(id); setErro('')
    try { await apiPonto('/decisao', 'POST', { marcacao_id: id, decisao, motivo: texto }); setRecusa(null); setMotivo(''); await carregar(mes) }
    catch (e) { setErro(mensagem(e)) } finally { setSalvando('') }
  }
  const pendentes = (dados?.equipe || []).flatMap(p => p.folha.dias.flatMap(d => d.itens.filter(i => i.status === 'pendente').map(item => ({ p, data: d.data, item })))).sort((a, b) => a.data.localeCompare(b.data) || a.item.nsr - b.item.nsr)
  const semBatida = (dados?.equipe || []).flatMap(p => p.folha.dias.filter(d => d.situacao === 'sem_marcacao' && !d.a_validar).map(d => ({ p, data: d.data }))).sort((a, b) => a.data.localeCompare(b.data))
  const aValidar = (dados?.justificativas || []).filter(j => j.situacao === 'pendente'), respondidas = (dados?.justificativas || []).filter(j => j.situacao !== 'pendente')
  const escolhida = dados?.equipe.find(p => p.rh_pessoa_id === pessoa) || dados?.equipe[0]
  const abas: [Aba, string][] = [['pendentes', `Pendentes (${pendentes.length + semBatida.length + aValidar.length})`], ['folha', 'Folha'], ...(dados?.ehMaster ? [['participantes', 'Pessoas'] as [Aba, string]] : [])]
  return <main className="min-h-screen bg-slate-50 p-4 pb-28 sm:p-6"><div className="mx-auto max-w-3xl space-y-4">
    <header className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-600">Atlas Ponto</p><h1 className="text-2xl font-bold text-slate-900">Ponto da equipe</h1></div><Link href="/ponto" className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">Meu ponto</Link></header>
    <AvisoTeste />
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {!dados && !erro && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="animate-spin" size={17} />Carregando a equipe...</p>}
    {dados && <>
      <nav aria-label="Partes do ponto" className="flex gap-1 rounded-xl border bg-white p-1">{abas.map(([id, t]) => <button key={id} aria-pressed={aba === id} onClick={() => setAba(id)} className={`min-h-11 min-w-0 flex-1 rounded-lg px-1 text-sm font-bold ${aba === id ? 'bg-blue-900 text-white' : 'text-slate-700'}`}>{t}</button>)}</nav>
      {aba !== 'participantes' && <EscolherMes mes={mes || dados.mes} hoje={dados.hoje} mudar={setMes} />}
      {aba === 'pendentes' && <section className="space-y-3">
        <p className="text-xs text-slate-600">Hora trabalhada precisa contar, mesmo sem combinar antes. Recuse só quando a pessoa não estava trabalhando.</p>
        {aValidar.length > 0 && <h2 className="font-bold text-slate-900">Justificativas a validar ({aValidar.length})</h2>}
        {aValidar.map(j => <CartaoJustificativa key={j.id} j={j} validar trava={!!j.proprio && !dados.ehMaster} aoMudar={() => carregar(mes)} />)}
        {aValidar.length > 0 && pendentes.length > 0 && <h2 className="pt-2 font-bold text-slate-900">Batidas a conferir ({pendentes.length})</h2>}
        {pendentes.map(({ p, data, item }) => { const trava = p.proprio && !dados.ehMaster; return <article key={item.id} className="rounded-xl border bg-white p-3">
          <h2 className="font-bold text-slate-900">{p.nome}</h2><p className="text-xs text-slate-600">{diaBR(data)}</p><ul><LinhaBatida item={item} /></ul>
          {trava ? <p className="text-xs text-slate-600">Esta batida é sua. Outra pessoa precisa decidir.</p> : <div className="flex gap-2"><button disabled={!!salvando} onClick={() => { setMotivo(''); setRecusa({ item, nome: p.nome }) }} className="min-h-11 flex-1 rounded-lg border text-sm font-bold disabled:opacity-60">Recusar</button><button disabled={!!salvando} onClick={() => void decidir(item.id, 'aprovada')} className="min-h-11 flex-1 rounded-lg bg-blue-900 text-sm font-bold text-white disabled:opacity-60">{salvando === item.id ? 'Gravando...' : 'Aprovar'}</button></div>}
        </article> })}
        {semBatida.length > 0 && <h2 className="pt-2 font-bold text-slate-900">Dias sem batida ({semBatida.length})</h2>}
        {semBatida.map(({ p, data }) => <DiaSemBatida key={p.rh_pessoa_id + data} pessoaId={p.rh_pessoa_id} nome={p.nome} data={data} trava={p.proprio && !dados.ehMaster} aoMudar={() => carregar(mes)} />)}
        {respondidas.length > 0 && <details className="rounded-xl border bg-white p-3"><summary className="min-h-9 cursor-pointer text-sm font-bold">Justificativas respondidas neste mês ({respondidas.length})</summary><div className="mt-2 space-y-2">{respondidas.map(j => <CartaoJustificativa key={j.id} j={j} validar trava={!!j.proprio && !dados.ehMaster} aoMudar={() => carregar(mes)} />)}</div></details>}
        {!pendentes.length && !semBatida.length && !aValidar.length && <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Nada pendente neste mês. {dados.equipe.length ? <>Aqui só aparece batida esperando conferência. No ponto hoje: <strong>{dados.equipe.filter(p => p.ativo).map(p => p.nome).join(', ') || 'ninguém'}</strong>. A folha de cada um está em Folha.</> : 'Ninguém está no ponto ainda.'}</p>}
      </section>}
      {aba === 'folha' && (escolhida ? <section className="space-y-3"><label className="block text-xs font-semibold text-slate-600">Colaborador<select value={escolhida.rh_pessoa_id} onChange={e => setPessoa(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base">{dados.equipe.map(p => <option key={p.rh_pessoa_id} value={p.rh_pessoa_id}>{p.nome}{p.ativo ? '' : ' (saiu do teste)'}</option>)}</select></label><Link href={`/ponto/espelho?mes=${dados.mes}&pessoa=${escolhida.rh_pessoa_id}`} className="inline-flex min-h-11 items-center rounded-lg border bg-white px-4 text-sm font-bold">Abrir para imprimir</Link><FolhaPonto folha={escolhida.folha} /></section> : <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Ninguém participa do teste ainda.</p>)}
      {aba === 'participantes' && dados.ehMaster && <div className="space-y-3"><ParticipantesPonto aoMudar={() => carregar(mes)} /><ConfigLembretes /></div>}
    </>}
    {recusa && <div role="dialog" aria-modal="true" aria-label="Recusar batida" className="fixed inset-0 !m-0 z-[90] overflow-y-auto bg-slate-950/60 p-4"><form onSubmit={e => { e.preventDefault(); void decidir(recusa.item.id, 'recusada', motivo) }} className="mx-auto mt-10 max-w-md space-y-3 rounded-2xl bg-white p-4">
      <h2 className="text-lg font-bold">Recusar batida de {recusa.nome}</h2><ul><LinhaBatida item={recusa.item} /></ul>
      <p className="text-sm text-slate-700">{recusa.item.previsto === null ? 'Esta batida deixa de contar na folha.' : 'A folha passa a usar o horário previsto.'} A batida original continua guardada, e a pessoa vê o motivo.</p>
      <label className="block text-xs font-semibold">Motivo<textarea required minLength={5} maxLength={300} rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base" /></label>
      {erro && <p role="alert" className="text-sm text-red-800">{erro}</p>}
      <div className="flex gap-2"><button type="button" onClick={() => setRecusa(null)} className="min-h-11 flex-1 rounded-lg border text-sm font-bold">Voltar</button><button disabled={!!salvando} className="min-h-11 flex-1 rounded-lg bg-red-700 text-sm font-bold text-white disabled:opacity-60">{salvando ? 'Gravando...' : 'Recusar'}</button></div>
    </form></div>}
  </div></main>
}
