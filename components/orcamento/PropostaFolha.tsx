'use client'
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { linkDa3D } from '@/lib/porta3d'
import TipologiaMiniatura from './TipologiaMiniatura'
import type { ContextoProposta } from '@/lib/orcamentoPropostaDados'
import { calcularDesconto, condicoesDaProposta, dadosDoItem, numeroDaVersao, refDoItem, servicosDaProposta, telefoneBR, type Proposta } from '@/lib/orcamentoProposta'

const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const data = (v: string) => v ? v.split('-').reverse().join('/') : '—'
/** Cadastro todo em maiúsculas fica legível na proposta; o que já tem minúsculas não muda. */
const caixa = (v: unknown) => { const s = String(v || '').trim(); return s && s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s.\-/(])([^\s.\-/(])/g, (_: string, a: string, b: string) => a + b.toUpperCase()).replace(/\b(D[aeo]s?|E|Em)\b/g, x => x.toLowerCase()).replace(/\/([A-Z][a-z])$/, x => x.toUpperCase()) : s }
const um = (v: any) => Array.isArray(v) ? v[0] : v
const linhas = (v: (string | null | undefined | false)[]) => v.map(x => String(x || '').trim()).filter(Boolean)

function Ver3D({ link }: { link: string }) {
  const [img, setImg] = useState('')
  useEffect(() => { let vivo = true; QRCode.toDataURL(link, { margin: 1, width: 320, errorCorrectionLevel: 'L' }).then(x => { if (vivo) setImg(x) }).catch(() => {}); return () => { vivo = false } }, [link])
  // eslint-disable-next-line @next/next/no-img-element
  return img ? <a href={link} target="_blank" rel="noreferrer" className="block text-center text-[10px] leading-tight text-slate-700"><img src={img} alt="QR Code para ver em 3D" className="mx-auto h-[21mm] w-[21mm]" />Veja em 3D</a> : <span className="block h-[25mm] w-[21mm]" />
}

