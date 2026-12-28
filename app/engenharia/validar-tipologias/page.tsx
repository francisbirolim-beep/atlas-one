'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, CheckCircle2, ChevronRight, CircleAlert, ClipboardCheck, Loader2, Printer, RotateCcw } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import CroquiCorrer from '@/components/orcamento/CroquiCorrer'
import { ajustarRespostas, estadosDasPerguntas } from '@/lib/orcamentoVariaveisPadrao'
import { opcaoNaoValidada, opcaoPermitida, type RegraTipologia } from '@/lib/engenhariaRegrasTipologia'
import { calcularReceita, compararComWvetro, medidaDoVao, type LinhaComparada, type MetaFila, type ReceitaFila, type SituacaoFila } from '@/lib/validacaoTipologias'

type ItemLista = { id: string; tipologia: { label: string; ordem: number } | null; linha: string; grupo: string; folhas: number; situacao: SituacaoFila; iguais: number; comparados: number }
type Proxima = { nome: string; linha: string; amostras: number }
type Detalhe = {
  item: { id: string; status: string; ativo: boolean; versao: number; variaveis: ReceitaFila['variaveis']; pecas: ReceitaFila['pecas']; acessorios: ReceitaFila['acessorios']; vidro: ReceitaFila['vidro']; metadados_editor: { folgas?: ReceitaFila['folgas']; fila: MetaFila & { perguntas: { variaveis: { chave: string; ordem: number; obrigatorio: boolean }[]; regras: RegraTipologia[] } } }; tipologia: { label: string } | null }
  variaveis: { id: string; chave: string; label: string }[]
  opcoes: { variavel_id: string; chave: string; label: string }[]
  podeValidar: boolean
}

const SITUACAO: Record<SituacaoFila, { texto: string; cor: string }> = {
  a_validar: { texto: 'Pronta para validar', cor: 'bg-amber-100 text-amber-900' },
  ajustar: { texto: 'Com diferença apontada', cor: 'bg-red-100 text-red-800' },
  falta_dado: { texto: 'Falta informação', cor: 'bg-slate-200 text-slate-700' },
  liberada: { texto: 'No orçamento', cor: 'bg-emerald-100 text-emerald-800' },
}
const painel = 'rounded-xl border border-slate-200 bg-white p-3 sm:p-4'
const botao = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50'
const n = (v: number | null) => v === null || Number.isNaN(v) ? '—' : (Math.round(v * 1000) / 1000).toLocaleString('pt-BR')
const dia = (d: string) => d.slice(0, 10).split('-').reverse().join('/')
const erroDe = (e: unknown, padrao: string) => e instanceof Error ? e.message : padrao
const limparLinha = (l: string) => { const x = l.replace(/^(L\.|LINHA)\s*/i, '').trim(); return /^\d+$/.test(x) ? `Linha ${x}` : x.charAt(0).toUpperCase() + x.slice(1).toLowerCase() }

