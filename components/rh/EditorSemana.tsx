'use client'
import { DIAS_SEMANA, ORDEM_DIAS, avisosJornada, formatarMinutos, minutosDia, minutosSemana, type DiaJornada } from '@/lib/rhJornada'

export const campoRH = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none'

export default function EditorSemana({ dias, tolerancia, desde, onDias, onTolerancia }: { dias: DiaJornada[]; tolerancia: string; desde: string; onDias: (d: DiaJornada[]) => void; onTolerancia: (v: string) => void }) {
  const mudar = (i: number, m: Partial<DiaJornada>) => onDias(dias.map((d, x) => x === i ? { ...d, ...m } : d))
  const copiar = () => onDias(dias.map((d, i) => i !== 1 && d.trabalha ? { ...dias[1] } : d))
  const avisos = avisosJornada(dias, Number(tolerancia) || 0, desde)
  return <div className="space-y-3">
    <div className="space-y-2">{ORDEM_DIAS.map(i => { const d = dias[i]; return <fieldset key={i} className="rounded-xl border p-3">
      <div className="flex items-center justify-between gap-2">
        <label className="flex min-h-8 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={d.trabalha} onChange={e => mudar(i, { trabalha: e.target.checked, intervalo_min: e.target.checked && !d.intervalo_min ? 60 : d.intervalo_min })} />{DIAS_SEMANA[i]}</label>
        <span className="text-xs text-slate-600">{d.trabalha ? formatarMinutos(minutosDia(d)) : 'Folga'}</span>
      </div>
      {d.trabalha && <div className="mt-2 grid grid-cols-1 gap-2 min-[340px]:grid-cols-2 sm:grid-cols-4">
        <label className="min-w-0 text-xs font-semibold">Entrada<input type="time" value={d.entrada} onChange={e => mudar(i, { entrada: e.target.value })} className={campoRH} /></label>
        <label className="min-w-0 text-xs font-semibold">Saída<input type="time" value={d.saida} onChange={e => mudar(i, { saida: e.target.value })} className={campoRH} /></label>
        <label className="min-w-0 text-xs font-semibold">Almoço (minutos)<input type="number" inputMode="numeric" min={0} max={600} value={d.intervalo_min} onChange={e => mudar(i, { intervalo_min: Number(e.target.value) })} className={campoRH} /></label>
        <label className="min-w-0 text-xs font-semibold">Início do almoço<input type="time" value={d.intervalo_inicio} onChange={e => mudar(i, { intervalo_inicio: e.target.value })} className={campoRH} /></label>
      </div>}
    </fieldset> })}</div>
    {dias[1].trabalha && <button type="button" onClick={copiar} className="rounded-lg border px-3 py-2 text-xs font-bold">Copiar a segunda para os outros dias de trabalho</button>}
    <label className="block text-xs font-semibold">Tolerância por batida (minutos)<input type="number" inputMode="numeric" min={0} max={15} value={tolerancia} onChange={e => onTolerancia(e.target.value)} className={campoRH} /></label>
    <p className="text-sm">Total da semana: <strong>{formatarMinutos(minutosSemana(dias))}</strong></p>
    {avisos.length > 0 && <ul role="status" className="list-disc space-y-1 rounded-xl bg-amber-50 p-3 pl-7 text-xs text-amber-900">{avisos.map(a => <li key={a}>{a}</li>)}</ul>}
  </div>
}
