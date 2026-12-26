'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { apiPonto, mensagem } from '@/components/ponto/apiPonto'
import { AvisoTeste, diaBR, nomeMes, saldoTexto } from '@/components/ponto/FolhaPonto'
import { formatarMinutos } from '@/lib/rhJornada'
import { horaMin, textoSituacao, type FolhaMes } from '@/lib/rhPonto'

type Dados = { mes: string; periodo: { inicio: string; fim: string }; emitido_em: string; empregador: { nome: string; cnpj: string | null }; trabalhador: { nome: string; cpf: string | null; cargo: string | null; admissao: string | null }; folha: FolhaMes }
const br = (d: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : 'não cadastrado'

export default function EspelhoPonto() {
  const [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState('')
  useEffect(() => { apiPonto<Dados>('/espelho' + window.location.search).then(setD).catch(e => setErro(mensagem(e))) }, [])
  return <main className="min-h-screen bg-white p-4 pb-28 text-slate-900 sm:p-6 print:p-0"><div className="mx-auto max-w-5xl space-y-4">
    <Link href="/ponto" className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-bold print:hidden">Voltar ao ponto</Link>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {!d && !erro && <p className="text-sm">Montando a folha...</p>}
    {d && <>
      <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-bold">Folha de ponto de {nomeMes(d.mes)}</h1><p className="text-xs">Emitida em {new Date(d.emitido_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p></div><button onClick={() => window.print()} className="min-h-11 rounded-lg bg-blue-900 px-4 text-sm font-bold text-white print:hidden">Imprimir</button></header>
      <AvisoTeste />
      <dl className="grid gap-x-6 gap-y-1 rounded-xl border p-3 text-sm sm:grid-cols-2">{[['Empregador', d.empregador.nome], ['CNPJ', d.empregador.cnpj || 'não cadastrado'], ['Colaborador', d.trabalhador.nome], ['CPF', d.trabalhador.cpf || 'não cadastrado'], ['Cargo', d.trabalhador.cargo || 'não cadastrado'], ['Admissão', br(d.trabalhador.admissao)], ['Período', `${br(d.periodo.inicio)} a ${br(d.periodo.fim)}`]].map(([t, v]) => <div key={t} className="flex gap-2"><dt className="font-bold">{t}:</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl>
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] border-collapse text-left text-xs"><thead><tr>{['Dia', 'Batidas originais', 'Conta na folha', 'Previsto', 'Trabalhado', 'Saldo', 'Situação e motivos'].map(t => <th key={t} className="border bg-slate-100 p-1.5">{t}</th>)}</tr></thead><tbody>{d.folha.dias.map(x => <tr key={x.data} className="break-inside-avoid align-top">
        <td className="whitespace-nowrap border p-1.5">{diaBR(x.data)}</td>
        <td className="border p-1.5 tabular-nums">{x.itens.map(i => `${horaMin(i.real)} (nº ${i.nsr})`).join(', ') || '—'}</td>
        <td className="border p-1.5 tabular-nums">{x.itens.map(i => i.considerado === null ? 'não conta' : horaMin(i.considerado)).join(', ') || '—'}</td>
        <td className="border p-1.5">{x.previsto ? formatarMinutos(x.previsto) : '—'}</td><td className="border p-1.5">{x.saldo === null ? '—' : formatarMinutos(x.trabalhado)}</td><td className="border p-1.5">{x.saldo === null ? '—' : saldoTexto(x.saldo)}</td>
        <td className="border p-1.5">{textoSituacao(x)}{x.itens.filter(i => i.decidido_por).map(i => <p key={i.id}>{horaMin(i.real)} {i.status === 'recusada' ? 'corrigida' : 'aprovada'} por {i.decidido_por}{i.motivo ? ': ' + i.motivo : ''}</p>)}{x.itens.filter(i => i.status === 'pendente').map(i => <p key={i.id}>{horaMin(i.real)} pendente: {i.alertas.join(', ')}</p>)}</td>
      </tr>)}</tbody></table></div>
      <p className="text-sm">Dias fechados: {d.folha.resumo.fechados} · trabalhado {formatarMinutos(d.folha.resumo.trabalhado)} · saldo {saldoTexto(d.folha.resumo.saldo)} · pendentes {d.folha.resumo.pendentes} · dias a conferir {d.folha.resumo.conferir}</p>
      <p className="text-xs">Só os dias fechados entram na soma. Férias, folgas, feriados e atestados lançados pelo RH não contam como hora a menos; falta conta. Adicional noturno e banco de horas ainda não são calculados.</p>
    </>}
  </div></main>
}
