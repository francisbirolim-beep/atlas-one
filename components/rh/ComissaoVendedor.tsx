'use client'
import { useCallback, useEffect, useState } from 'react'
import CampoMoeda from '@/components/CampoMoeda'
import { comissaoPorFaixas, validarFaixas, type Faixa, type ModoFaixa } from '@/lib/comissaoMotor'
import { hojeBrasil } from '@/lib/rhJornada'
import { campoRH } from './EditorSemana'
import { apiRH, mensagemErro } from './apiRH'

type Regra = { id: string; inicio: string; fim: string | null; estado: string; base: string; modo: ModoFaixa; faixas: Faixa[] }
type Dados = { permitido: boolean; temLogin?: boolean; vendedor?: boolean; noHolerite?: boolean; regras?: Regra[]; diaPagamento?: number | null }
type Linha = { de: string; pct: string }
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const mesBR = (d: string) => d.slice(0, 7).split('-').reverse().join('/')
const pctBR = (bps: number) => (bps / 100).toLocaleString('pt-BR') + '%'
const lerPct = (v: string) => /^\d{1,3}([.,]\d{1,2})?$/.test(v.trim()) ? Math.round(Number(v.trim().replace(',', '.')) * 100) : NaN
export const montarFaixas = (l: Linha[]): Faixa[] => l.map((x, i) => ({ deCentavos: i ? Math.round(Number(x.de) * 100) : 0, ateCentavos: i < l.length - 1 ? Math.round(Number(l[i + 1].de) * 100) : null, bps: lerPct(x.pct) }))
const resumo = (r: Regra) => r.faixas.length === 1 ? `${pctBR(r.faixas[0].bps)} sobre a venda` : r.faixas.map(f => `${f.ateCentavos === null ? 'acima de ' + brl(f.deCentavos) : 'até ' + brl(f.ateCentavos)}: ${pctBR(f.bps)}`).join('; ')

