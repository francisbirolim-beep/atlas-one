'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { abrirFolhaAssinada, apiPonto, mensagem } from './apiPonto'
import { nomeMes } from './FolhaPonto'
import { situacaoFolha, type FolhaFechada } from './MinhasFolhas'

type Pessoa = { rh_pessoa_id: string; nome: string; falta: string[]; folha: FolhaFechada | null; mudou: boolean }
const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
/** O RH fecha, imprime, guarda a folha assinada e, se precisar corrigir, reabre com motivo. */
export default function FechamentoMes({ mes }: { mes: string }) {
  const [d, setD] = useState<{ mes: string; terminou: boolean; pessoas: Pessoa[] } | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [ocupado, setOcupado] = useState(''), [reabrir, setReabrir] = useState(''), [motivo, setMotivo] = useState('')
  const carregar = useCallback(async () => { setD(await apiPonto('/fechamento?mes=' + mes)); setErro('') }, [mes])
  useEffect(() => { setD(null); setAviso(''); carregar().catch(e => setErro(mensagem(e))) }, [carregar])
  async function fazer(chave: string, f: () => Promise<string>) { setOcupado(chave); setErro(''); setAviso(''); try { const t = await f(); await carregar(); setAviso(t); setReabrir(''); setMotivo('') } catch (e) { setErro(mensagem(e)) } finally { setOcupado('') } }
  const fechar = (pessoa?: string) => fazer('fechar' + (pessoa || ''), async () => { const r = await apiPonto<{ fechadas: number }>('/fechamento', 'POST', { acao: 'fechar', mes, pessoa }); return pessoa ? 'Folha fechada.' : `${r.fechadas} ${r.fechadas === 1 ? 'folha fechada' : 'folhas fechadas'}.` })
  const guardar = (f: FolhaFechada, arquivo: File) => fazer('guardar' + f.id, async () => {
    if (arquivo.size > 20 * 1024 * 1024) throw new Error('O arquivo passa de 20 MB.')
    const p = await apiPonto<{ path: string; token: string }>('/fechamento', 'POST', { acao: 'preparar', id: f.id, mime: arquivo.type })
    const up = await supabase.storage.from('rh-documentos').uploadToSignedUrl(p.path, p.token, arquivo, { contentType: arquivo.type, upsert: false })
    if (up.error) throw new Error('O arquivo não foi enviado. Tente de novo.')
    await apiPonto('/fechamento', 'POST', { acao: 'assinada', id: f.id, path: p.path, arquivo_nome: arquivo.name }); return 'Folha assinada guardada nos documentos da pessoa.'
  })
  const botao = 'inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border px-3 text-center text-sm font-bold disabled:opacity-60', prontas = d?.pessoas.filter(p => !p.folha && !p.falta.length).length || 0, fechadas = d?.pessoas.filter(p => p.folha).length || 0
  return <section className="space-y-3">
    <p className="text-xs text-slate-600">No dia 1º o Atlas fecha sozinho o mês anterior de quem não tem nada a resolver. Depois é imprimir, assinar e guardar aqui a foto da folha assinada.</p>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}{aviso && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{aviso}</p>}
    {!d && !erro && <p className="text-sm text-slate-600">Carregando...</p>}
    {d && !d.terminou && <p className="rounded-xl border bg-white p-3 text-sm text-slate-700">{nomeMes(d.mes)} ainda não terminou. Veja abaixo o que já dá para resolver.</p>}
    {d && d.terminou && <div className="flex flex-wrap gap-2">{prontas > 0 && <button disabled={!!ocupado} onClick={() => void fechar()} className={botao + ' border-blue-900 bg-blue-900 text-white'}>{ocupado === 'fechar' ? 'Fechando...' : `Fechar as prontas (${prontas})`}</button>}{fechadas > 0 && <Link href={`/ponto/espelho?mes=${d.mes}&todas=1`} className={botao}>Imprimir todas ({fechadas})</Link>}</div>}
    {d?.pessoas.map(p => <article key={p.rh_pessoa_id} className="rounded-xl border bg-white p-3 text-sm">
      <div className="flex items-start justify-between gap-2"><h3 className="min-w-0 break-words font-bold text-slate-900">{p.nome}</h3><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${p.folha?.assinada_em ? 'bg-emerald-50 text-emerald-800' : p.folha?.contestada_em || p.falta.length ? 'bg-amber-100 text-amber-900' : 'bg-blue-50 text-blue-800'}`}>{p.folha ? situacaoFolha(p.folha) : p.falta.length ? 'Falta resolver' : d.terminou ? 'Pronta para fechar' : 'Em dia'}</span></div>
      {p.falta.length > 0 && <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-700">{p.falta.map(x => <li key={x}>{x}</li>)}</ul>}
      {p.folha && <><p className="mt-1 text-xs text-slate-600">Fechada em {quando(p.folha.fechada_em)} por {p.folha.fechada_por_nome}{p.folha.versao > 1 ? ` · versão ${p.folha.versao}` : ''}{p.folha.conferida_em ? ` · conferida pelo colaborador em ${quando(p.folha.conferida_em)}` : ''}</p>
        {p.folha.contestacao && <p className="mt-1 break-words rounded-lg bg-amber-50 p-2 text-amber-950"><strong>Pediu correção:</strong> {p.folha.contestacao}</p>}
        {p.mudou && <p className="mt-1 rounded-lg bg-amber-50 p-2 text-xs text-amber-950">Algo mudou no ponto depois do fechamento. A folha fechada continua como estava; reabra para atualizar.</p>}
        <div className="mt-2 flex flex-wrap gap-2"><Link href={'/ponto/espelho?folha=' + p.folha.id} className={botao}>Abrir e imprimir</Link>{p.folha.tem_arquivo && <button onClick={() => abrirFolhaAssinada(p.folha!.id).catch(e => setErro(mensagem(e)))} className={botao}>Ver assinada</button>}
          <label className={botao + ' cursor-pointer' + (p.folha.assinada_em ? '' : ' border-blue-900 bg-blue-900 text-white')}>{ocupado === 'guardar' + p.folha.id ? 'Enviando...' : p.folha.assinada_em ? 'Trocar arquivo' : 'Guardar assinada'}<input type="file" disabled={!!ocupado} accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={e => { const a = e.target.files?.[0]; e.target.value = ''; if (a) void guardar(p.folha!, a) }} /></label></div>
        {reabrir === p.folha.id ? <form onSubmit={e => { e.preventDefault(); void fazer('reabrir', async () => { await apiPonto('/fechamento', 'POST', { acao: 'reabrir', id: p.folha!.id, motivo }); return 'Folha reaberta. Corrija e feche de novo.' }) }} className="mt-2 space-y-2"><label className="block text-xs font-semibold">Motivo para reabrir<input required minLength={5} maxLength={300} value={motivo} onChange={e => setMotivo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base" /></label><div className="flex gap-2"><button type="button" onClick={() => setReabrir('')} className={botao}>Voltar</button><button disabled={!!ocupado} className={botao + ' border-blue-900 bg-blue-900 text-white'}>Reabrir</button></div></form> : <button onClick={() => { setReabrir(p.folha!.id); setMotivo('') }} className="mt-1 min-h-9 text-xs font-bold underline">Reabrir para corrigir</button>}</>}
      {!p.folha && !p.falta.length && d.terminou && <button disabled={!!ocupado} onClick={() => void fechar(p.rh_pessoa_id)} className={botao + ' mt-2 w-full'}>{ocupado === 'fechar' + p.rh_pessoa_id ? 'Fechando...' : 'Fechar folha'}</button>}
    </article>)}
    {d && !d.pessoas.length && <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Ninguém tem ponto neste mês.</p>}
  </section>
}
