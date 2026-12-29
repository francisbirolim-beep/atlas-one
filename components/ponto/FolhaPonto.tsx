'use client'
import { useState } from 'react'
import { formatarMinutos } from '@/lib/rhJornada'
import { abrirFoto, mensagem } from './apiPonto'
import FotoBatida from './FotoBatida'
import { horaMin, textoSituacao, type DiaPonto, type FolhaMes, type ItemPonto } from '@/lib/rhPonto'

const COR: Record<string, string> = { ok: 'bg-emerald-50 text-emerald-800', pendente: 'bg-amber-100 text-amber-900', incompleto: 'bg-red-50 text-red-800', sem_marcacao: 'bg-red-50 text-red-800', andamento: 'bg-blue-50 text-blue-800', afastado: 'bg-violet-50 text-violet-900', falta: 'bg-red-50 text-red-800' }
const STATUS: Record<ItemPonto['status'], string> = { normal: '', registrada: '', pendente: 'Pendente', aprovada: 'Aprovada', recusada: 'Corrigida' }
const semana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' })
export const diaBR = (d: string) => `${semana.format(new Date(d + 'T12:00:00Z')).replace('.', '')}, ${d.slice(8)}/${d.slice(5, 7)}`
export const saldoTexto = (m: number) => m === 0 ? '0min' : (m > 0 ? '+' : '−') + formatarMinutos(Math.abs(m))
export const nomeMes = (mes: string) => new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(mes + '-15T12:00:00Z'))

