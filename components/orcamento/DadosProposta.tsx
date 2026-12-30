'use client'
// Onde se escreve o que sai na proposta: condições, desconto, texto dos itens e serviços.
import { useMemo, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { salvarPadraoProposta, salvarProposta, type ContextoProposta } from '@/lib/orcamentoPropostaDados'
import { calcularDesconto, condicoesDaProposta, dadosDoItem, descontoPrecisaLiberar, motivoDaTrava, orcamentoTravado, prazoPelaCor, servicosDaProposta, type Desconto, type PadraoProposta, type Proposta, type ServicoNaProposta } from '@/lib/orcamentoProposta'

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const numero = (v: string) => { const s = v.trim(); return Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s) || 0 }
const campo = 'mt-1 min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm'

export function CampoDesconto({ valor, base, rotulo, desativado, aoMudar }: { valor: Desconto | null | undefined; base: number; rotulo: string; desativado?: boolean; aoMudar: (d: Desconto | null) => void }) {
  const [tipo, setTipo] = useState<Desconto['tipo']>(valor?.tipo || 'pct'), [texto, setTexto] = useState(valor?.valor ? String(valor.valor).replace('.', ',') : '')
  const mandar = (t: Desconto['tipo'], s: string) => { const v = numero(s); aoMudar(v > 0 ? { tipo: t, valor: v } : null) }
  const v = numero(texto), outro = v > 0 && base > 0 ? (tipo === 'pct' ? money(base * Math.min(v, 100) / 100) : `${(Math.min(v, base) / base * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`) : ''
  return <div className="flex items-center gap-2"><select aria-label={`${rotulo}: tipo`} disabled={desativado} value={tipo} onChange={e => { const t = e.target.value as Desconto['tipo']; setTipo(t); mandar(t, texto) }} className="min-h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm"><option value="pct">%</option><option value="valor">R$</option></select>
    <input aria-label={rotulo} disabled={desativado} inputMode="decimal" placeholder="0" value={texto} onChange={e => { setTexto(e.target.value); mandar(tipo, e.target.value) }} className={`min-h-11 w-24 rounded-xl border px-3 text-sm ${v > 0 ? 'border-amber-500 bg-amber-50 font-bold text-amber-950' : 'border-slate-300'}`} />{outro && <span className="text-xs text-slate-600">= {outro}</span>}</div>
}

