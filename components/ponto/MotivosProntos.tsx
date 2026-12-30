// Motivos prontos para tocar em vez de digitar. A pessoa ainda pode escrever do jeito dela.
export const MOTIVOS_PONTO = {
  batida: ['Horário diferente do combinado', 'Batida repetida', 'Não houve trabalho neste horário', 'A foto não mostra a pessoa', 'Fora do local de trabalho'],
  ajuste: ['Horário não confere com o combinado', 'Já existe batida neste horário', 'Não houve trabalho neste dia', 'Falta explicar o que aconteceu'],
  justificativa: ['Falta o documento', 'Não dá para ler o documento', 'As datas não conferem', 'Este motivo não abona a falta'],
} as const
export default function MotivosProntos({ tipo, valor, aoEscolher }: { tipo: keyof typeof MOTIVOS_PONTO; valor: string; aoEscolher: (m: string) => void }) {
  return <div role="group" aria-label="Motivos prontos" className="flex flex-wrap gap-2">{MOTIVOS_PONTO[tipo].map(m => <button key={m} type="button" aria-pressed={valor === m} onClick={() => aoEscolher(m)} className={`min-h-11 rounded-lg border px-3 text-left text-sm font-semibold ${valor === m ? 'border-blue-900 bg-blue-50 text-blue-900' : 'border-slate-300 bg-white text-slate-800'}`}>{m}</button>)}</div>
}
