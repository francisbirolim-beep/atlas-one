'use client'
import { DIAS_SEMANA, formatarMinutos, minutosSemana, ORDEM_DIAS, voltaAlmoco, type DiaJornada, type Jornada } from '@/lib/rhJornada'
import type { FolhaMes } from '@/lib/rhPonto'
import { saldoTexto } from './FolhaPonto'

const horarios = (d: DiaJornada) => !d.trabalha ? 'Folga' : !d.intervalo_min ? `${d.entrada} às ${d.saida}`
  : d.intervalo_inicio ? `${d.entrada} · ${d.intervalo_inicio} · ${voltaAlmoco(d)} · ${d.saida}` : `${d.entrada} às ${d.saida}, com ${formatarMinutos(d.intervalo_min)} de almoço`
const segunda = (data: string) => { const d = new Date(data + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10) } // segunda-feira da semana

/** A jornada da pessoa e quanto ela já fez. Só conta dia fechado: batida pendente entra depois que o RH confere. */
export default function MinhaJornada({ jornada, folha, hoje }: { jornada: Pick<Jornada, 'dias' | 'tolerancia_min'>; folha: FolhaMes; hoje: string }) {
  const semana = segunda(hoje), dias = folha.dias.filter(d => d.data >= semana && d.data <= hoje), feito = dias.reduce((t, d) => t + d.trabalhado, 0), total = minutosSemana(jornada.dias)
  const pendentes = folha.resumo.pendentes, saldo = folha.resumo.saldo, atual = new Date(hoje + 'T12:00:00Z').getUTCDay()
  // Semana que começou no mês passado: a folha aberta é só deste mês.
  const parcial = semana < hoje.slice(0, 8) + '01'
  // Dias seguidos com o mesmo horário viram uma linha só.
  const linhas: { de: number; ate: number; texto: string; tem: boolean }[] = []
  for (const i of ORDEM_DIAS) { const texto = horarios(jornada.dias[i]), u = linhas[linhas.length - 1]; if (u && u.texto === texto) { u.ate = i; u.tem ||= i === atual } else linhas.push({ de: i, ate: i, texto, tem: i === atual }) }
  return <section className="rounded-xl border bg-white p-4 text-sm"><h2 className="font-bold text-slate-900">Minha jornada</h2>
    <p className="text-slate-700">{formatarMinutos(total)} por semana · tolerância de {jornada.tolerancia_min} min em cada batida</p>
    <dl className="mt-2 divide-y">{linhas.map(l => <div key={l.de} className="flex flex-wrap justify-between gap-x-3 py-2"><dt className={l.tem ? 'font-bold text-slate-900' : 'text-slate-600'}>{l.de === l.ate ? DIAS_SEMANA[l.de] : `${DIAS_SEMANA[l.de]} a ${DIAS_SEMANA[l.ate].toLowerCase()}`}</dt><dd className="tabular-nums text-slate-900">{l.texto}</dd></div>)}</dl>
    <div className="mt-2 grid grid-cols-2 gap-2">
      <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">Nesta semana</p><p className="text-lg font-bold tabular-nums text-slate-900">{formatarMinutos(feito)}</p><p className="text-xs text-slate-600">{parcial ? 'contando deste mês' : `de ${formatarMinutos(total)}`}</p></div>
      <div className="rounded-lg bg-slate-50 p-3"><p className="text-xs text-slate-600">Saldo do mês</p><p className="text-lg font-bold tabular-nums text-slate-900">{saldoTexto(saldo)}</p><p className="text-xs text-slate-600">{saldo > 0 ? 'horas a mais' : saldo < 0 ? 'horas a menos' : 'em dia'}</p></div>
    </div>
    <p className="mt-2 text-xs text-slate-600">{pendentes ? `${pendentes === 1 ? '1 batida espera' : `${pendentes} batidas esperam`} o RH conferir. ` : ''}Batida fora da tolerância é gravada e fica pendente. O saldo só conta dia fechado.</p>
  </section>
}
