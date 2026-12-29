'use client'
import { formatarMinutos } from '@/lib/rhJornada'
import { minutosDo, textoRecibo, type LancamentoBanco } from '@/lib/rhBancoHoras'
import { AvisoTeste, nomeMes, saldoTexto } from './FolhaPonto'

export type Recibo = { lancamento: LancamentoBanco & { extra_antes: number; banco_antes: number }; empresa: string; trabalhador: { nome: string; cpf: string | null; cargo: string | null } }
/** Recibo de um lançamento, para imprimir e assinar. O pagamento em dinheiro continua no holerite. */
export default function ReciboHoras({ r, quebra }: { r: Recibo; quebra: boolean }) {
  const l = r.lancamento, dia = l.data_folga ? l.data_folga.split('-').reverse().join('/') : ''
  return <section className={'space-y-5' + (quebra ? ' break-before-page border-t-2 pt-6 print:border-0 print:pt-0' : '')}>
    <header><h1 className="text-xl font-bold">{l.tipo === 'pagamento' ? 'Recibo de horas pagas' : l.tipo === 'folga' ? 'Recibo de folga do banco de horas' : l.tipo === 'estorno' ? 'Estorno de horas' : 'Transferência de horas'}</h1><p className="text-sm">{r.empresa}</p></header><AvisoTeste />
    <p className="text-sm">Colaborador: <strong>{r.trabalhador.nome}</strong> · CPF: {r.trabalhador.cpf || 'não cadastrado'}{r.trabalhador.cargo ? ` · ${r.trabalhador.cargo}` : ''}</p>
    {l.tipo !== 'estorno' && <p className="rounded-xl border p-4 text-base">{textoRecibo(l, formatarMinutos(minutosDo(l)), nomeMes(l.competencia), dia)}</p>}
    <table className="w-full max-w-md border-collapse text-left text-sm"><thead><tr>{['', 'Antes', 'Depois'].map((t, i) => <th key={i} className="border bg-slate-100 p-2">{t}</th>)}</tr></thead><tbody>{([['Hora extra', l.extra_antes, l.extra_min], ['Banco de horas', l.banco_antes, l.banco_min]] as [string, number, number][]).map(([t, a, m]) => <tr key={t}><th className="border p-2">{t}</th><td className="border p-2 tabular-nums">{saldoTexto(a)}</td><td className="border p-2 tabular-nums">{saldoTexto(a + m)}</td></tr>)}</tbody></table>
    {l.observacao && <p className="break-words text-sm">Observação: {l.observacao}</p>}
    {l.tipo === 'pagamento' && <p className="text-xs">O valor e o adicional estão no holerite.</p>}
    <div className="grid gap-8 pt-10 sm:grid-cols-2 print:grid-cols-2">{[['Colaborador', r.trabalhador.nome], ['Empresa', r.empresa]].map(([t, v]) => <div key={t} className="border-t border-slate-900 pt-1 text-sm"><p className="font-bold">{v}</p><p className="text-xs">{t}</p><p className="mt-3 text-xs">Data: ____/____/______</p></div>)}</div>
    <p className="break-all text-xs">Lançado em {new Date(l.created_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })} por {l.criado_por_nome} · código {l.id}</p>
  </section>
}