async function api(caminho: string, corpo?: unknown) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw Error('Sessão expirada. Entre novamente.')
  const res = await fetch('/api/engenharia/validar-tipologias' + caminho, { method: corpo ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(j.error || 'Não foi possível concluir.')
  return j
}

export default function ValidarTipologiasPage() {
  const [itens, setItens] = useState<ItemLista[] | null>(null)
  const [proximas, setProximas] = useState<Proxima[]>([])
  const [linha, setLinha] = useState<string | null>(null)
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null)
  const [abrindo, setAbrindo] = useState('')
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async () => {
    try { const j = await api(''); setItens(j.itens); setProximas(j.proximas) }
    catch (e) { setErro(erroDe(e, 'Erro ao carregar.')); setItens(atual => atual || []) }
  }, [])
  useEffect(() => { void carregar() }, [carregar])

  async function abrir(id: string) {
    setErro(''); setAviso(''); setAbrindo(id)
    try { setDetalhe(await api('?id=' + id)); window.scrollTo({ top: 0 }) } catch (e) { setErro(erroDe(e, 'Erro ao abrir.')) } finally { setAbrindo('') }
  }

  const linhas = useMemo(() => {
    const m = new Map<string, { nome: string; itens: ItemLista[]; proximas: Proxima[] }>()
    const de = (nome: string) => { if (!m.has(nome)) m.set(nome, { nome, itens: [], proximas: [] }); return m.get(nome)! }
    for (const i of itens || []) de(i.linha).itens.push(i)
    for (const p of proximas) de(limparLinha(p.linha)).proximas.push(p)
    const peso = (nome: string) => { const i = ['Suprema', 'Gold', 'Linha 30', 'Linha 42'].indexOf(nome); return i < 0 ? 9 : i }
    return Array.from(m.values()).sort((a, b) => Number(!a.itens.length) - Number(!b.itens.length) || peso(a.nome) - peso(b.nome) || b.proximas.length - a.proximas.length)
  }, [itens, proximas])
  const atual = linhas.find(l => l.nome === linha)
  const falta = (l: ItemLista[]) => l.filter(i => i.situacao === 'a_validar' || i.situacao === 'ajustar').length

  if (!itens) return <div className="flex items-center gap-2 p-6 text-sm text-slate-600"><Loader2 size={16} className="animate-spin" /> Carregando a fila...</div>
  return <main className="mx-auto max-w-6xl space-y-4 p-3 text-slate-800 sm:p-6">
    <header className={painel}>
      {(linha || detalhe) && <button type="button" onClick={() => { setAviso(''); setErro(''); if (detalhe) { setDetalhe(null); void carregar() } else setLinha(null) }} className="mb-1 inline-flex min-h-[40px] items-center gap-1 text-sm font-semibold text-slate-600 print:hidden"><ArrowLeft size={15} /> {detalhe ? linha : 'Linhas'}</button>}
      <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900"><ClipboardCheck size={22} className="shrink-0" /> {detalhe ? detalhe.item.tipologia?.label : linha ? `Validar ${linha}` : 'Validar tipologias'}</h1>
      {!detalhe && <p className="text-sm text-slate-600">{linha ? 'Abra, confira com o W.Vetro e valide. Validou, já aparece no orçamento.' : 'Escolha a linha. Aqui fica tudo que está pronto para conferir com o W.Vetro.'}</p>}
    </header>
    {erro && <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><CircleAlert size={16} className="mt-0.5 shrink-0" />{erro}</p>}
    {aviso && <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"><CheckCircle2 size={16} className="mt-0.5 shrink-0" />{aviso}</p>}

    {!linha && !linhas.length && !erro && <p className={painel + ' text-sm'}>Nenhuma tipologia na fila ainda. Ela é preenchida quando o Master abre esta tela.</p>}
    {!linha && <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{linhas.map(l => {
      const f = falta(l.itens), ok = l.itens.filter(i => i.situacao === 'liberada').length
      return <li key={l.nome}><button type="button" onClick={() => setLinha(l.nome)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-emerald-400">
        <span><span className="block text-lg font-bold text-slate-900">{l.nome}</span>
          <span className="block text-sm text-slate-600">{l.itens.length ? `${f} para validar, ${ok} no orçamento` : `${l.proximas.length} do W.Vetro para montar`}</span></span>
        <span className="flex items-center gap-2">{f > 0 && <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-sm font-bold text-white">{f}</span>}<ChevronRight size={18} className="text-slate-400" /></span>
      </button></li>
    })}</ul>}

    {linha && !detalhe && atual && <>
      {Array.from(new Set(atual.itens.map(i => i.grupo))).map(g => <section key={g} className={painel}>
        <h2 className="mb-2 font-bold">{g}</h2>
        <ul className="divide-y divide-slate-100">{atual.itens.filter(i => i.grupo === g).sort((a, b) => a.folhas - b.folhas).map(i => <li key={i.id}>
          <button type="button" disabled={!!abrindo} onClick={() => void abrir(i.id)} className="flex w-full items-center gap-3 py-2 text-left">
            <span className="h-14 w-20 shrink-0 overflow-hidden rounded-lg"><CroquiCorrer nome={i.tipologia?.label || ''} folhas={i.folhas} /></span>
            <span className="min-w-0 flex-1"><span className="block font-semibold text-slate-900">{i.tipologia?.label}</span>
              <span className="block text-xs text-slate-600">{i.comparados ? `Igual ao W.Vetro em ${i.iguais} de ${i.comparados} orçamentos` : 'Sem orçamento no W.Vetro para comparar'}</span>
              <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-semibold sm:hidden ${SITUACAO[i.situacao].cor}`}>{SITUACAO[i.situacao].texto}</span></span>
            <span className={`hidden shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline ${SITUACAO[i.situacao].cor}`}>{SITUACAO[i.situacao].texto}</span>
            {abrindo === i.id ? <Loader2 size={18} className="shrink-0 animate-spin" /> : <ChevronRight size={18} className="shrink-0 text-slate-400" />}
          </button></li>)}</ul>
      </section>)}
      {atual.proximas.length > 0 && <section className={painel}>
        <h2 className="font-bold">Ainda para montar</h2>
        <p className="mb-2 text-sm text-slate-600">Vieram dos orçamentos do W.Vetro. Entram na lista de cima quando o padrão do Atlas ficar pronto.</p>
        <ul className="divide-y divide-slate-100 text-sm">{atual.proximas.map(p => <li key={p.nome} className="flex justify-between gap-3 py-2"><span className="min-w-0 break-words">{p.nome}</span><span className="shrink-0 text-slate-500">{p.amostras} orçamentos</span></li>)}</ul>
        <Link href="/engenharia/clone-wvetro" className="mt-2 inline-flex min-h-[40px] items-center text-sm font-semibold text-blue-700 underline">Ver as fórmulas aprendidas</Link>
      </section>}
    </>}

    {detalhe && <Conferencia key={detalhe.item.id + detalhe.item.versao} d={detalhe} aoErro={setErro} aoGravar={async texto => { await abrir(detalhe.item.id); setAviso(texto) }} />}
  </main>
}

function Conferencia({ d, aoErro, aoGravar }: { d: Detalhe; aoErro: (t: string) => void; aoGravar: (t: string) => Promise<void> }) {
  const { item } = d, fila = item.metadados_editor.fila
  // O que alguém já conferiu na tela deixa de aparecer como sem prova.
  const regras = useMemo(() => [...fila.perguntas.regras, ...(fila.validacoes || []).flatMap(v => Object.entries(v.opcoes || {}).map(([chave, valor]): RegraTipologia => ({ tipo: 'validadas', quando: {}, variavel_chave: chave, opcoes: [valor], ordem: 999 })))].filter((r, _, todas) => r.ordem !== 999 || todas.some(o => o.tipo === 'validadas' && o.ordem !== 999 && o.variavel_chave === r.variavel_chave)), [fila])
  const receita: ReceitaFila = useMemo(() => ({ variaveis: item.variaveis, pecas: item.pecas, acessorios: item.acessorios, vidro: item.vidro, folgas: item.metadados_editor.folgas }), [item])
  const perguntas = useMemo(() => fila.perguntas.variaveis.flatMap(p => { const v = d.variaveis.find(x => x.chave === p.chave); return v && !['folhas', 'folga_largura_mm', 'folga_altura_mm'].includes(p.chave) ? [{ ...p, label: v.label, opcoes: d.opcoes.filter(o => o.variavel_id === v.id) }] : [] }), [d, fila])
  const chaves = useMemo(() => Object.fromEntries(perguntas.map(p => [p.chave, p.opcoes.map(o => o.chave)])), [perguntas])
  const inicial = fila.referencias[0]
  const [ref, setRef] = useState(inicial ? 0 : -1)
  const [contramarco, setContramarco] = useState(inicial && inicial.opcoes.perfil_contramarco !== 'sem_contramarco' ? 'com' : 'sem')
  const vao = inicial ? medidaDoVao(inicial) : { largura: 3000, altura: 2200 }
  const [largura, setLargura] = useState(String(vao.largura))
  const [altura, setAltura] = useState(String(vao.altura))
  const [respostas, setRespostas] = useState<Record<string, string>>(() => ajustarRespostas(regras, chaves, contramarco, inicial?.opcoes || {}))
  const [texto, setTexto] = useState('')
  const [gravando, setGravando] = useState('')
  const estados = estadosDasPerguntas(regras, contramarco, respostas)
  const amostra = ref >= 0 ? fila.referencias[ref] : null

  function usarReferencia(i: number) {
    const a = fila.referencias[i], cm = a.opcoes.perfil_contramarco === 'sem_contramarco' ? 'sem' : 'com', v = medidaDoVao(a)
    setRef(i); setContramarco(cm); setLargura(String(v.largura)); setAltura(String(v.altura)); setRespostas(ajustarRespostas(regras, chaves, cm, a.opcoes))
  }
  function responder(chave: string, valor: string) { setRef(-1); setRespostas(r => ajustarRespostas(regras, chaves, contramarco, { ...r, [chave]: valor })) }
  function mudarContramarco(v: string) { setRef(-1); setContramarco(v); setRespostas(r => { const { arremate: _, perfil_contramarco: __, ...resto } = r; return ajustarRespostas(regras, chaves, v, resto) }) }

  const visiveis = perguntas.filter(p => !estados[p.chave]?.oculta)
  const faltando = visiveis.filter(p => p.obrigatorio && p.opcoes.length > 0 && !respostas[p.chave])
  const calculo = useMemo(() => {
    if (!receita.pecas.length) return { erro: 'Esta porta ainda não tem cálculo. Veja o que falta logo abaixo.' }
    if (respostas.montagem && !receita.variaveis[0]?.opcoes.includes(respostas.montagem)) return { erro: 'Esta montagem ainda não tem cálculo. Falta um orçamento igual no W.Vetro.' }
    const l = Number(largura), a = Number(altura)
    if (!(l > 0) || !(a > 0)) return { erro: 'Informe a largura e a altura.' }
    try { return { r: calcularReceita(receita, l, a, respostas, fila.folhas) } } catch (e) { return { erro: erroDe(e, 'Não foi possível calcular.') } }
  }, [receita, largura, altura, respostas, fila.folhas])
  const comparacao = useMemo(() => { if (!amostra) return null; try { return compararComWvetro(receita, amostra, fila.folhas, respostas) } catch { return null } }, [amostra, receita, fila.folhas, respostas])
  const diferentes = comparacao?.filter(l => !l.igual).length || 0
  const naoProvadas = visiveis.filter(p => opcaoNaoValidada(estados[p.chave], respostas[p.chave] || ''))
  const linhas: LinhaComparada[] = comparacao || (calculo.r ? [
    ...calculo.r.perfis.map(p => ({ grupo: 'Perfis' as const, codigo: p.codigo, descricao: p.descricao, medida: `${Math.floor((p.medida || 0) + 1e-6)} (${p.eixo === 'L' ? 'largura' : 'altura'})`, atlas: p.quantidade, wvetro: null, igual: true })),
    { grupo: 'Vidros' as const, codigo: 'Vidro', descricao: '', medida: `${calculo.r.vidro.largura} x ${calculo.r.vidro.altura}`, atlas: calculo.r.vidro.quantidade, wvetro: null, igual: true },
    ...calculo.r.acessorios.map(p => ({ grupo: 'Acessórios' as const, codigo: p.codigo, descricao: p.descricao, medida: '', atlas: p.quantidade, wvetro: null, igual: true })),
  ] : [])

  async function gravar(acao: 'validar' | 'reabrir' | 'apontar', ok: string) {
    aoErro(''); setGravando(acao)
    try { await api('', { acao, id: item.id, opcoes: respostas, texto, largura: Number(largura), altura: Number(altura) }); await aoGravar(ok) }
    catch (e) { aoErro(erroDe(e, 'Não foi possível gravar.')); window.scrollTo({ top: 0 }) } finally { setGravando('') }
  }

  const campo = 'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm'
  return <div className="space-y-4">
    <p className={painel + ' flex flex-wrap items-center gap-2 text-sm'}><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${SITUACAO[fila.situacao].cor}`}>{SITUACAO[fila.situacao].texto}</span>{fila.comparados > 0 && <span className="text-slate-600">Igual ao W.Vetro em {fila.iguais} de {fila.comparados} orçamentos já feitos.</span>}</p>

    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div className="space-y-4">
        <section className={painel}>
          <div className="mx-auto h-56 max-w-sm"><CroquiCorrer nome={item.tipologia?.label || ''} folhas={fila.folhas} largura={largura} altura={altura} variaveis={respostas} /></div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="text-sm font-semibold">Largura (mm)<input className={campo} inputMode="numeric" value={largura} onChange={e => { setRef(-1); setLargura(e.target.value.replace(/\D/g, '')) }} /></label>
            <label className="text-sm font-semibold">Altura (mm)<input className={campo} inputMode="numeric" value={altura} onChange={e => { setRef(-1); setAltura(e.target.value.replace(/\D/g, '')) }} /></label>
          </div>
        </section>
        {fila.referencias.length > 0 && <section className={painel + ' print:hidden'}>
          <h2 className="font-bold">Orçamentos do W.Vetro para comparar</h2>
          <p className="mb-2 text-sm text-slate-600">Toque em um para carregar a mesma medida e as mesmas escolhas.</p>
          <div className="space-y-2">{fila.referencias.map((a, i) => <button key={i} type="button" aria-pressed={ref === i} onClick={() => usarReferencia(i)} className={`block w-full rounded-lg border p-2.5 text-left text-sm ${ref === i ? 'border-emerald-500 ring-2 ring-emerald-500' : 'border-slate-200 bg-white hover:border-emerald-400'}`}>
            <b>Orçamento {a.orcamento}</b>, {n(a.largura)} x {n(a.altura)}, {dia(a.data)}<span className="block break-words text-xs text-slate-600">{a.codigo} {a.nome}</span></button>)}</div>
        </section>}
        <section className={painel}>
          <h2 className="mb-2 font-bold">Escolhas</h2>
          <div className="space-y-3">
            <label className="block text-sm font-semibold">Contramarco<select className={campo} value={contramarco} onChange={e => mudarContramarco(e.target.value)}><option value="sem">Sem contramarco</option><option value="com">Com contramarco</option></select></label>
            {visiveis.map(p => { const est = estados[p.chave], ops = p.opcoes.filter(o => opcaoPermitida(est, o.chave)), valor = respostas[p.chave] || ''
              return <label key={p.chave} className="block text-sm font-semibold">{est?.rotulo || p.label}
                {!p.opcoes.length ? <input className={campo} inputMode="numeric" value={valor} onChange={e => responder(p.chave, e.target.value.replace(/\D/g, ''))} />
                  : <select className={`${campo} ${valor ? '' : 'border-red-400'}`} value={valor} onChange={e => responder(p.chave, e.target.value)}>{!valor && <option value="">Escolha</option>}{ops.map(o => <option key={o.chave} value={o.chave}>{o.label}</option>)}</select>}
                {opcaoNaoValidada(est, valor) && <span className="mt-0.5 block text-xs font-normal text-amber-800">Ainda sem orçamento igual no W.Vetro.</span>}</label> })}
          </div>
        </section>
      </div>

      <div className="space-y-4">
        <section className={painel}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">{amostra ? `Atlas e W.Vetro, orçamento ${amostra.orcamento}` : 'Cálculo do Atlas'}</h2>
            <button type="button" onClick={() => window.print()} className={botao + ' border border-slate-300 bg-white print:hidden'}><Printer size={16} /> Imprimir ou PDF</button></div>
          {calculo.erro && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{calculo.erro}</p>}
          {!calculo.erro && comparacao && <p className={`mb-2 rounded-lg p-3 text-sm font-semibold ${diferentes ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-900'}`}>{diferentes ? `${diferentes} diferença(s). Elas aparecem primeiro.` : 'Tudo igual: perfis, vidros e acessórios.'}</p>}
          {!calculo.erro && (['Perfis', 'Vidros', 'Acessórios'] as const).map(g => { const l = linhas.filter(x => x.grupo === g); return l.length > 0 && <div key={g} className="mb-3">
            <h3 className="mb-1 text-sm font-bold text-slate-700">{g}</h3>
            <table className="w-full table-fixed text-sm"><thead><tr className="border-b border-slate-200 text-left text-xs text-slate-600"><th className="py-1.5 font-semibold">Item</th><th className="w-[27%] py-1.5 font-semibold">{g === 'Acessórios' ? '' : 'Medida'}</th><th className="w-[17%] py-1.5 text-right font-semibold">Atlas</th>{amostra && <th className="w-[19%] py-1.5 text-right font-semibold">W.Vetro</th>}</tr></thead>
              <tbody className="divide-y divide-slate-100">{l.map((x, i) => <tr key={i} className={x.igual ? '' : 'bg-red-50 text-red-900'}><td className="break-words py-1.5 pr-2"><b>{x.codigo}</b>{x.descricao && <span className="block text-xs text-slate-600">{x.descricao}</span>}</td><td className="py-1.5 pr-1">{x.medida}</td><td className="py-1.5 text-right tabular-nums">{n(x.atlas)}</td>{amostra && <td className="py-1.5 text-right tabular-nums">{n(x.wvetro)}</td>}</tr>)}</tbody></table>
          </div> })}
        </section>
        {fila.pendencias.length > 0 && <section className={painel}><h2 className="mb-1 font-bold">O que saber antes de validar</h2><ul className="list-disc space-y-1 pl-5 text-sm">{fila.pendencias.map(p => <li key={p}>{p}</li>)}</ul></section>}
        {((fila.validacoes?.length || 0) + (fila.apontamentos?.length || 0)) > 0 && <section className={painel}><h2 className="mb-1 font-bold">Histórico</h2><ul className="space-y-1 text-sm">
          {[...(fila.validacoes || []).map(v => ({ ...v, texto: 'Validou.' })), ...(fila.apontamentos || [])].sort((a, b) => b.em.localeCompare(a.em)).map((v, i) => <li key={i}><b>{v.por}</b>, {new Date(v.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}: {v.texto}{v.largura ? ` (${n(v.largura)} x ${n(v.altura || 0)})` : ''}</li>)}</ul></section>}
        {d.podeValidar && <section className={painel + ' space-y-3 print:hidden'}>
          <h2 className="font-bold">Resultado da conferência</h2>
          {fila.situacao !== 'falta_dado' && <>
            {naoProvadas.length > 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Sem orçamento igual no W.Vetro: {naoProvadas.map(p => p.label.replace(/^[A-Z]{1,2} — /, '')).join(', ')}. Valide só se você já comparou.</p>}
            <button type="button" disabled={!!gravando || !!calculo.erro || faltando.length > 0 || diferentes > 0} onClick={() => void gravar('validar', fila.situacao === 'liberada' ? 'Escolhas validadas.' : 'Validada. Já aparece no orçamento.')} className={botao + ' w-full bg-emerald-600 text-white'}>{gravando === 'validar' ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />} {fila.situacao === 'liberada' ? 'Validar também estas escolhas' : 'Validar e colocar no orçamento'}</button>
            {faltando.length > 0 && <p className="text-sm text-red-700">Falta escolher: {faltando.map(p => p.label.replace(/^[A-Z]{1,2} — /, '')).join(', ')}.</p>}
          </>}
          <label className="block text-sm font-semibold">Deu diferença? Escreva o que o W.Vetro mostrou<textarea className={campo} rows={3} maxLength={1000} value={texto} onChange={e => setTexto(e.target.value)} /></label>
          <button type="button" disabled={!!gravando || !texto.trim()} onClick={() => void gravar('apontar', 'Diferença anotada para correção.')} className={botao + ' w-full border border-slate-300 bg-white'}>{gravando === 'apontar' && <Loader2 size={16} className="animate-spin" />} Anotar diferença</button>
          {fila.situacao === 'liberada' && <button type="button" disabled={!!gravando} onClick={() => void gravar('reabrir', 'Voltou para a fila e saiu do orçamento.')} className={botao + ' w-full border border-red-200 bg-white text-red-700'}><RotateCcw size={16} /> Tirar do orçamento e voltar para a fila</button>}
        </section>}
      </div>
    </div>
  </div>
}
