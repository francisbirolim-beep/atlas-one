'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Bot, FileDown, FileSpreadsheet, Mic, Minus, Send } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import type { ResultadoRelatorio } from '@/lib/relatoriosFinanceiro'

// Assistente do Cliente 360: perguntas comuns respondidas na hora com os dados do Atlas (sem IA, custo zero).
// Voz: usa o reconhecimento de fala do próprio navegador (grátis). Onde não existir, o microfone não aparece.
type Sugestao = { rotulo: string; pergunta: string }
type Resposta = { texto: string; linhas?: string[]; relatorio?: ResultadoRelatorio; links?: { rotulo: string; href: string }[]; orcamento?: { id: string; rotulo: string } | null; sugestoes?: string[] }
type Mensagem = { de: 'voce' | 'atlas'; texto: string; resposta?: Resposta; antiga?: boolean }
type Historico = { pergunta: string; resposta: { texto: string; linhas?: string[]; links?: { rotulo: string; href: string }[]; relatorio_titulo?: string | null }; em: string }
type OrcOpcao = { id: string; rotulo: string; temWvetro: boolean; vendido: boolean }

export default function AssistenteCliente360({ clienteId }: { clienteId: string }) {
  const [aberto, setAberto] = useState(false)
  const [mensagens, setMensagens] = useState<Mensagem[]>([])
  const [sugestoes, setSugestoes] = useState<Sugestao[]>([])
  const [orcamentos, setOrcamentos] = useState<OrcOpcao[]>([])
  const [orcamentoId, setOrcamentoId] = useState('')
  const [texto, setTexto] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [ouvindo, setOuvindo] = useState(false)
  const [vozDisponivel, setVozDisponivel] = useState(false)
  const [erroCarga, setErroCarga] = useState('')
  // Só o Master vê por padrão; os outros usuários só veem se o Master liberar (Permissões do Cliente 360).
  const [liberado, setLiberado] = useState(false)
  const fimRef = useRef<HTMLDivElement>(null)
  const reconhecRef = useRef<any>(null)

  useEffect(() => { setVozDisponivel(typeof window !== 'undefined' && Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)) }, [])
  useEffect(() => { setMensagens([]); setOrcamentoId(''); setOrcamentos([]); setSugestoes([]) }, [clienteId])
  useEffect(() => {
    let vivo = true
    setLiberado(false)
    ;(async () => {
      try {
        const t = await tokenAtual(); if (!t) return
        const r = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}/assistente?check=1`, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' })
        const j = await r.json().catch(() => ({}))
        if (vivo) setLiberado(Boolean(r.ok && j?.liberado))
      } catch { if (vivo) setLiberado(false) }
    })()
    return () => { vivo = false }
  }, [clienteId])
  useEffect(() => { fimRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }) }, [mensagens, enviando])

  useEffect(() => {
    if (!aberto || orcamentos.length || sugestoes.length) return
    ;(async () => {
      try {
        const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada.')
        const r = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}/assistente`, { headers: { Authorization: `Bearer ${t}` }, cache: 'no-store' })
        const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Não foi possível abrir o assistente.')
        setOrcamentos(j.orcamentos || []); setSugestoes(j.sugestoes || [])
        // Retoma a última conversa deste usuário com este cliente (guardada no Atlas).
        const anteriores: Mensagem[] = ((j.historico || []) as Historico[]).flatMap(h => [
          { de: 'voce' as const, texto: h.pergunta, antiga: true },
          { de: 'atlas' as const, texto: h.resposta?.texto || '', antiga: true, resposta: { texto: h.resposta?.texto || '', linhas: h.resposta?.linhas, links: h.resposta?.links } },
        ])
        const boasVindas: Mensagem = { de: 'atlas', texto: anteriores.length ? 'Conversa anterior acima. Pode continuar perguntando.' : `Olá! Sou o assistente de ${j.cliente || 'este cliente'}. Pergunte escrevendo ou falando, ou toque numa das perguntas prontas.` }
        setMensagens(m => m.length ? m : [...anteriores, boasVindas])
      } catch (e: any) { setErroCarga(e?.message || 'Não foi possível abrir o assistente.') }
    })()
  }, [aberto, clienteId])

  async function perguntar(pergunta: string) {
    const p = pergunta.trim()
    if (!p || enviando) return
    setTexto('')
    setMensagens(m => [...m, { de: 'voce', texto: p }])
    setEnviando(true)
    try {
      const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada.')
      const r = await fetch(`/api/clientes/${encodeURIComponent(clienteId)}/assistente`, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ pergunta: p, orcamentoId: orcamentoId || null }) })
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Não consegui responder agora.')
      setMensagens(m => [...m, { de: 'atlas', texto: j.texto, resposta: j }])
    } catch (e: any) {
      setMensagens(m => [...m, { de: 'atlas', texto: e?.message || 'Não consegui responder agora.' }])
    }
    setEnviando(false)
  }

  function falar() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!SR) return
    if (ouvindo) { try { reconhecRef.current?.stop() } catch {} ; return }
    const rec = new SR()
    rec.lang = 'pt-BR'; rec.interimResults = false; rec.maxAlternatives = 1
    rec.onresult = (ev: any) => { const frase = String(ev.results?.[0]?.[0]?.transcript || ''); if (frase) perguntar(frase) }
    rec.onerror = () => setOuvindo(false)
    rec.onend = () => setOuvindo(false)
    reconhecRef.current = rec
    try { rec.start(); setOuvindo(true) } catch { setOuvindo(false) }
  }

  async function baixar(rel: ResultadoRelatorio, tipo: 'pdf' | 'xlsx') {
    const { gerarPdf, gerarXlsx, baixarArquivo, nomeArquivo } = await import('@/lib/exportarRelatorio')
    const blob = tipo === 'pdf' ? await gerarPdf(rel) : await gerarXlsx(rel)
    baixarArquivo(blob, nomeArquivo(rel.titulo, tipo))
  }

  if (!liberado) return null

  return (
    <>
      {!aberto && (
        <button type="button" onClick={() => setAberto(true)} aria-label="Abrir assistente do cliente"
          className="fixed right-4 z-[81] flex items-center gap-2 rounded-full bg-brand-navy px-4 py-3 text-sm font-semibold text-white shadow-lg bottom-[calc(env(safe-area-inset-bottom)+11.5rem)] sm:bottom-24 sm:right-6">
          <Bot size={18} />Assistente
        </button>
      )}
      {aberto && (
        <div className="fixed inset-0 z-[90] flex justify-end bg-black/30 md:bg-transparent md:inset-auto md:bottom-4 md:right-4 md:top-auto" role="dialog" aria-label="Assistente do cliente">
          <div className="flex h-full w-full flex-col bg-white shadow-2xl md:h-[min(640px,85vh)] md:w-[420px] md:rounded-2xl md:border md:border-slate-200">
            <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
              <div className="flex items-center gap-2"><Bot size={18} className="text-brand-navy" /><div><p className="text-sm font-semibold text-slate-800">Assistente do cliente</p><p className="text-[11px] text-slate-500">Dados do Atlas · sua conversa fica guardada</p></div></div>
              <button type="button" onClick={() => setAberto(false)} aria-label="Minimizar" title="Minimizar (a conversa continua guardada)" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><Minus size={18} /></button>
            </div>
            {orcamentos.length > 0 && (
              <div className="border-b px-4 py-2">
                <label className="block text-[11px] text-slate-500">Orçamento / obra para perfis, acessórios, cortes e CMV
                  <select value={orcamentoId} onChange={e => setOrcamentoId(e.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2 text-xs">
                    <option value="">Automático (último vendido ou importado do W.Vetro)</option>
                    {orcamentos.map(o => <option key={o.id} value={o.id}>{o.rotulo}{o.temWvetro ? '' : ' · sem composição W.Vetro'}</option>)}
                  </select>
                </label>
              </div>
            )}
            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
              {erroCarga && <p className="text-xs text-red-600">{erroCarga}</p>}
              {mensagens.map((m, k) => (
                <div key={k} className={m.de === 'voce' ? 'flex justify-end' : 'flex justify-start'}>
                  <div className={`max-w-[88%] rounded-2xl px-3 py-2 text-sm ${m.de === 'voce' ? 'bg-brand-navy text-white' : 'bg-slate-100 text-slate-800'}${m.antiga ? ' opacity-75' : ''}`}>
                    <p className="whitespace-pre-wrap">{m.texto}</p>
                    {m.resposta?.orcamento && <p className="mt-1 text-[10px] text-slate-500">{m.resposta.orcamento.rotulo}</p>}
                    {!!m.resposta?.linhas?.length && <ul className="mt-2 space-y-0.5 text-xs">{m.resposta.linhas.map((l, i) => <li key={i}>• {l}</li>)}</ul>}
                    {!!m.resposta?.links?.length && <div className="mt-2 flex flex-col gap-1">{m.resposta.links.map((l, i) => <Link key={i} href={l.href} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand-navy underline">{l.rotulo}</Link>)}</div>}
                    {m.resposta?.relatorio && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" onClick={() => baixar(m.resposta!.relatorio!, 'pdf')} className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"><FileDown size={13} />Baixar PDF</button>
                        <button type="button" onClick={() => baixar(m.resposta!.relatorio!, 'xlsx')} className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"><FileSpreadsheet size={13} />Excel</button>
                      </div>
                    )}
                    {!!m.resposta?.sugestoes?.length && <div className="mt-2 flex flex-wrap gap-1">{m.resposta.sugestoes.map((s, i) => <button key={i} type="button" onClick={() => perguntar(s)} className="rounded-full border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700">{s}</button>)}</div>}
                  </div>
                </div>
              ))}
              {enviando && <p className="text-xs text-slate-400">Consultando o Atlas...</p>}
              <div ref={fimRef} />
            </div>
            {sugestoes.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto border-t px-3 py-2">
                {sugestoes.map(s => <button key={s.rotulo} type="button" disabled={enviando} onClick={() => perguntar(s.pergunta)} className="shrink-0 rounded-full border border-slate-300 px-3 py-1.5 text-xs text-slate-700 disabled:opacity-50">{s.rotulo}</button>)}
              </div>
            )}
            <form onSubmit={e => { e.preventDefault(); perguntar(texto) }} className="flex items-center gap-2 border-t px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <input value={texto} onChange={e => setTexto(e.target.value)} placeholder={ouvindo ? 'Ouvindo...' : 'Pergunte sobre este cliente...'} className="min-w-0 flex-1 rounded-xl border px-3 py-2.5 text-sm" />
              {vozDisponivel && <button type="button" onClick={falar} aria-label={ouvindo ? 'Parar de ouvir' : 'Falar a pergunta'} className={`rounded-xl p-2.5 ${ouvindo ? 'bg-red-600 text-white' : 'border border-slate-300 text-slate-700'}`}><Mic size={18} /></button>}
              <button type="submit" disabled={enviando || !texto.trim()} aria-label="Enviar" className="rounded-xl bg-brand-navy p-2.5 text-white disabled:opacity-40"><Send size={18} /></button>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
