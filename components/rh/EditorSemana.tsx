'use client'
import { useEffect, useState } from 'react'
import { DIAS_SEMANA, ORDEM_DIAS, avisosJornada, diaIncompleto, diasIguais, formatarMinutos, minutosAteVolta, minutosDia, minutosSemana, mudarTodos, voltaAlmoco, type DiaJornada } from '@/lib/rhJornada'

export const campoRH = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none'

// A volta não é guardada: ela muda a duração do almoço. O texto local evita apagar o campo no meio da digitação.
function CampoVolta({ dia, mudar }: { dia: DiaJornada; mudar: (m: Partial<DiaJornada>) => void }) {
  const volta = voltaAlmoco(dia), [texto, setTexto] = useState(volta)
  useEffect(() => setTexto(volta), [volta])
  return <input type="time" value={texto} disabled={!dia.intervalo_inicio} onChange={e => { setTexto(e.target.value); const m = minutosAteVolta(dia.intervalo_inicio, e.target.value); if (m !== null) mudar({ intervalo_min: m }) }} className={campoRH + ' disabled:bg-slate-100'} />
}

function CamposDia({ dia, mudar }: { dia: DiaJornada; mudar: (m: Partial<DiaJornada>) => void }) {
  const rotulo = 'min-w-0 text-xs font-semibold'
  return <div className="mt-2 grid grid-cols-1 gap-2 min-[340px]:grid-cols-2 sm:grid-cols-5">
    <label className={rotulo}>Entrada<input type="time" value={dia.entrada} onChange={e => mudar({ entrada: e.target.value })} className={campoRH} /></label>
    <label className={rotulo}>Sai para o almoço<input type="time" value={dia.intervalo_inicio} onChange={e => mudar({ intervalo_inicio: e.target.value })} className={campoRH} /></label>
    <label className={rotulo}>Volta do almoço<CampoVolta dia={dia} mudar={mudar} /></label>
    <label className={rotulo}>Saída<input type="time" value={dia.saida} onChange={e => mudar({ saida: e.target.value })} className={campoRH} /></label>
    {dia.intervalo_inicio ? <p className={rotulo}>Almoço<span className="mt-1 block py-2 text-sm font-normal">{formatarMinutos(dia.intervalo_min)}</span></p> : <label className={rotulo}>Almoço (minutos)<input type="number" inputMode="numeric" min={0} max={600} value={dia.intervalo_min} onChange={e => mudar({ intervalo_min: Number(e.target.value) })} className={campoRH} /></label>}
  </div>
}

export default function EditorSemana({ dias, tolerancia, desde, onDias, onTolerancia }: { dias: DiaJornada[]; tolerancia: string; desde: string; onDias: (d: DiaJornada[]) => void; onTolerancia: (v: string) => void }) {
  const [separado, setSeparado] = useState(false), iguais = diasIguais(dias), porDia = separado || !iguais
  // Lembra o último horário para quando todos os dias forem desmarcados e marcados de novo.
  const [ultimo, setUltimo] = useState<DiaJornada | null>(null), modelo = dias.find((d, i) => i > 0 && d.trabalha) || dias.find(d => d.trabalha)
  const mudar = (i: number, m: Partial<DiaJornada>) => onDias(dias.map((d, x) => x === i ? { ...d, ...m } : d))
  function marcar(i: number, trabalha: boolean) {
    if (!trabalha) { if (modelo) setUltimo(modelo); mudar(i, { trabalha: false }); return }
    const base = modelo || ultimo
    if (!porDia && base) onDias(dias.map((d, x) => x === i ? { ...base, trabalha: true } : d))
    else mudar(i, { trabalha: true, intervalo_min: dias[i].intervalo_min || 60 })
  }
  const copiar = () => onDias(dias.map((d, i) => i !== 1 && d.trabalha ? { ...dias[1] } : d))
  function juntar() { if (modelo) onDias(mudarTodos(dias, { ...modelo })); setSeparado(false) }
  const avisos = avisosJornada(dias, Number(tolerancia) || 0, desde)
  const opcao = (ativo: boolean) => 'min-h-10 rounded-lg border px-3 py-2 text-xs font-bold ' + (ativo ? 'border-blue-900 bg-blue-900 text-white' : 'bg-white')
  return <div className="space-y-3">
    <div role="group" aria-label="Como preencher" className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={!porDia} onClick={juntar} className={opcao(!porDia)}>Mesmo horário todos os dias</button>
      <button type="button" aria-pressed={porDia} onClick={() => setSeparado(true)} className={opcao(porDia)}>Horário diferente por dia</button>
    </div>
    {!porDia ? <fieldset className="rounded-xl border p-3">
      <legend className="px-1 text-xs font-semibold">Dias de trabalho</legend>
      <div className="flex flex-wrap gap-2">{ORDEM_DIAS.map(i => <button key={i} type="button" aria-pressed={dias[i].trabalha} onClick={() => marcar(i, !dias[i].trabalha)} className={opcao(dias[i].trabalha)}>{DIAS_SEMANA[i]}</button>)}</div>
      {modelo && <CamposDia dia={modelo} mudar={m => onDias(mudarTodos(dias, m))} />}
      {modelo && <p className="mt-2 text-xs text-slate-600">{diaIncompleto(modelo) ? 'Preencha a entrada e a saída.' : `${formatarMinutos(minutosDia(modelo))} por dia, já valendo para todos os dias marcados.`}</p>}
    </fieldset> : <div className="space-y-2">
      {dias[1].trabalha && <button type="button" onClick={copiar} className="rounded-lg border px-3 py-2 text-xs font-bold">Copiar a segunda para os outros dias de trabalho</button>}
      {ORDEM_DIAS.map(i => { const d = dias[i]; return <fieldset key={i} className="rounded-xl border p-3">
        <div className="flex items-center justify-between gap-2">
          <label className="flex min-h-8 items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={d.trabalha} onChange={e => marcar(i, e.target.checked)} />{DIAS_SEMANA[i]}</label>
          <span className={'text-xs ' + (diaIncompleto(d) ? 'font-semibold text-amber-800' : 'text-slate-600')}>{!d.trabalha ? 'Folga' : diaIncompleto(d) ? 'Falta preencher' : formatarMinutos(minutosDia(d))}</span>
        </div>
        {d.trabalha && <CamposDia dia={d} mudar={m => mudar(i, m)} />}
      </fieldset> })}</div>}
    <label className="block text-xs font-semibold">Tolerância por batida (minutos)<input type="number" inputMode="numeric" min={0} max={15} value={tolerancia} onChange={e => onTolerancia(e.target.value)} className={campoRH} /></label>
    {avisos.length > 0 && <ul role="status" className="list-disc space-y-1 rounded-xl bg-amber-50 p-3 pl-7 text-xs text-amber-900">{avisos.map(a => <li key={a}>{a}</li>)}</ul>}
  </div>
}

/** Total e botões sempre à vista, sem precisar rolar até o fim da janela. */
export function RodapeHorario({ dias, children }: { dias: DiaJornada[]; children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t bg-white py-3">
    <p className="text-sm">Total da semana: <strong>{formatarMinutos(minutosSemana(dias))}</strong></p>
    <div className="flex gap-2">{children}</div>
  </div>
}
