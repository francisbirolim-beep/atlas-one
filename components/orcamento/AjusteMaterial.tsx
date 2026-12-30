'use client'
// Uma janela só para trocar, tirar, incluir e mudar o tamanho de material do orçamento.
import { useMemo, useState } from 'react'
import { bateBusca } from '@/lib/texto'
import { rotuloVidro } from '@/lib/orcamentoVidro'
import { erroDoAjuste, lerMedidaVidro, type TipoAjuste } from '@/lib/orcamentoAjustes'
import type { ComponentePrecificacao, ProdutoPrecificacao } from '@/lib/orcamentoPrecificacao'

export type PedidoAjuste = { modo: 'trocar' | 'tirar' | 'incluir' | 'tamanho'; tipo: TipoAjuste; componente?: ComponentePrecificacao; ref?: string }
export type RespostaAjuste = { escopo: 'esta' | 'todas' | 'padrao'; ref: string; destino: ProdutoPrecificacao | null; vidro: string; quantidade: number; comprimento: number | null; largura: number; altura: number; pecas: number; motivo: string }
type Esquadria = { ref: string; nome: string; tipologiaId: string | null }
const NOME = { perfil: 'perfil', acessorio: 'acessório', vidro: 'vidro', outro: 'item' } as const
const campo = 'mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base'
const n = (v: string) => Number(v.trim().replace(/\./g, v.includes(',') ? '' : '.').replace(',', '.')) || 0

