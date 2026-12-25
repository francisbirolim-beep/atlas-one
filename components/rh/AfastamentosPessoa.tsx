'use client'
import { useCallback, useEffect, useState } from 'react'
import type { Afastamento } from '@/lib/rhAfastamento'
import { ListaAfastamentos } from './FeriasFolgas'
import FormAfastamento from './FormAfastamento'
import { apiRH } from './apiRH'

// Carrega à parte: se falhar, horário e documentos continuam funcionando.
export default function AfastamentosPessoa({ pessoaId, podeEditar, aoMudar }: { pessoaId: string; podeEditar: boolean; aoMudar: () => Promise<void> }) {
  const [itens, setItens] = useState<Afastamento[] | null>(null), [novo, setNovo] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { setItens((await apiRH<{ afastamentos: Afastamento[] }>('afastamentos?pessoa=' + pessoaId)).afastamentos); setErro('') }, [pessoaId])
  useEffect(() => { carregar().catch(() => setErro('Férias e folgas não carregaram. O restante do cadastro continua funcionando.')) }, [carregar])
  const mudou = async (t: string) => { await carregar(); await aoMudar(); setNovo(false); setAviso(t) }
  return <section className="space-y-3"><h3 className="font-bold">Férias, folgas e faltas</h3>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {aviso && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
    {novo ? <div className="rounded-xl border p-3"><FormAfastamento pessoaId={pessoaId} voltar={() => setNovo(false)} aoSalvar={t => mudou('Lançado. ' + t)} /></div> : itens && <>
      {itens.length > 0 && <ListaAfastamentos itens={itens} podeEditar={podeEditar} aoMudar={mudou} />}
      {podeEditar ? <button onClick={() => { setAviso(''); setNovo(true) }} className="min-h-10 rounded-lg bg-blue-900 px-4 py-2 text-sm font-bold text-white">Lançar férias ou folga</button> : !itens.length && <p className="text-sm text-slate-600">Nenhum lançamento.</p>}
    </>}
  </section>
}