/** A folha que o cliente recebe. Nunca mostra custo, margem, quilo ou sobra. */
export default function PropostaFolha({ orcamento, politicas, componentes, contexto, refs }: { orcamento: any; politicas: any[]; componentes: any[]; contexto: ContextoProposta; refs?: Set<string> | null }) {
  const [origem, setOrigem] = useState(''); useEffect(() => { setOrigem(window.location.origin) }, [])
  const p: Proposta = orcamento.proposta || {}, { empresa, padrao, vendedor } = contexto, c = condicoesDaProposta(orcamento, padrao)
  const venda = new Map<string, number>(politicas.map(x => [String(x.item_ref), Number(x.preco_venda || 0)]))
  const todos: any[] = Array.isArray(orcamento.itens) ? orcamento.itens : [], itens = todos.map((item, i) => ({ item, i, d: dadosDoItem(item, i, orcamento) })).filter(x => !refs || refs.has(x.d.ref))
  const servicos = servicosDaProposta(componentes, p), parcial = !!refs && itens.length < todos.length
  const bruto = parcial ? itens.reduce((s, x) => s + (venda.get(x.d.ref) || 0), 0) : Number(orcamento.valor_estimado || 0) + Number(p.desconto_aplicado || 0)
  // Numa proposta só com parte dos itens, desconto em reais vale para o conjunto e não é repetido.
  const desc = parcial ? calcularDesconto({ ...p, desconto: p.desconto?.tipo === 'pct' ? p.desconto : null, descontos_itens: Object.fromEntries(Object.entries(p.descontos_itens || {}).filter(([r]) => refs!.has(r))) }, bruto, venda) : { ...calcularDesconto(p, bruto, venda), total: Number(p.desconto_aplicado || 0), liquido: Number(orcamento.valor_estimado || 0) }
  const visiveis = servicos.filter(s => s.modo !== 'ocultar' && !parcial), valores = p.mostrar_valores !== false
  const cliente = um(orcamento.clientes), obra = um(orcamento.obras), numero = numeroDaVersao(orcamento)
  const enderecoObra = linhas([[orcamento.obra_endereco, orcamento.obra_numero].filter(Boolean).join(', '), orcamento.obra_bairro, [orcamento.obra_cidade || obra?.cidade || orcamento.cidade, orcamento.obra_uf].filter(Boolean).join('/')])
  const cond = ([['Forma de pagamento', c.formaPagamento], ['Prazo de entrega', c.prazo], ['Validade do orçamento', c.validadeDias ? `${c.validadeDias} dias, até ${data(c.validaAte)}` : ''], ['Observações', c.observacoes]] as [string, string][]).filter(x => x[1].trim())

  return <article className="folha-orcamento documento-impresso mx-auto max-w-[210mm] rounded-2xl border bg-white p-5 text-[13px] leading-snug text-slate-800 shadow-sm sm:p-10">
    <header className="flex flex-wrap items-center gap-4 border-b-2 border-emerald-600 pb-4">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={empresa?.logoUrl || '/icons/icon-mark.png'} alt="" className="h-20 w-24 object-contain" />
      <div className="min-w-0 flex-1"><h1 className="text-lg font-bold text-slate-950">{caixa(empresa?.nome) || 'Esquadrifácio Soluções em Alumínio'}</h1>
        {linhas([empresa?.cnpj && `CNPJ ${empresa.cnpj}`, [caixa(empresa?.endereco), caixa(empresa?.cidadeUf), empresa?.cep && `CEP ${empresa.cep}`].filter(Boolean).join(', '), [telefoneBR(empresa?.tel), empresa?.email].filter(Boolean).join(' · ')]).map(x => <p key={x} className="text-xs">{x}</p>)}</div>
      <div className="text-right text-xs"><p className="uppercase">Orçamento</p><p className="text-2xl font-bold text-slate-950">{numero}</p><p>Emitido em {data(c.emitidaEm)}</p>{c.validadeDias > 0 && <p>Validade: {c.validadeDias} dias</p>}{vendedor.nome && <p>Vendedor: {caixa(vendedor.nome)}</p>}{vendedor.telefone && <p>{vendedor.telefone}</p>}</div>
    </header>

    <section className="mt-4 grid grid-cols-2 gap-3">
      <div className="rounded-lg border p-3"><h2 className="text-[11px] font-bold uppercase text-emerald-800">Cliente</h2><p className="mt-1 text-sm font-bold text-slate-950">{caixa(cliente?.nome || orcamento.cliente_nome) || 'Cliente'}</p>{telefoneBR(orcamento.cliente_whatsapp) && <p>{telefoneBR(orcamento.cliente_whatsapp)}</p>}</div>
      <div className="rounded-lg border p-3"><h2 className="text-[11px] font-bold uppercase text-emerald-800">Obra</h2><p className="mt-1 text-sm font-bold text-slate-950">{caixa(obra?.nome || orcamento.obra_nome) || enderecoObra[0] || '—'}</p>{enderecoObra.map(x => <p key={x}>{x}</p>)}</div>
    </section>

    <h2 className="mb-2 mt-5 text-sm font-bold text-slate-950">Itens do orçamento</h2>
    <div className="space-y-2">{itens.map(({ item, i, d }) => { const total = venda.get(refDoItem(item, i)) || Number(item?.preco_total || 0), link = p.mostrar_3d !== false && origem ? linkDa3D(item, i, orcamento, origem) : null
      return <section key={d.ref} className="quebra-evitar grid grid-cols-[104px_minmax(0,1fr)] items-center gap-3 rounded-lg border p-2.5 sm:grid-cols-[128px_minmax(0,1fr)_96px_82px] print:grid-cols-[128px_minmax(0,1fr)_96px_82px]">
        <div><span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">Item {i + 1}</span><div className="mt-1 h-24 overflow-hidden rounded [&_div]:!bg-none">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {/correr/i.test(d.nome) || !item?.foto_url ? <TipologiaMiniatura nome={`${d.nome} ${item?.configuracao_nome || ''}`} detalhes={{ folhas: item?.folhas || '', largura: String(item?.largura_mm || ''), altura: String(item?.altura_mm || ''), variaveis: item?.variaveis || {} }} /> : <img src={item.foto_url} alt="" className="h-full w-full object-contain" />}</div></div>
        <div className="min-w-0"><h3 className="text-sm font-bold text-slate-950">{d.nome}</h3>{d.descricao && <p className="text-xs">{d.descricao}</p>}
          <dl className="mt-1 grid gap-x-3 text-xs sm:grid-cols-2 print:grid-cols-2">{d.campos.map(([k, v]) => <div key={k}><dt className="inline font-bold">{k}: </dt><dd className="inline">{v}</dd></div>)}</dl>
          {d.observacao && <p className="mt-1 whitespace-pre-line border-l-[3px] border-emerald-600 pl-2 text-xs"><b>Observação:</b> {d.observacao}</p>}</div>
        <div className="col-start-2 text-left text-xs sm:col-start-3 sm:text-right print:col-start-3 print:text-right"><p>Quantidade</p><p className="text-sm font-bold text-slate-950">{String(d.quantidade).padStart(2, '0')}</p>{valores && total > 0 && <><p className="mt-1.5 text-sm font-bold text-slate-950">{money(total)}</p>{d.quantidade > 1 && <p>{money(total / d.quantidade)} cada</p>}</>}</div>
        {link && <div className="col-start-2 sm:col-start-4 print:col-start-4"><Ver3D link={link} /></div>}
      </section> })}</div>

    {visiveis.length > 0 && <section className="quebra-evitar mt-4"><h2 className="mb-1 text-sm font-bold text-slate-950">Serviços e itens avulsos</h2><table className="w-full text-xs"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Descrição</th><th className="p-2">Quantidade</th><th className="p-2 text-right">Valor</th></tr></thead><tbody>{visiveis.map(s => <tr key={s.chave} className="border-b"><td className="p-2">{s.descricao}</td><td className="p-2">{s.quantidade.toLocaleString('pt-BR')}</td><td className="p-2 text-right">{s.modo === 'preco' && valores ? money(s.valor) : 'Incluso no total'}</td></tr>)}</tbody></table></section>}

    <section className="quebra-evitar ml-auto mt-4 max-w-sm">
      {desc.total > 0 && <dl className="mb-2 text-xs"><div className="flex justify-between border-b px-3 py-1.5"><dt>Subtotal</dt><dd>{money(bruto)}</dd></div><div className="flex justify-between border-b px-3 py-1.5"><dt>Desconto{p.desconto?.tipo === 'pct' && !desc.nosItens ? ` de ${Number(p.desconto.valor).toLocaleString('pt-BR')}%` : ''}</dt><dd>- {money(desc.total)}</dd></div></dl>}
      <div className="valor-total flex items-center justify-between rounded-lg bg-emerald-950 px-4 py-3 text-white"><span>Valor total</span><strong className="text-xl">{money(desc.liquido)}</strong></div>
    </section>

    <section className="quebra-evitar mt-5">
      {cond.length > 0 && <><h2 className="mb-1 text-sm font-bold text-slate-950">Condições</h2><dl className="text-xs">{cond.map(([k, v]) => <div key={k} className="grid grid-cols-[170px_1fr] gap-2 border-b px-2 py-1.5"><dt className="font-bold">{k}</dt><dd className="whitespace-pre-line">{v}</dd></div>)}</dl></>}
      <div className="mt-12 grid grid-cols-2 gap-8 text-center text-xs"><div className="border-t border-slate-700 pt-1"><p>{caixa(empresa?.nomeFantasia) || 'Esquadrifácio'}</p><p>{caixa(vendedor.nome)}</p></div><div className="border-t border-slate-700 pt-1"><p>Aceite do cliente</p><p>Data: ____/____/______</p></div></div>
    </section>
  </article>
}