export default function AjusteMaterial({ pedido, esquadrias, comEste, produtos, vidros, vidroAtual, podePadrao, ocupado, erro, fechar, confirmar }: {
  pedido: PedidoAjuste; esquadrias: Esquadria[]; /** esquadrias do orçamento que têm este mesmo item */ comEste: string[]; produtos: ProdutoPrecificacao[]; vidros: string[]; vidroAtual: string; podePadrao: boolean; ocupado: boolean; erro: string; fechar: () => void; confirmar: (r: RespostaAjuste) => void
}) {
  const { modo, tipo, componente: c } = pedido, medida = lerMedidaVidro(c?.descricao || '')
  const [busca, setBusca] = useState(''), [destino, setDestino] = useState<ProdutoPrecificacao | null>(null), [vidro, setVidro] = useState(modo === 'incluir' ? vidroAtual : '')
  const [ref, setRef] = useState(pedido.ref || c?.item_ref || esquadrias[0]?.ref || ''), [escopo, setEscopo] = useState<RespostaAjuste['escopo']>('esta'), [motivo, setMotivo] = useState(''), [aviso, setAviso] = useState('')
  const [qtd, setQtd] = useState('1'), [corte, setCorte] = useState(''), [larg, setLarg] = useState(medida ? String(medida.largura_mm) : ''), [alt, setAlt] = useState(medida ? String(medida.altura_mm) : ''), [pecas, setPecas] = useState(String(medida?.pecas || 1))
  const escolheProduto = tipo !== 'vidro' && (modo === 'trocar' || modo === 'incluir'), achados = useMemo(() => escolheProduto && busca.trim().length > 1 ? produtos.filter(p => p.categoria === tipo && p.codigo && p.codigo !== c?.codigo && bateBusca(busca, p.codigo, p.nome)).slice(0, 12) : [], [escolheProduto, busca, produtos, tipo, c?.codigo])
  const outras = comEste.filter(r => r !== ref).length, temTipologia = !!esquadrias.find(e => e.ref === ref)?.tipologiaId
  const titulo = modo === 'trocar' ? `Trocar ${NOME[tipo]}` : modo === 'tirar' ? `Tirar ${NOME[tipo]}` : modo === 'tamanho' ? 'Mudar o tamanho do vidro' : `Incluir ${NOME[tipo]}`
  const opcoes = ([['esta', modo === 'incluir' ? 'Só na esquadria escolhida' : 'Só nesta esquadria', ''], ...(outras > 0 && (tipo !== 'vidro' || modo === 'trocar') || modo === 'incluir' && esquadrias.length > 1 ? [['todas', modo === 'incluir' ? `Em todas as ${esquadrias.length} esquadrias` : `Em todas deste orçamento que usam (${outras + 1})`, '']] : []), ...(tipo !== 'vidro' && podePadrao && temTipologia && (modo === 'incluir' || c?.codigo) ? [['padrao', 'Virar padrão desta tipologia', 'Vale aqui e nos próximos orçamentos da empresa. Dá para tirar depois.']] : [])] as [RespostaAjuste['escopo'], string, string][])
  function enviar() {
    const r: RespostaAjuste = { escopo, ref, destino, vidro, quantidade: n(qtd), comprimento: corte.trim() ? n(corte) : null, largura: n(larg), altura: n(alt), pecas: n(pecas), motivo }
    const e = tipo === 'vidro' && modo === 'trocar' ? (vidro ? '' : 'Escolha o vidro.') : erroDoAjuste({ tipo, acao: modo === 'incluir' ? 'adicionar' : modo === 'tirar' ? 'remover' : 'substituir', quantidade: r.quantidade, comprimento: r.comprimento, temDestino: !!destino, dados: tipo === 'vidro' && modo !== 'tirar' ? { vidro, largura_mm: r.largura, altura_mm: r.altura, pecas: r.pecas } : undefined })
    setAviso(e); if (!e) confirmar(r)
  }
  return <div role="dialog" aria-modal="true" aria-label={titulo} className="fixed inset-0 !m-0 z-[95] overflow-y-auto bg-slate-950/60 p-3 sm:p-6"><form onSubmit={e => { e.preventDefault(); enviar() }} className="mx-auto max-w-xl space-y-4 rounded-2xl bg-white p-4 text-slate-900 sm:p-5">
    <div><h2 className="text-lg font-bold">{titulo}</h2>{c && <p className="break-words text-sm text-slate-700">{tipo === 'vidro' ? [vidroAtual && rotuloVidro(vidroAtual), c.descricao].filter(Boolean).join(' · ') : [c.codigo, c.descricao].filter(Boolean).join(' · ')}</p>}</div>
    {modo === 'incluir' && esquadrias.length > 1 && escopo !== 'todas' && <label className="block text-sm font-semibold">Em qual esquadria<select className={campo} value={ref} onChange={e => setRef(e.target.value)}>{esquadrias.map(e => <option key={e.ref} value={e.ref}>{e.nome}</option>)}</select></label>}
    {escolheProduto && <div><label className="block text-sm font-semibold">{modo === 'trocar' ? 'Trocar por' : 'Qual'}: código ou nome<input className={campo} value={busca} onChange={e => { setBusca(e.target.value); setDestino(null) }} autoFocus /></label>
      {destino ? <p className="mt-2 rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{destino.codigo} · {destino.nome}</p> : busca.trim().length > 1 && (achados.length ? <ul className="mt-2 max-h-56 divide-y overflow-y-auto rounded-lg border">{achados.map(p => <li key={p.id}><button type="button" onClick={() => { setDestino(p); setBusca(p.codigo || '') }} className="min-h-11 w-full px-3 py-2 text-left text-sm hover:bg-slate-50"><b>{p.codigo}</b> · {p.nome}</button></li>)}</ul> : <p className="mt-2 text-sm text-slate-600">Nada encontrado no cadastro.</p>)}</div>}
    {tipo === 'vidro' && (modo === 'trocar' || modo === 'incluir') && <label className="block text-sm font-semibold">{modo === 'trocar' ? 'Trocar por' : 'Vidro'}<select className={campo} value={vidro} onChange={e => setVidro(e.target.value)}><option value="">Escolha</option>{vidros.filter(v => modo !== 'trocar' || v !== vidroAtual).map(v => <option key={v} value={v}>{rotuloVidro(v)}</option>)}</select></label>}
    {tipo === 'vidro' && (modo === 'tamanho' || modo === 'incluir') && <div className="grid grid-cols-3 gap-2">{([['Largura (mm)', larg, setLarg], ['Altura (mm)', alt, setAlt], ['Peças', pecas, setPecas]] as const).map(([t, v, f]) => <label key={t} className="block text-sm font-semibold">{t}<input className={campo} inputMode="numeric" value={v} onChange={e => f(e.target.value)} /></label>)}</div>}
    {tipo !== 'vidro' && modo === 'incluir' && <div className="grid grid-cols-2 gap-2"><label className="block text-sm font-semibold">Quantidade{escopo === 'padrao' ? ' por esquadria' : ''}<input className={campo} inputMode="decimal" value={qtd} onChange={e => setQtd(e.target.value)} /></label>{tipo === 'perfil' && <label className="block text-sm font-semibold">Tamanho do corte (mm)<input className={campo} inputMode="numeric" value={corte} onChange={e => setCorte(e.target.value)} /></label>}</div>}
    {modo === 'tirar' && tipo !== 'vidro' && c?.codigo && <p className="text-sm text-slate-700">Sai tudo o que usa o código {c.codigo} na esquadria.</p>}
    {opcoes.length > 1 && <fieldset><legend className="text-sm font-semibold">Onde vale</legend><div className="mt-1 space-y-2">{opcoes.map(([k, t, d]) => <label key={k} className={`flex min-h-11 items-start gap-3 rounded-lg border p-3 text-sm ${escopo === k ? 'border-blue-600 ring-1 ring-blue-600' : ''}`}><input type="radio" name="escopo" className="mt-0.5 h-5 w-5" checked={escopo === k} onChange={() => setEscopo(k)} /><span><b>{t}</b>{d && <span className="block text-slate-700">{d}</span>}</span></label>)}</div></fieldset>}
    {escopo === 'padrao' && tipo === 'perfil' && modo === 'incluir' && <p className="text-sm text-amber-900">Este corte fica fixo em qualquer medida. Se ele muda com o tamanho, peça a fórmula na Engenharia.</p>}
    <label className="block text-sm font-semibold">Motivo, se quiser anotar<input className={campo} maxLength={300} value={motivo} onChange={e => setMotivo(e.target.value)} /></label>
    {(aviso || erro) && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{aviso || erro}</p>}
    <div className="flex gap-2"><button type="button" onClick={fechar} disabled={ocupado} className="min-h-12 flex-1 rounded-xl border font-semibold">Voltar</button><button disabled={ocupado} className={`min-h-12 flex-1 rounded-xl font-bold text-white disabled:opacity-50 ${modo === 'tirar' ? 'bg-red-700' : 'bg-blue-900'}`}>{ocupado ? 'Calculando…' : modo === 'trocar' ? 'Trocar' : modo === 'tirar' ? 'Tirar' : modo === 'incluir' ? 'Incluir' : 'Mudar'}</button></div>
  </form></div>
}