export default function DadosProposta({ orcamento, politicas, componentes, contexto, aoSalvar }: { orcamento: any; politicas: any[]; componentes: any[]; contexto: ContextoProposta; aoSalvar: () => Promise<void> }) {
  const salvo: Proposta = orcamento.proposta || {}, { padrao, master } = contexto, c0 = condicoesDaProposta(orcamento, padrao), autoPrazo = prazoPelaCor(orcamento, padrao)
  const [f, setF] = useState({ emitida: c0.emitidaEm, validade: String(c0.validadeDias), pagamento: c0.formaPagamento, prazo: c0.prazo, observacoes: c0.observacoes })
  const [comoPadrao, setComoPadrao] = useState<Record<string, boolean>>({}), [valores, setValores] = useState(salvo.mostrar_valores !== false), [em3d, setEm3d] = useState(salvo.mostrar_3d !== false)
  const [desconto, setDesconto] = useState<Desconto | null>(salvo.desconto || null), [porItem, setPorItem] = useState<Record<string, Desconto>>(salvo.descontos_itens || {}), [servicos, setServicos] = useState<Record<string, ServicoNaProposta>>(salvo.servicos || {})
  const itens = useMemo(() => (Array.isArray(orcamento.itens) ? orcamento.itens : []).map((i: any, x: number) => dadosDoItem(i, x, orcamento)), [orcamento])
  const [textos, setTextos] = useState<Record<string, { descricao: string; observacao: string }>>(() => Object.fromEntries(itens.map((d: any) => [d.ref, { descricao: d.descricao, observacao: d.observacao }])))
  const [salvando, setSalvando] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  const vendido = orcamentoTravado(orcamento), venda = new Map<string, number>(politicas.map(p => [String(p.item_ref), Number(p.preco_venda || 0)]))
  const bruto = Number(orcamento.valor_estimado || 0) + Number(salvo.desconto_aplicado || 0), d = calcularDesconto({ desconto, descontos_itens: porItem }, bruto, venda), falta = descontoPrecisaLiberar(d.pct, salvo, padrao)

  async function salvar(liberar = false) {
    setSalvando(true); setErro(''); setAviso('')
    const mudouTexto = itens.filter((i: any) => textos[i.ref] && (textos[i.ref].descricao !== i.descricao || textos[i.ref].observacao !== i.observacao))
    const r = await salvarProposta(orcamento.id, {
      ...(f.emitida !== c0.emitidaEm ? { emitida_em: f.emitida } : {}), validade_dias: numero(f.validade), forma_pagamento: f.pagamento.trim(), observacoes: f.observacoes.trim(), mostrar_valores: valores, mostrar_3d: em3d, desconto, descontos_itens: porItem, servicos,
      // Prazo igual ao automático continua acompanhando a cor; escrito à mão, fica como está.
      prazo: f.prazo.trim() === autoPrazo ? undefined : f.prazo.trim(),
      ...(liberar ? { liberacao: { pct: Math.round(d.pct * 100) / 100, em: new Date().toISOString() } } : {}),
    }, mudouTexto.length ? Object.fromEntries(mudouTexto.map((i: any) => [i.ref, { ...(textos[i.ref].descricao !== i.descricao ? { descricao_proposta: textos[i.ref].descricao.trim() } : {}), ...(textos[i.ref].observacao !== i.observacao ? { observacao_cliente: textos[i.ref].observacao.trim() || null } : {}) }])) : undefined)
    if (r.ok && master) {
      const novo: Partial<PadraoProposta> = {}
      if (comoPadrao.validade) novo.validade_dias = numero(f.validade); if (comoPadrao.pagamento) novo.forma_pagamento = f.pagamento.trim(); if (comoPadrao.observacoes) novo.observacoes = f.observacoes.trim()
      if (comoPadrao.prazo) { if (autoPrazo === padrao.prazo_normal) novo.prazo_normal = f.prazo.trim(); else novo.prazo_especial = f.prazo.trim() }
      if (Object.keys(novo).length && !await salvarPadraoProposta(novo)) { setSalvando(false); setErro('O orçamento foi salvo, mas o padrão não. Tente de novo.'); await aoSalvar(); return }
    }
    setSalvando(false)
    if (!r.ok) { setErro(r.error); return }
    setAviso('Salvo.'); setComoPadrao({}); await aoSalvar()
  }
  const escolha = (k: string) => master && !vendido && <label className="mt-1 flex min-h-8 items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={!!comoPadrao[k]} onChange={e => setComoPadrao({ ...comoPadrao, [k]: e.target.checked })} /> Salvar também como padrão dos próximos</label>

  return <section className="rounded-2xl border bg-white p-5"><h2 className="font-bold text-slate-900">Dados da proposta</h2><p className="text-xs text-slate-600">O que você escrever aqui sai no PDF. Campo vazio não aparece para o cliente.</p>
    {vendido && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{motivoDaTrava(orcamento)}</p>}
    <fieldset disabled={vendido || salvando} className="mt-4 grid gap-4 md:grid-cols-2">
      <div className="grid grid-cols-2 gap-3"><label className="text-sm font-semibold">Data da proposta<input type="date" className={campo} value={f.emitida} onChange={e => setF({ ...f, emitida: e.target.value })} /></label><div><label className="text-sm font-semibold">Validade (dias)<input inputMode="numeric" className={campo} value={f.validade} onChange={e => setF({ ...f, validade: e.target.value })} /></label>{escolha('validade')}</div></div>
      <div><label className="text-sm font-semibold">Forma de pagamento<input data-preserve-case="true" className={campo} value={f.pagamento} onChange={e => setF({ ...f, pagamento: e.target.value })} /></label>{escolha('pagamento')}</div>
      <div><label className="text-sm font-semibold">Prazo de entrega<input data-preserve-case="true" className={campo} value={f.prazo} onChange={e => setF({ ...f, prazo: e.target.value })} /></label>{f.prazo.trim() !== autoPrazo && <p className="mt-1 text-xs text-amber-800">Pela cor seria: {autoPrazo}. <button type="button" className="font-bold underline" onClick={() => setF({ ...f, prazo: autoPrazo })}>Usar esse</button></p>}{escolha('prazo')}</div>
      <div><label className="text-sm font-semibold">Observações para o cliente<textarea rows={2} className={campo} value={f.observacoes} onChange={e => setF({ ...f, observacoes: e.target.value })} /></label>{escolha('observacoes')}</div>
    </fieldset>

    <fieldset disabled={vendido || salvando} className="mt-5 border-t pt-4"><legend className="sr-only">Desconto</legend><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="mb-1 text-sm font-semibold">Desconto geral</p><CampoDesconto rotulo="Desconto geral" valor={desconto} base={bruto - d.nosItens} desativado={vendido} aoMudar={setDesconto} /></div>
      <dl className="text-sm">{d.total > 0 && <><div className="flex justify-between gap-8"><dt>Subtotal</dt><dd>{money(bruto)}</dd></div><div className="flex justify-between gap-8 text-amber-900"><dt>Desconto</dt><dd>- {money(d.total)} ({d.pct.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%)</dd></div></>}<div className="flex justify-between gap-8 text-lg font-bold text-emerald-800"><dt>Total do cliente</dt><dd>{money(d.liquido)}</dd></div></dl></div>
      {falta && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Desconto acima de {padrao.limite_desconto_pct.toLocaleString('pt-BR')}%. {master ? 'Salve e libere para a proposta poder sair.' : 'Ao salvar, a proposta fica esperando a liberação do responsável.'}</p>}
      <label className="mt-3 flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={valores} onChange={e => setValores(e.target.checked)} /> Mostrar o valor de cada item na proposta (desmarcado, sai só o total)</label>
      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={em3d} onChange={e => setEm3d(e.target.checked)} /> Colocar o QR Code para o cliente ver a peça em 3D (portas e janelas de correr)</label>
    </fieldset>

    <details className="mt-3 border-t pt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-bold">Texto, observação e desconto de cada tipologia</summary><div className="space-y-3">{itens.map((i: any, x: number) => <fieldset key={i.ref} disabled={vendido || salvando} className={`grid gap-3 rounded-xl border p-3 md:grid-cols-2 ${porItem[i.ref] ? 'border-amber-400 bg-amber-50/40' : ''}`}><legend className="px-1 text-sm font-bold">Item {x + 1}: {i.nome}</legend>
      <label className="text-xs font-semibold">Descrição<textarea rows={2} className={campo} value={textos[i.ref]?.descricao || ''} onChange={e => setTextos({ ...textos, [i.ref]: { ...textos[i.ref], descricao: e.target.value } })} /></label>
      <label className="text-xs font-semibold">Observação (vai também para a produção e a instalação)<textarea rows={2} placeholder="Ex.: Puxador de 1.200 mm, cor preta." className={campo} value={textos[i.ref]?.observacao || ''} onChange={e => setTextos({ ...textos, [i.ref]: { ...textos[i.ref], observacao: e.target.value } })} /></label>
      <div><p className="mb-1 text-xs font-semibold">Desconto só desta tipologia ({money(venda.get(i.ref) || 0)})</p><CampoDesconto rotulo={`Desconto do item ${x + 1}`} valor={porItem[i.ref]} base={venda.get(i.ref) || 0} desativado={vendido} aoMudar={v => { const n = { ...porItem }; if (v) n[i.ref] = v; else delete n[i.ref]; setPorItem(n) }} /></div></fieldset>)}</div></details>

    {servicosDaProposta(componentes, { servicos }).length > 0 && <details className="border-t pt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm font-bold">Serviços e avulsos na proposta</summary><ul className="divide-y">{servicosDaProposta(componentes, { servicos }).map(s => <li key={s.chave} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span>{s.descricao}{s.dentro ? ' (já dentro do preço da tipologia)' : ` · ${money(s.valor)}`}</span><select aria-label={`Como mostrar ${s.descricao}`} disabled={vendido || salvando} value={s.modo} onChange={e => setServicos({ ...servicos, [s.chave]: e.target.value as ServicoNaProposta })} className="min-h-11 rounded-xl border px-2 text-sm">{!s.dentro && <option value="preco">Mostrar com valor</option>}<option value="quantidade">Só quantidade (incluso no total)</option><option value="ocultar">Não mostrar</option></select></li>)}</ul></details>}

    {erro && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}{aviso && <p role="status" className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">{aviso}</p>}
    {!vendido && <div className="mt-4 flex flex-wrap justify-end gap-2">{falta && master && <button type="button" disabled={salvando} onClick={() => void salvar(true)} className="min-h-11 rounded-xl border border-amber-500 px-4 text-sm font-bold text-amber-900">Salvar e liberar o desconto</button>}<button type="button" disabled={salvando} onClick={() => void salvar()} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white disabled:opacity-50">{salvando ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Salvar dados da proposta</button></div>}
  </section>
}
