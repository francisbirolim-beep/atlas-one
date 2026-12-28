'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Download, FlaskConical, Loader2, Play, ShieldAlert, XCircle } from 'lucide-react'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { baixarArquivo, nomeArquivo } from '@/lib/exportarRelatorio'
import ModoTestePainel from '@/components/ModoTestePainel'
import { gerarPdfTeste, type ResultadoTeste } from '@/lib/testador/pdf'

// Testes do Atlas: o Master escolhe o fluxo e roda. Nada é gravado no sistema.
type Pergunta = { chave: string; label: string; opcoes: { chave: string; label: string }[] }
const campo = 'mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-base text-slate-900'
const numero = (v: string) => Number(v.includes(',') ? v.replace(/\./g, '').replace(',', '.') : v)
const moeda = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

async function api(caminho: string, corpo?: unknown) {
  const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada. Entre de novo.')
  const r = await fetch(caminho, { method: corpo ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
  return j
}

export default function TestesPage() {
  const [autorizado, setAutorizado] = useState<boolean | null>(null)
  const [teste, setTeste] = useState<'orcamento' | 'financeiro_pagar' | 'fluxo_completo'>('orcamento')
  const [vendedores, setVendedores] = useState<{ nomes: string[]; cadastrados: boolean }>({ nomes: [], cadastrados: true })
  const [fluxo, setFluxo] = useState({ vendedor: '', valor: '10000', comissao: '3', vencimento: '' })
  const [tipologias, setTipologias] = useState<{ id: string; label: string }[]>([])
  const [tipologiaId, setTipologiaId] = useState('')
  const [perguntas, setPerguntas] = useState<Pergunta[]>([])
  const [vidros, setVidros] = useState<string[]>([])
  const [f, setF] = useState({ largura: '2000', altura: '2200', contramarco: 'sem', cor: 'PRETO', vidro: '', margem: '100' })
  const [respostas, setRespostas] = useState<Record<string, string>>({})
  const [rodando, setRodando] = useState(false)
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState<ResultadoTeste | null>(null)

  useEffect(() => { void (async () => { const u = await usuarioAtual(); setAutorizado(u?.role === 'master') })() }, [])
  useEffect(() => { if (autorizado) api('/api/testes').then(j => { setTipologias(j.tipologias); setVendedores({ nomes: j.vendedores || [], cadastrados: j.vendedoresCadastrados !== false }); setFluxo(x => ({ ...x, vendedor: j.vendedores?.[0] || '' })) }).catch(e => setErro(e.message)) }, [autorizado])
  useEffect(() => {
    setPerguntas([]); setVidros([]); setRespostas({})
    if (!tipologiaId) return
    let atual = true
    api('/api/testes?tipologiaId=' + tipologiaId).then(j => { if (!atual) return; setPerguntas(j.perguntas); setVidros(j.vidros); setF(x => ({ ...x, vidro: j.vidros[0] || '' })) }).catch(e => { if (atual) setErro(e.message) })
    return () => { atual = false }
  }, [tipologiaId])

  async function rodar() {
    setRodando(true); setErro(''); setResultado(null)
    try { setResultado(await api('/api/testes', teste === 'orcamento' ? { teste, tipologiaId, ...f, largura: Number(f.largura), altura: Number(f.altura), margem: Number(f.margem.replace(',', '.')), respostas } : teste === 'fluxo_completo' ? { teste, ...fluxo, valor: numero(fluxo.valor), comissao: numero(fluxo.comissao) } : { teste })) }
    catch (e: any) { setErro(e?.message || 'O teste não terminou.') }
    setRodando(false)
  }
  async function baixar() {
    try { baixarArquivo(await gerarPdfTeste(resultado), nomeArquivo('Teste ' + resultado.titulo, 'pdf')) } catch { setErro('Não foi possível gerar o PDF.') }
  }
  const mudar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  if (autorizado === null) return <div className="p-6 text-sm text-slate-500">Carregando...</div>
  if (!autorizado) return <div className="m-4 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><ShieldAlert size={18} />Somente o Master roda os testes.</div>
  const passou = resultado && (resultado.tipo !== 'orcamento' ? resultado.passos.every((p: any) => p.ok) : !resultado.falhas.length)

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-3 sm:p-6">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold text-slate-900"><FlaskConical size={20} />Testes</h1>
        <p className="text-sm text-slate-600">Escolha o fluxo e rode. O teste automático usa os cálculos do Atlas e não grava nada.</p>
      </div>
      <ModoTestePainel />
      <section className="space-y-4 rounded-xl border bg-white p-4">
        <label className="block text-sm font-semibold text-slate-700">O que testar
          <select value={teste} onChange={e => { setTeste(e.target.value as typeof teste); setResultado(null); setErro('') }} className={campo}>
            <option value="orcamento">Orçamento sob medida</option><option value="financeiro_pagar">Financeiro: conta a pagar e fluxo de caixa</option><option value="fluxo_completo">Fluxo completo: do orçamento à instalação</option>
          </select>
        </label>
        {teste === 'orcamento' && <>
          <label className="block text-sm font-semibold text-slate-700">Tipologia
            <select value={tipologiaId} onChange={e => { setTipologiaId(e.target.value); setResultado(null) }} className={campo}><option value="">Escolha</option>{tipologias.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">Largura (mm)<input inputMode="numeric" value={f.largura} onChange={mudar('largura')} className={campo} /></label>
            <label className="text-sm font-semibold text-slate-700">Altura (mm)<input inputMode="numeric" value={f.altura} onChange={mudar('altura')} className={campo} /></label>
            <label className="text-sm font-semibold text-slate-700">Contramarco<select value={f.contramarco} onChange={mudar('contramarco')} className={campo}><option value="sem">Sem contramarco</option><option value="com">Com contramarco</option></select></label>
            <label className="text-sm font-semibold text-slate-700">Margem (%)<input inputMode="decimal" value={f.margem} onChange={mudar('margem')} className={campo} /></label>
            <label className="text-sm font-semibold text-slate-700">Cor<input value={f.cor} onChange={mudar('cor')} className={campo} /></label>
            <label className="text-sm font-semibold text-slate-700">Vidro<select value={f.vidro} onChange={mudar('vidro')} className={campo}>{!vidros.length && <option value="">Sem referência de vidro</option>}{vidros.map(v => <option key={v}>{v}</option>)}</select></label>
          </div>
          {perguntas.length > 0 && <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700">Perguntas da tipologia (opcional)</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">{perguntas.map(p => <label key={p.chave} className="text-sm font-semibold text-slate-700">{p.label}
              <select value={respostas[p.chave] || ''} onChange={e => { const n = { ...respostas }; if (e.target.value) n[p.chave] = e.target.value; else delete n[p.chave]; setRespostas(n) }} className={campo}><option value="">Deixar o teste responder</option>{p.opcoes.map(o => <option key={o.chave} value={o.chave}>{o.label}</option>)}</select></label>)}</div>
          </details>}
        </>}
        {teste === 'fluxo_completo' && <>
          <p className="text-sm text-slate-600">Cria cliente, orçamento e obra de mentira em uma cópia vazia do banco e passa por venda, comissão, medição, compra, chegada, custo, produção e instalação. A cópia é apagada no fim.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">Vendedor<select value={fluxo.vendedor} onChange={e => setFluxo({ ...fluxo, vendedor: e.target.value })} className={campo}>{!vendedores.nomes.length && <option value="">Vendedor de teste</option>}{vendedores.nomes.map((v, i) => <option key={i}>{v}</option>)}</select></label>
            <label className="text-sm font-semibold text-slate-700">Valor da venda (R$)<input inputMode="decimal" value={fluxo.valor} onChange={e => setFluxo({ ...fluxo, valor: e.target.value })} className={campo} /></label>
            <label className="text-sm font-semibold text-slate-700">Comissão (%)<input inputMode="decimal" value={fluxo.comissao} onChange={e => setFluxo({ ...fluxo, comissao: e.target.value })} className={campo} /></label>
            <label className="text-sm font-semibold text-slate-700">Pagar a comissão em<input type="date" value={fluxo.vencimento} onChange={e => setFluxo({ ...fluxo, vencimento: e.target.value })} className={campo} /></label>
          </div>
          {!vendedores.cadastrados && <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Nenhum vendedor cadastrado em Comissões. A lista mostra os usuários, só para o teste.</p>}
        </>}
        <button type="button" onClick={() => void rodar()} disabled={rodando || (teste === 'orcamento' && !tipologiaId)} className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 font-semibold text-white disabled:opacity-50 sm:w-auto">{rodando ? <Loader2 size={18} className="animate-spin" /> : <Play size={18} />}{rodando ? 'Testando...' : 'Rodar teste'}</button>
      </section>
      {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {resultado && <section aria-live="polite" className="space-y-4 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className={`flex items-center gap-2 font-bold ${passou ? 'text-green-700' : 'text-red-700'}`}>{passou ? <CheckCircle2 size={20} /> : <XCircle size={20} />}{passou ? 'Deu certo' : 'O teste encontrou problemas'}</h2>
          <button type="button" onClick={() => void baixar()} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800"><Download size={16} />Baixar PDF</button>
        </div>
        {resultado.tipo === 'fluxo' && <p className="text-sm text-slate-700">{resultado.passos.filter((p: any) => p.ok && !p.manual).length} passo(s) funcionaram, {resultado.passos.filter((p: any) => p.ok && p.manual).length} só andaram à mão e {resultado.passos.filter((p: any) => !p.ok).length} quebraram. Regras do banco copiadas em {resultado.regrasDe.split('-').reverse().join('/')}.</p>}
        {resultado.tipo === 'fluxo' ? [...new Set<string>(resultado.passos.map((p: any) => p.etapa))].map(etapa => <div key={etapa} className="border-t pt-3"><h3 className="font-bold text-slate-900">{etapa}</h3>
          <ul className="mt-2 space-y-3">{resultado.passos.filter((p: any) => p.etapa === etapa).map((p: any) => <li key={p.titulo} className={`border-l-4 pl-3 text-sm ${p.ok ? p.manual ? 'border-amber-400' : 'border-green-500' : 'border-red-500'}`}><p className="font-semibold text-slate-900">{p.titulo} <span className={p.ok ? p.manual ? 'text-amber-700' : 'text-green-700' : 'text-red-700'}>({p.ok ? p.manual ? 'só à mão' : 'OK' : 'quebrou'})</span></p><p className="break-words text-slate-600">{p.comoFazer}</p><p className="break-words text-slate-800">Resultado: {p.obtido}</p></li>)}</ul></div>)
          : resultado.tipo === 'passos' ? <ol className="space-y-3">{resultado.passos.map((p: any, i: number) => <li key={i} className="border-t pt-3 text-sm"><p className="font-semibold text-slate-900">{i + 1}. {p.titulo} <span className={p.ok ? 'text-green-700' : 'text-red-700'}>({p.ok ? 'OK' : 'falhou'})</span></p><p className="text-slate-600">{p.comoFazer}</p><p className="text-slate-600">Resultado: {p.obtido}</p></li>)}</ol>
          : <>
            {resultado.resumo && <dl className="grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-600">Custo</dt><dd className="text-lg font-bold">{moeda(resultado.resumo.custo)}</dd></div><div><dt className="text-slate-600">Venda com {resultado.cenario.margem_pct}% de margem</dt><dd className="text-lg font-bold">{moeda(resultado.resumo.venda)}</dd></div></dl>}
            {resultado.falhas.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">{resultado.falhas.map((x: string) => <li key={x} className="break-words">{x}</li>)}</ul>}
            <p className="text-sm text-slate-600">{!resultado.comparacao ? 'Ainda não há amostra do W.Vetro para esta configuração.' : resultado.comparacao.perfis.length + resultado.comparacao.acessorios.length ? 'As quantidades estão diferentes do W.Vetro.' : 'Quantidades e cortes iguais à amostra do W.Vetro.'}</p>
          </>}
      </section>}
    </div>
  )
}