export function AvisoTeste() {
  return <p role="note" className="rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 p-3 text-sm text-amber-950"><strong>MODO DE TESTE.</strong> Não vale como ponto oficial. Continue batendo o ponto no sistema que a empresa já usa.</p>
}
export function EscolherMes({ mes, hoje, mudar }: { mes: string; hoje: string; mudar: (m: string) => void }) {
  return <label className="block text-xs font-semibold text-slate-600">Mês<input type="month" value={mes} max={hoje.slice(0, 7)} onChange={e => e.target.value && mudar(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:w-56" /></label>
}
export function LinhaBatida({ item, comFoto = false }: { item: ItemPonto; comFoto?: boolean }) {
  const mudou = item.considerado !== item.real, [erro, setErro] = useState('')
  return <li className={'py-2 text-sm' + (comFoto ? ' flex gap-3' : '')}>{comFoto && (item.tem_foto ? <FotoBatida id={item.id} nome={`${item.tipo} às ${horaMin(item.real)}`} /> : <span className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-slate-100 text-center text-[11px] text-slate-600">Sem foto</span>)}<div className="min-w-0 flex-1">
    <div className="flex items-center justify-between gap-2"><span className="min-w-0 text-slate-700">{item.tipo}</span><span className="flex shrink-0 items-center gap-2">{STATUS[item.status] && <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${item.status === 'pendente' ? 'bg-amber-100 text-amber-900' : item.status === 'recusada' ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>{STATUS[item.status]}</span>}<strong className="tabular-nums">{horaMin(item.real)}</strong></span></div>
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">{!(item.status === 'pendente' && item.alertas.includes(item.local)) && <span className="break-words">{item.local}</span>}{item.tem_foto && !comFoto && <button type="button" onClick={() => { setErro(''); abrirFoto(item.id).catch(e => setErro(mensagem(e))) }} className="min-h-8 font-bold underline">Ver foto</button>}</p>
    {item.status === 'pendente' && !!item.alertas.length && <p className="mt-1 inline-block rounded-lg bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900">{item.alertas.join(' · ')}</p>}
    {erro && <p role="alert" className="text-xs text-red-800">{erro}</p>}
    {(item.status === 'recusada' || item.status === 'pendente' || mudou) && <p className="text-xs text-slate-600">{item.status === 'recusada' ? `Na folha: ${item.considerado === null ? 'não conta' : horaMin(item.considerado)}. A batida original continua guardada.` : item.status === 'pendente' ? item.previsto === null ? 'Sem horário previsto para esta batida.' : `Previsto: ${horaMin(item.previsto)}` : `Dentro da tolerância, conta ${horaMin(item.considerado)}.`}</p>}
    {item.endereco && <p className="break-words text-xs text-slate-600">Perto de {item.endereco}</p>}
    {item.justificativa && <p className="break-words text-xs text-slate-700">Justificativa: <strong>{item.justificativa}</strong></p>}
    {item.enviada_em && <p className="text-xs text-slate-600">Feita sem internet, chegou em {new Date(item.enviada_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}.</p>}
    {item.decidido_por && <p className="break-words text-xs text-slate-600">{item.motivo ? `Motivo: ${item.motivo}. ` : ''}Por {item.decidido_por}.</p>}
  </div></li>
}
export function CartaoDia({ dia, titulo, comFoto }: { dia: DiaPonto; titulo?: string; comFoto?: boolean }) {
  return <article className="rounded-xl border bg-white p-3">
    <div className="flex items-center justify-between gap-2"><h3 className="font-bold capitalize text-slate-900">{titulo || diaBR(dia.data)}</h3><span className={`rounded-full px-2 py-0.5 text-right text-xs font-bold ${dia.a_validar ? COR.pendente : COR[dia.situacao] || 'bg-slate-100 text-slate-700'}`}>{dia.a_validar && ['sem_marcacao', 'andamento', 'falta', 'incompleto'].includes(dia.situacao) ? 'A validar' : textoSituacao(dia)}</span></div>
    {!!dia.itens.length && <ul className="mt-1 divide-y">{dia.itens.map(i => <LinhaBatida key={i.id} item={i} comFoto={comFoto} />)}</ul>}
    {dia.saldo === null && dia.trabalhado > 0 && <p className="mt-1 border-t pt-2 text-xs text-slate-700">Somado até agora {formatarMinutos(dia.trabalhado)}{dia.previsto ? ` de ${formatarMinutos(dia.previsto)}` : ''}</p>}
    {dia.saldo !== null && <p className="mt-1 border-t pt-2 text-xs text-slate-700">Trabalhado {formatarMinutos(dia.trabalhado)} · previsto {formatarMinutos(dia.previsto)} · {dia.abonado ? `justificado ${formatarMinutos(dia.abonado)} · ` : ''}saldo <strong>{saldoTexto(dia.saldo)}</strong></p>}
  </article>
}
export default function FolhaPonto({ folha }: { folha: FolhaMes }) {
  const r = folha.resumo, [filtro, setFiltro] = useState('todos')
  const FILTROS: [string, string, (d: DiaPonto) => boolean][] = [['todos', 'Todos', () => true], ['pendentes', 'Pendentes', d => !!d.a_validar || d.itens.some(i => i.status === 'pendente')], ['recusadas', 'Corrigidas', d => d.itens.some(i => i.status === 'recusada')], ['offline', 'Sem internet', d => d.itens.some(i => !!i.enviada_em)], ['faltas', 'Faltas', d => ['falta', 'sem_marcacao'].includes(d.situacao)]]
  const dias = folha.dias.filter(FILTROS.find(f => f[0] === filtro)![2])
  return <div className="space-y-3">
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['Trabalhado', formatarMinutos(r.trabalhado)], ['Saldo', saldoTexto(r.saldo)], ['Pendentes', r.pendentes], ['Dias a conferir', r.conferir]].map(([t, v]) => <div key={t} className="rounded-xl border bg-white p-3"><dt className="text-xs text-slate-600">{t}</dt><dd className="text-lg font-bold tabular-nums text-slate-900">{v}</dd></div>)}</dl>
    <p className="text-xs text-slate-600">Trabalhado e saldo {r.fechados === 1 ? 'somam só o dia fechado' : `somam só os ${r.fechados} dias fechados`}. Férias, folga, feriado, atestado e falta justificada não tiram hora. Falta tira.</p>
    {r.faltas > 0 && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900"><strong>{r.faltas === 1 ? '1 falta sem justificativa aceita' : `${r.faltas} faltas sem justificativa aceita`} neste mês.</strong> Além das horas do dia, a falta pode tirar o descanso pago da semana (Lei 605/1949, art. 6º) e, passando de 5 no período das férias, reduzir os dias de férias (CLT, art. 130). O desconto em dinheiro é conferido com o contador.</p>}
    {folha.dias.length > 0 && <div role="group" aria-label="Filtrar dias" className="flex flex-wrap gap-2">{FILTROS.map(([id, t]) => <button key={id} aria-pressed={filtro === id} onClick={() => setFiltro(id)} className={`min-h-10 rounded-full border px-3 text-xs font-bold ${filtro === id ? 'border-blue-900 bg-blue-900 text-white' : 'bg-white text-slate-700'}`}>{t}</button>)}</div>}
    {folha.dias.length > 0 && !dias.length && <p className="rounded-xl border bg-white p-5 text-center text-sm text-slate-600">Nenhum dia neste filtro.</p>}
    {[...dias].reverse().map(d => <CartaoDia key={d.data} dia={d} />)}
    {!folha.dias.length && <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-600">Nenhuma batida neste mês.</p>}
  </div>
}
