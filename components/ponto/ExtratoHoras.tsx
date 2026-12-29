'use client'
import { useRef, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { formatarMinutos } from '@/lib/rhJornada'
import { foiEstornado, minutosDo, TEXTO_LANCAMENTO, type LancamentoBanco, type MesBanco, type SaldoBanco } from '@/lib/rhBancoHoras'
import { apiPonto, abrirRecibo, mensagem } from './apiPonto'
import { nomeMes, saldoTexto } from './FolhaPonto'

export type DadosHoras = { saldo: SaldoBanco | null; meses: MesBanco[]; lancamentos: LancamentoBanco[] }
const br = (d: string) => d.slice(0, 10).split('-').reverse().join('/')
const quando = (d: string) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })
export const botaoHoras = 'inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-center text-sm font-bold disabled:opacity-60', AZUL = ' border-blue-900 bg-blue-900 text-white'

export function CartoesHoras({ s }: { s: SaldoBanco }) {
  const l: [string, string, string][] = [['Hora extra', saldoTexto(s.extra), s.extra < 0 ? 'horas a menos' : 'confirmada, sem pagar'], ['Banco de horas', saldoTexto(s.banco), 'para tirar folga'], ...(s.dias_a_validar ? [['A validar', saldoTexto(s.a_validar), s.dias_a_validar === 1 ? '1 dia esperando o RH' : `${s.dias_a_validar} dias esperando o RH`] as [string, string, string]] : [])]
  return <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">{l.map(([t, v, d]) => <div key={t} className={'min-w-0 rounded-lg p-3 ' + (t === 'A validar' ? 'bg-amber-50' : 'bg-slate-50')}><dt className="text-xs text-slate-600">{t}</dt><dd className="text-lg font-bold tabular-nums text-slate-900">{v}</dd><dd className="text-xs text-slate-600">{d}</dd></div>)}</dl>
}
/** Saldo, lançamentos e mês a mês. Com aoMudar é a visão do RH: guarda recibo e estorna. */
export default function ExtratoHoras({ dados, trava = false, aoMudar }: { dados: DadosHoras; trava?: boolean; aoMudar?: () => Promise<void> }) {
  const [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(''), [estornar, setEstornar] = useState(''), [motivo, setMotivo] = useState(''), chave = useRef(''), s = dados.saldo
  if (!s) return null
  async function fazer(id: string, f: () => Promise<unknown>) { setOcupado(id); setErro(''); try { await f(); await aoMudar?.(); setEstornar(''); setMotivo('') } catch (e) { setErro(mensagem(e)) } finally { setOcupado('') } }
  const guardar = (l: LancamentoBanco, a: File) => fazer('g' + l.id, async () => {
    if (a.size > 20 * 1024 * 1024) throw new Error('O arquivo passa de 20 MB.')
    const p = await apiPonto<{ path: string; token: string }>('/banco', 'POST', { acao: 'preparar', lancamento: l.id, mime: a.type }), up = await supabase.storage.from('rh-documentos').uploadToSignedUrl(p.path, p.token, a, { contentType: a.type, upsert: false })
    if (up.error) throw new Error('O arquivo não foi enviado. Tente de novo.')
    await apiPonto('/banco', 'POST', { acao: 'assinado', lancamento: l.id, path: p.path, arquivo_nome: a.name })
  })
  return <div className="space-y-3 text-sm"><CartoesHoras s={s} />
    {s.dias_a_resolver > 0 && <p className="text-xs text-slate-600">{s.dias_a_resolver === 1 ? '1 dia ainda não entrou' : `${s.dias_a_resolver} dias ainda não entraram`} na soma: falta batida ou horário.</p>}
    {erro && <p role="alert" className="rounded-lg bg-red-50 p-2 text-red-800">{erro}</p>}
    {dados.lancamentos.length > 0 && <div><h3 className="font-bold text-slate-900">Pagamentos, folgas e transferências</h3><ul className="divide-y">{[...dados.lancamentos].reverse().map(l => { const desfeito = foiEstornado(l, dados.lancamentos), estorno = l.tipo === 'estorno'; return <li key={l.id} className="py-2">
      <div className="flex items-start justify-between gap-2"><span className={'min-w-0 font-semibold ' + (desfeito ? 'text-slate-600 line-through' : 'text-slate-900')}>{TEXTO_LANCAMENTO[l.tipo]}</span><strong className="shrink-0 tabular-nums">{formatarMinutos(minutosDo(l))}</strong></div>
      <p className="break-words text-xs text-slate-600">{l.data_folga ? `Folga de ${br(l.data_folga)}` : l.tipo === 'pagamento' ? `Holerite de ${nomeMes(l.competencia)}` : nomeMes(l.competencia)} · {quando(l.created_at)} · por {l.criado_por_nome}{desfeito ? ' · estornado' : ''}{l.observacao ? ` · ${l.observacao}` : ''}</p>
      {!estorno && !desfeito && <div className="mt-1 flex flex-wrap gap-2"><Link href={'/ponto/espelho?recibo=' + l.id} className={botaoHoras}>Recibo</Link>{l.tem_recibo && <button onClick={() => abrirRecibo(l.id).catch(e => setErro(mensagem(e)))} className={botaoHoras}>Ver assinado</button>}
        {aoMudar && !trava && <><label className={botaoHoras + ' cursor-pointer'}>{ocupado === 'g' + l.id ? 'Enviando...' : l.tem_recibo ? 'Trocar assinado' : 'Guardar assinado'}<input type="file" disabled={!!ocupado} accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={e => { const a = e.target.files?.[0]; e.target.value = ''; if (a) void guardar(l, a) }} /></label><button disabled={!!ocupado} onClick={() => { setEstornar(l.id); setMotivo(''); chave.current = crypto.randomUUID() }} className={botaoHoras}>Estornar</button></>}</div>}
      {estornar === l.id && <form onSubmit={e => { e.preventDefault(); void fazer('e' + l.id, () => apiPonto('/banco', 'POST', { acao: 'estornar', id: chave.current, lancamento: l.id, motivo })) }} className="mt-2 space-y-2"><label className="block text-xs font-semibold">Motivo do estorno<input required minLength={5} maxLength={300} value={motivo} onChange={e => setMotivo(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-base" /></label><div className="flex gap-2"><button type="button" onClick={() => setEstornar('')} className={botaoHoras + ' flex-1'}>Voltar</button><button disabled={!!ocupado} className={botaoHoras + ' flex-1' + AZUL}>Estornar</button></div></form>}
    </li> })}</ul></div>}
    <details><summary className="min-h-9 cursor-pointer font-bold">Mês a mês</summary><ul className="divide-y">{[...dados.meses].reverse().map(m => <li key={m.mes} className="flex justify-between gap-2 py-2"><span className="capitalize">{nomeMes(m.mes)}<span className="block text-xs normal-case text-slate-600">{m.fechada ? 'Folha fechada' : m.dias_a_validar ? `${saldoTexto(m.a_validar)} a validar` : 'Em aberto'}</span></span><strong className="tabular-nums">{saldoTexto(m.confirmado)}</strong></li>)}</ul></details>
  </div>
}
