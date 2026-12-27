'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import CampoMoeda from '@/components/CampoMoeda'
import { hojeBrasil } from '@/lib/rhJornada'
import { apiPremios, brl, campo, dataBR, type DadosPremios, type Extra } from './apiPremios'

const mesBR = (m: string) => m.split('-').reverse().join('/')
const vazio = () => ({ nome: '', linhas: [] as string[], beneficiarioId: '', meta: '', premio: '', repete: false, inicio: hojeBrasil().slice(0, 7) })
const botao = 'min-h-11 rounded-lg border bg-white px-4 text-sm font-semibold disabled:opacity-50', forte = 'min-h-11 rounded-lg bg-teal-700 px-4 text-sm font-semibold text-white disabled:opacity-50'

export default function PremiosParceiros() {
  const [d, setD] = useState<DadosPremios | null>(null), [erro, setErro] = useState(''), [ok, setOk] = useState(''), [ocupado, setOcupado] = useState(false)
  const [datas, setDatas] = useState<Record<string, string>>({}), [novo, setNovo] = useState<ReturnType<typeof vazio> | null>(null), [confirma, setConfirma] = useState<{ id: string; tipo: 'aprovar' | 'cancelar' | 'encerrar' } | null>(null), [motivo, setMotivo] = useState('')
  const carregar = useCallback(async () => { try { setD(await apiPremios<DadosPremios>()) } catch (e) { setErro(e instanceof Error ? e.message : 'Não carregou.') } }, [])
  useEffect(() => { void carregar() }, [carregar])
  async function enviar(corpo: unknown, texto: string) {
    setErro(''); setOk(''); setOcupado(true)
    try { await apiPremios(corpo); setConfirma(null); setMotivo(''); setNovo(null); setOk(texto); await carregar() } catch (e) { setErro(e instanceof Error ? e.message : 'Falha ao salvar.') } finally { setOcupado(false) }
  }
  if (!d) return erro ? <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{erro}</p> : <p>Carregando...</p>
  const nome = (id: string | null) => d.beneficiarios.find(b => b.id === id)?.nome || 'Cadastro removido', hoje = hojeBrasil(), mes = hoje.slice(0, 7), linha = (id: string) => d.linhas.find(l => l.id === id)?.nome || 'linha desativada'
  const data = (x: Extra) => datas[x.id] ?? (x.vencimento ? x.vencimento < hoje ? hoje : x.vencimento : '')
  const esperando = d.extras.filter(x => x.estado === 'calculada'), outros = d.extras.filter(x => x.estado !== 'calculada')
  const situacao = (x: Extra) => x.estado === 'cancelada' ? `Cancelado${x.motivo ? ': ' + x.motivo : ''}` : x.conta === 'pago' ? 'Pago' : x.conta === 'cancelado' ? 'Conta a pagar cancelada' : 'Aprovado, na conta a pagar'
  const cartao = (x: Extra) => <article key={x.id} className="rounded-xl bg-white p-3 shadow-sm"><p className="break-words font-semibold">{nome(x.beneficiario_id)}: {brl(x.valor_centavos)}</p>
    <p className="text-sm text-slate-600">{x.descricao}. {x.origem === 'rt' ? `${(Number(x.percentual_bps) / 100).toLocaleString('pt-BR')}% de ${brl(x.base_centavos)} recebidos` : `Vendeu ${brl(x.base_centavos)} nas linhas do prêmio`}.</p>
    {x.alerta && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-900">{x.alerta}</p>}
    {x.estado !== 'calculada' ? <p className="mt-1 text-sm">{situacao(x)}{x.estado === 'aprovada' && x.vencimento ? `, para ${dataBR(x.vencimento)}` : ''}</p> : d.acesso.aprovar && <div className="mt-2 flex flex-wrap items-end gap-2">
      {confirma?.id === x.id && confirma.tipo === 'cancelar' ? <><label className="min-w-0 flex-1 text-xs">Motivo<input className={campo} value={motivo} maxLength={300} onChange={e => setMotivo(e.target.value)} /></label><button type="button" className={forte} disabled={ocupado || motivo.trim().length < 3} onClick={() => void enviar({ acao: 'cancelar', id: x.id, motivo }, 'Cancelado.')}>Confirmar cancelamento</button><button type="button" className={botao} onClick={() => setConfirma(null)}>Voltar</button></>
        : confirma?.id === x.id ? <><p className="w-full text-sm">Aprovar {brl(x.valor_centavos)} para {nome(x.beneficiario_id)}, com pagamento em {dataBR(data(x))}?</p><button type="button" className={forte} disabled={ocupado} onClick={() => void enviar({ acao: 'aprovar', id: x.id, confirmo: true, vencimento: data(x) }, 'Aprovado. A conta a pagar foi criada.')}>Sim, aprovar</button><button type="button" className={botao} onClick={() => setConfirma(null)}>Voltar</button></>
          : <><label className="text-xs">Pagar em<input type="date" className={campo} value={data(x)} onChange={e => setDatas({ ...datas, [x.id]: e.target.value })} /></label><button type="button" className={forte} disabled={!data(x)} onClick={() => setConfirma({ id: x.id, tipo: 'aprovar' })}>Aprovar</button><button type="button" className={botao} onClick={() => { setMotivo(''); setConfirma({ id: x.id, tipo: 'cancelar' }) }}>Cancelar</button></>}</div>}
  </article>
  return <div className="grid gap-5">
    {erro && <p role="alert" className="rounded bg-red-50 p-3 text-red-800">{erro}</p>}{ok && <p role="status" className="rounded bg-emerald-50 p-3 text-emerald-800">{ok}</p>}
    <section className="grid gap-3"><h2 className="text-lg font-bold">Esperando aprovação</h2>{esperando.length ? esperando.map(cartao) : <p className="rounded-xl bg-white p-3 text-sm">Nada esperando. O Atlas confere toda manhã: parceiro quando o cliente paga, prêmio quando o mês fecha.</p>}</section>
    <section className="grid gap-3"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Prêmio por linha</h2>{d.acesso.master && !novo && <button type="button" className={botao} onClick={() => setNovo(vazio())}>Novo prêmio</button>}</div>
      {novo && <div className="grid gap-3 rounded-xl bg-white p-4 shadow-sm">
        <label className="text-sm">Nome do prêmio<input className={campo} maxLength={80} placeholder="Linha econômica" value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} /></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className="min-w-0 text-sm">Vendendo no mês<CampoMoeda className={campo} value={novo.meta} onValue={v => setNovo({ ...novo, meta: v })} /></label><label className="min-w-0 text-sm">Ganha<CampoMoeda className={campo} value={novo.premio} onValue={v => setNovo({ ...novo, premio: v })} /></label>
          <label className="min-w-0 text-sm">Para quem<select className={campo} value={novo.beneficiarioId} onChange={e => setNovo({ ...novo, beneficiarioId: e.target.value })}><option value="">Todos os vendedores</option>{d.beneficiarios.filter(b => b.tipo === 'vendedor' && b.ativo).map(b => <option key={b.id} value={b.id}>{b.nome}</option>)}</select></label>
          <label className="min-w-0 text-sm">A partir do mês<input type="month" className={campo} value={novo.inicio} onChange={e => setNovo({ ...novo, inicio: e.target.value })} /></label></div>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={novo.repete} onChange={e => setNovo({ ...novo, repete: e.target.checked })} />Paga de novo cada vez que completar esse valor no mesmo mês</label>
        <fieldset><legend className="text-sm font-semibold">Linhas que contam</legend><div className="mt-2 grid max-h-72 gap-1 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2">{d.linhas.map(l => <label key={l.id} className="flex min-h-10 items-center gap-2 break-words text-sm"><input type="checkbox" checked={novo.linhas.includes(l.id)} onChange={e => setNovo({ ...novo, linhas: e.target.checked ? [...novo.linhas, l.id] : novo.linhas.filter(x => x !== l.id) })} />{l.nome}</label>)}</div></fieldset>
        <div className="flex flex-wrap gap-2"><button type="button" className={forte} disabled={ocupado || !novo.nome.trim() || !novo.linhas.length || !Number(novo.meta) || !Number(novo.premio) || !novo.inicio} onClick={() => void enviar({ acao: 'premio', ...novo, meta: Math.round(Number(novo.meta) * 100), premio: Math.round(Number(novo.premio) * 100) }, 'Prêmio salvo.')}>Salvar prêmio</button><button type="button" className={botao} onClick={() => setNovo(null)}>Voltar</button></div>
      </div>}
      {!d.premios.length && !novo && <p className="rounded-xl bg-white p-3 text-sm">Nenhum prêmio cadastrado.</p>}
      {d.premios.map(p => <article key={p.id} className="rounded-xl bg-white p-3 shadow-sm"><p className="break-words font-semibold">{p.nome}: {brl(p.premio_centavos)} ao vender {brl(p.meta_centavos)} no mês</p><p className="break-words text-sm text-slate-600">{p.linhas.map(linha).join(', ')}. {p.beneficiario_id ? nome(p.beneficiario_id) : 'Todos os vendedores'}, {p.repete ? 'paga a cada meta completa' : 'paga uma vez por mês'}. De {mesBR(p.inicio)}{p.fim ? ` até ${mesBR(p.fim)}` : ' em diante'}.</p>
        {d.acesso.master && (!p.fim || p.fim > mes) && (confirma?.id === p.id ? <div className="mt-2 flex flex-wrap items-center gap-2"><p className="w-full text-sm">Encerrar? {p.inicio > mes ? mesBR(p.inicio) : mesBR(mes)} será o último mês.</p><button type="button" className={forte} disabled={ocupado} onClick={() => void enviar({ acao: 'encerrar_premio', id: p.id, fim: p.inicio > mes ? p.inicio : mes }, 'Prêmio encerrado.')}>Sim, encerrar</button><button type="button" className={botao} onClick={() => setConfirma(null)}>Voltar</button></div> : <button type="button" className={botao + ' mt-2'} onClick={() => setConfirma({ id: p.id, tipo: 'encerrar' })}>Encerrar</button>)}</article>)}
      <p className="text-xs text-slate-600">Prêmio de funcionário deve sair na folha, separado do salário e da comissão. Confirme a forma com o contador.</p>
    </section>
    <section className="grid gap-3"><h2 className="text-lg font-bold">Parceiros</h2><p className="rounded-xl bg-white p-3 text-sm">O percentual de cada parceiro fica em <Link className="text-blue-700 underline" href="/crm/comercial/vendedores-parceiros">Vendedores e parceiros</Link>.</p></section>
    {outros.length > 0 && <section className="grid gap-3"><h2 className="text-lg font-bold">Já resolvidos</h2>{outros.map(cartao)}</section>}
  </div>
}
