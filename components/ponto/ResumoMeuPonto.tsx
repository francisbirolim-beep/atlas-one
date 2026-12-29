import { formatarMinutos } from '@/lib/rhJornada'
import type { FolhaMes } from '@/lib/rhPonto'
import { diaBR } from './FolhaPonto'

/** O que o próprio funcionário precisa ver primeiro: quanto tem de hora e o que está parado esperando o RH. */
export default function ResumoMeuPonto({ folha }: { folha: FolhaMes }) {
  const { saldo, fechados } = folha.resumo, parados = folha.dias.filter(d => d.itens.some(i => i.status === 'pendente')), faltando = folha.dias.filter(d => !d.a_validar && (d.situacao === 'incompleto' || d.situacao === 'sem_marcacao'))
  return <div className="space-y-3">
    {fechados > 0 && <p className={`rounded-xl border p-4 text-sm ${saldo < 0 ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-emerald-200 bg-emerald-50 text-emerald-950'}`}>{saldo === 0 ? <strong className="text-lg">Horas em dia</strong> : <><strong className="text-lg">{formatarMinutos(Math.abs(saldo))}</strong> {saldo > 0 ? 'a mais' : 'a menos'}</>}<span className="block text-xs">No mês, contando só os dias já fechados.</span></p>}
    {parados.length > 0 && <div role="status" className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-bold">{parados.length === 1 ? 'Você tem 1 dia esperando o RH' : `Você tem ${parados.length} dias esperando o RH`}</p><p className="mt-1">A batida está guardada, mas o dia só entra na soma depois que o RH conferir. Se demorar, fale com o RH.</p><ul className="mt-2 list-disc space-y-1 pl-5">{parados.map(d => <li key={d.data}><strong>{diaBR(d.data)}</strong>: {[...new Set(d.itens.filter(i => i.status === 'pendente').flatMap(i => i.alertas))].join(', ')}</li>)}</ul></div>}
    {faltando.length > 0 && <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"><strong>Faltam batidas em:</strong> {faltando.map(d => diaBR(d.data)).join('; ')}. Fale com o RH.</p>}
  </div>
}
