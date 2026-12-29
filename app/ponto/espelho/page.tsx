'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { apiPonto, mensagem } from '@/components/ponto/apiPonto'
import { AvisoTeste, diaBR, nomeMes, saldoTexto } from '@/components/ponto/FolhaPonto'
import ReciboHoras, { type Recibo } from '@/components/ponto/ReciboHoras'
import { minutosDo, TEXTO_LANCAMENTO, type BancoDoMes } from '@/lib/rhBancoHoras'
import type { FolhaFechada } from '@/components/ponto/MinhasFolhas'
import { formatarMinutos } from '@/lib/rhJornada'
import { horaMin, textoSituacao, type FolhaMes } from '@/lib/rhPonto'

type Dados = { mes: string; periodo: { inicio: string; fim: string }; emitido_em: string; empregador: { nome: string; cnpj: string | null }; trabalhador: { nome: string; cpf: string | null; cargo: string | null; admissao: string | null }; folha: FolhaMes; banco?: BancoDoMes | null; fechada?: FolhaFechada }
const br = (d: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : 'não cadastrado'

const dataHora = (x: string) => new Date(x).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })

export default function EspelhoPonto() {
  const [lista, setLista] = useState<Dados[] | null>(null), [erro, setErro] = useState(''), [volta, setVolta] = useState('/ponto'), [recibos, setRecibos] = useState<Recibo[] | null>(null)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search), abrir = (id: string) => apiPonto<Dados>('/fechamento?folha=' + id)
    if (q.get('todas') || q.get('pessoa') || q.get('recibos')) setVolta('/ponto/equipe')
    const ids = q.get('recibo') || q.get('recibos')
    if (ids) { (async () => { const l: Recibo[] = []; for (const id of ids.split(',').slice(0, 300)) l.push(await apiPonto<Recibo>('/banco?recibo=' + id)); setRecibos(l) })().catch(e => setErro(mensagem(e))); return }
    const pedido = q.get('folha') ? abrir(q.get('folha')!).then(d => [d])
      : q.get('todas') ? apiPonto<{ pessoas: { folha: FolhaFechada | null }[] }>('/fechamento?mes=' + q.get('mes')).then(async r => { const l: Dados[] = []; for (const p of r.pessoas) if (p.folha) l.push(await abrir(p.folha.id)); return l })
        : apiPonto<Dados>('/espelho' + window.location.search).then(d => [d])
    pedido.then(setLista).catch(e => setErro(mensagem(e)))
  }, [])
  return <main className="min-h-screen bg-white p-4 pb-28 text-slate-900 sm:p-6 print:min-h-0 print:p-0 print:pb-0"><div className="mx-auto max-w-5xl space-y-4">
    <div className="flex flex-wrap gap-2 print:hidden"><Link href={volta} className="inline-flex min-h-11 items-center rounded-lg border px-4 text-sm font-bold ">Voltar</Link>{!!(lista || recibos)?.length && <button onClick={() => window.print()} className="min-h-11 rounded-lg bg-blue-900 px-4 text-sm font-bold text-white">{recibos ? recibos.length > 1 ? `Imprimir ${recibos.length} recibos` : 'Imprimir' : lista!.length > 1 ? `Imprimir ${lista!.length} folhas` : 'Imprimir'}</button>}</div>
    {recibos?.map((r, n) => <ReciboHoras key={r.lancamento.id} r={r} quebra={n > 0} />)}
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {!lista && !recibos && !erro && <p className="text-sm">Montando a folha...</p>}
    {lista && !lista.length && <p className="text-sm">Nenhuma folha fechada neste mês.</p>}
    {lista?.map((d, n) => <section key={d.fechada?.id || n} className={'space-y-4' + (n ? ' break-before-page border-t-2 pt-6 print:border-0 print:pt-0' : '')}>
      <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-xl font-bold">Folha de ponto de {nomeMes(d.mes)}</h1><p className="text-xs">Emitida em {dataHora(d.emitido_em)}</p></div></header>
      <AvisoTeste />
      <dl className="grid gap-x-6 gap-y-1 rounded-xl border p-3 text-sm sm:grid-cols-2">{[['Empregador', d.empregador.nome], ['CNPJ', d.empregador.cnpj || 'não cadastrado'], ['Colaborador', d.trabalhador.nome], ['CPF', d.trabalhador.cpf || 'não cadastrado'], ['Cargo', d.trabalhador.cargo || 'não cadastrado'], ['Admissão', br(d.trabalhador.admissao)], ['Período', `${br(d.periodo.inicio)} a ${br(d.periodo.fim)}`]].map(([t, v]) => <div key={t} className="flex gap-2"><dt className="font-bold">{t}:</dt><dd className="min-w-0 break-words">{v}</dd></div>)}</dl>
      <div className="overflow-x-auto"><table className="w-full min-w-[640px] border-collapse text-left text-xs"><thead><tr>{['Dia', 'Batidas originais', 'Conta na folha', 'Previsto', 'Trabalhado', 'Saldo', 'Situação e motivos'].map(t => <th key={t} className="border bg-slate-100 p-1.5">{t}</th>)}</tr></thead><tbody>{d.folha.dias.map(x => <tr key={x.data} className="break-inside-avoid align-top">
        <td className="whitespace-nowrap border p-1.5">{diaBR(x.data)}</td>
        <td className="border p-1.5 tabular-nums">{x.itens.map(i => `${horaMin(i.real)} (${i.incluida ? 'incluída' : `nº ${i.nsr}`})`).join(', ') || '—'}</td>
        <td className="border p-1.5 tabular-nums">{x.itens.map(i => i.considerado === null ? 'não conta' : horaMin(i.considerado)).join(', ') || '—'}</td>
        <td className="border p-1.5">{x.previsto ? formatarMinutos(x.previsto) : '—'}</td><td className="border p-1.5">{x.saldo === null ? '—' : formatarMinutos(x.trabalhado)}</td><td className="border p-1.5">{x.saldo === null ? '—' : saldoTexto(x.saldo)}</td>
        <td className="border p-1.5">{textoSituacao(x)}{x.itens.filter(i => i.decidido_por).map(i => <p key={i.id}>{horaMin(i.real)} {i.incluida ? 'incluída a pedido, aceita' : i.status === 'recusada' ? 'corrigida' : 'aprovada'} por {i.decidido_por}{i.motivo ? ': ' + i.motivo : ''}</p>)}{x.itens.filter(i => i.status === 'pendente').map(i => <p key={i.id}>{horaMin(i.real)} pendente: {i.alertas.join(', ')}</p>)}</td>
      </tr>)}</tbody></table></div>
      <p className="text-sm">Dias fechados: {d.folha.resumo.fechados} · trabalhado {formatarMinutos(d.folha.resumo.trabalhado)} · saldo {saldoTexto(d.folha.resumo.saldo)} · pendentes {d.folha.resumo.pendentes} · dias a conferir {d.folha.resumo.conferir}</p>
      <p className="text-xs">Só os dias fechados entram na soma. Férias, folgas, feriados e atestados lançados pelo RH não contam como hora a menos; falta conta. Adicional noturno ainda não é calculado.</p>
      {d.banco && <div className="break-inside-avoid rounded-xl border p-3 text-sm"><h2 className="font-bold">Hora extra e banco de horas até {nomeMes(d.mes)}</h2><p>Confirmado {saldoTexto(d.banco.ate_o_mes)} · pago no holerite {formatarMinutos(d.banco.pago)} · folga do banco {formatarMinutos(d.banco.folga)} · fica <strong>{saldoTexto(d.banco.extra)}</strong> de hora extra e <strong>{saldoTexto(d.banco.banco)}</strong> no banco{d.banco.a_validar ? ` · ${saldoTexto(d.banco.a_validar)} a validar` : ''}</p>
        {d.banco.lancamentos.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{d.banco.lancamentos.map(l => <li key={l.id}>{TEXTO_LANCAMENTO[l.tipo]}: {formatarMinutos(minutosDo(l))}{l.data_folga ? `, folga de ${br(l.data_folga)}` : ''}, em {dataHora(l.created_at)} por {l.criado_por_nome}{l.observacao ? `. ${l.observacao}` : ''}</li>)}</ul>}<p className="mt-1 text-xs">Posição consultada em {dataHora(new Date().toISOString())}.</p></div>}
      {d.banco === null && <p className="text-xs">Não foi possível ler o banco de horas agora.</p>}
      {d.fechada && <div className="break-inside-avoid space-y-8 rounded-xl border p-4 text-sm"><p>Conferi os horários desta folha e confirmo que correspondem à jornada trabalhada.{d.fechada.conferida_em ? ` Conferida pelo colaborador no aplicativo em ${dataHora(d.fechada.conferida_em)}.` : ''}</p>
        <div className="grid gap-8 pt-6 sm:grid-cols-2 print:grid-cols-2">{[['Colaborador', d.trabalhador.nome], ['Empresa', d.empregador.nome]].map(([t, v]) => <div key={t} className="border-t border-slate-900 pt-1"><p className="font-bold">{v}</p><p className="text-xs">{t}</p><p className="mt-3 text-xs">Data: ____/____/______</p></div>)}</div>
        <p className="text-xs">Fechada em {dataHora(d.fechada.fechada_em)} por {d.fechada.fechada_por_nome} · versão {d.fechada.versao} · código {d.fechada.codigo}</p></div>}
    </section>)}
  </div></main>
}