/** Não usa form: fica dentro do formulário de edição do cadastro e tem botão próprio de salvar. */
export default function ComissaoVendedor({ pessoaId }: { pessoaId: string }) {
  const [d, setD] = useState<Dados | null>(null), [aberto, setAberto] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [ocupado, setOcupado] = useState(false), [parar, setParar] = useState(false)
  const [mes, setMes] = useState(hojeBrasil().slice(0, 7)), [dia, setDia] = useState(''), [linhas, setLinhas] = useState<Linha[]>([{ de: '0', pct: '' }]), [modo, setModo] = useState<ModoFaixa>('faixa_total'), [exemplo, setExemplo] = useState('100000')
  const carregar = useCallback(async () => { const x = await apiRH<Dados>('comissao?pessoa=' + pessoaId); setD(x); setDia(x.diaPagamento ? String(x.diaPagamento) : '') }, [pessoaId])
  useEffect(() => { carregar().catch(() => setErro('A comissão não carregou. O restante do cadastro continua funcionando.')) }, [carregar])
  if (!d ? !erro : !d.permitido) return null
  const hoje = hojeBrasil(), vigentes = (d?.regras || []).filter(r => r.estado === 'aprovada' && (!r.fim || r.fim > hoje)).sort((a, b) => a.inicio.localeCompare(b.inicio))
  function abrir() {
    const r = vigentes[vigentes.length - 1]
    setErro(''); setAviso(''); setParar(false)
    if (r) { setLinhas(r.faixas.map(f => ({ de: String(f.deCentavos / 100), pct: (f.bps / 100).toLocaleString('pt-BR') }))); setModo(r.modo) }
    setAberto(true)
  }
  async function enviar(corpo: Record<string, unknown>, ok: string) {
    setErro(''); setAviso(''); setOcupado(true)
    try { await apiRH('comissao', 'POST', { rh_pessoa_id: pessoaId, mes, ...corpo }); await carregar(); setAberto(false); setParar(false); setAviso(ok) } catch (e) { setErro(mensagemErro(e)) } finally { setOcupado(false) }
  }
  const faixas = montarFaixas(linhas), problema = linhas.some(l => Number.isNaN(lerPct(l.pct))) ? 'Preencha o percentual.' : validarFaixas(faixas), total = Math.round(Number(exemplo) * 100)
  const mudar = (i: number, p: Partial<Linha>) => setLinhas(l => l.map((x, k) => k === i ? { ...x, ...p } : x))
  const b = 'min-h-10 rounded-lg border px-4 py-2 text-sm font-bold disabled:opacity-60'
  return <section className="space-y-3 rounded-xl border border-slate-200 p-3"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Comissão de vendedor</h3>
    {d && d.temLogin && !aberto && <button type="button" onClick={abrir} className={b}>{vigentes.length ? 'Mudar comissão' : 'É vendedor: definir comissão'}</button>}</div>
    {erro && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {aviso && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
    {d && !aberto && (vigentes.length ? <ul className="space-y-1 text-sm">{vigentes.map(r => <li key={r.id}><strong>{resumo(r)}</strong><br /><span className="text-xs text-slate-600">De {mesBR(r.inicio)}{r.fim ? ` até antes de ${mesBR(r.fim)}` : ' em diante'}{r.faixas.length > 1 ? r.modo === 'marginal' ? ' · cada parte com o seu percentual' : ' · percentual sobre o total do mês' : ''}{d.noHolerite ? ' · paga no holerite' : d.diaPagamento ? ` · paga no dia ${d.diaPagamento} do mês seguinte` : ''}</span></li>)}</ul>
      : <p className="text-sm text-slate-600">{d.temLogin ? 'Não recebe comissão.' : 'Para receber comissão, ligue primeiro o login dele ao RH, na faixa azul da lista de funcionários.'}</p>)}
    {d?.vendedor && !aberto && vigentes.length > 0 && <fieldset disabled={ocupado} className="space-y-1"><legend className="text-xs font-semibold">Como a comissão é paga</legend>
      {([[false, 'Separada, em Contas a pagar'], [true, 'Junto no holerite, com descanso semanal, INSS e imposto de renda']] as const).map(([v, t]) => <label key={String(v)} className="flex min-h-10 items-center gap-2 text-sm"><input type="radio" name="forma-comissao" checked={!!d.noHolerite === v} onChange={() => void enviar({ acao: 'forma', noHolerite: v }, v ? 'A próxima comissão aprovada vai para o holerite.' : 'A próxima comissão aprovada vai para Contas a pagar.')} />{t}</label>)}</fieldset>}
    {aberto && <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2"><label className="min-w-0 text-xs font-semibold">Vale a partir do mês<input type="month" value={mes} onChange={e => setMes(e.target.value)} className={campoRH} /></label>
        <label className="min-w-0 text-xs font-semibold">Dia do pagamento, no mês seguinte (vale para todos os vendedores)<input inputMode="numeric" maxLength={2} placeholder="1 a 28" value={dia} onChange={e => setDia(e.target.value.replace(/\D/g, ''))} className={campoRH} /></label></div>
      {linhas.map((l, i) => <div key={i} className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
        {i ? <label className="min-w-0 text-xs font-semibold">Vendendo a partir de<CampoMoeda value={l.de} onValue={v => mudar(i, { de: v })} className={campoRH} /></label> : <p className="self-end pb-2 text-sm">{linhas.length > 1 ? 'Desde a primeira venda do mês' : 'Sobre o valor de cada venda'}</p>}
        <label className="min-w-0 text-xs font-semibold">Comissão %<input inputMode="decimal" placeholder="0,5" value={l.pct} onChange={e => mudar(i, { pct: e.target.value })} className={campoRH} /></label></div>)}
      <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setLinhas(l => [...l, { de: '', pct: '' }])} className={b}>Adicionar faixa</button>{linhas.length > 1 && <button type="button" onClick={() => setLinhas(l => l.slice(0, -1))} className={b}>Tirar última faixa</button>}</div>
      {linhas.length > 1 && <><p className="text-xs text-slate-600">Para não pagar no começo, deixe 0 na primeira linha.</p><fieldset className="space-y-2"><legend className="text-xs font-semibold">Quando passa de uma faixa</legend>{([['faixa_total', 'O percentual da faixa vale para tudo que vendeu no mês'], ['marginal', 'O percentual maior vale só para o que passou do limite']] as const).map(([v, t]) => <label key={v} className="flex items-start gap-2 text-sm"><input type="radio" name="modo-comissao" className="mt-1" checked={modo === v} onChange={() => setModo(v)} />{t}</label>)}</fieldset></>}
      <div className="rounded-xl bg-slate-50 p-3 text-sm"><label className="text-xs font-semibold">Testar com vendas no mês de<CampoMoeda value={exemplo} onValue={setExemplo} className={campoRH} /></label><p role="status" className="mt-2">{problema ? problema : <>Comissão: <strong>{brl(comissaoPorFaixas(total || 0, faixas, modo))}</strong></>}</p></div>
      {parar && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Parar a comissão a partir de {mesBR(mes)}? Os meses anteriores continuam valendo.</p>}
      <div className="flex flex-wrap justify-end gap-2">{vigentes.length > 0 && (parar ? <button type="button" disabled={ocupado} onClick={() => void enviar({ acao: 'parar' }, 'Comissão encerrada.')} className="min-h-10 rounded-lg bg-red-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">Confirmar</button> : <button type="button" onClick={() => setParar(true)} className={b}>Parar comissão</button>)}
        <button type="button" onClick={() => setAberto(false)} className={b}>Voltar</button>
        <button type="button" disabled={ocupado || !!problema || !dia} onClick={() => void enviar({ modo: linhas.length > 1 ? modo : 'faixa_total', faixas, diaPagamento: Number(dia) }, 'Comissão salva.')} className="min-h-10 rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-60">{ocupado ? 'Salvando...' : 'Salvar comissão'}</button></div>
    </div>}
  </section>
}
