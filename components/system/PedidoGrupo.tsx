'use client'
import { useCallback, useEffect, useState } from 'react'
import { tokenAtual } from '@/lib/auth'
import { faltaNoPedido } from '@/lib/pedidoGrupo'
import type { OrcamentoRapido } from '@/lib/tipos'

const URL_API = '/api/integracoes/whatsapp/orcamento-grupo'
const botao = 'inline-flex min-h-11 items-center justify-center rounded-lg border px-3 text-sm font-bold disabled:opacity-60'
async function api<T = any>(corpo?: object): Promise<T> {
  const token = await tokenAtual(); if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
  const r = await fetch(URL_API, { method: corpo ? 'POST' : 'GET', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, cache: 'no-store' })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j?.error || 'Não foi possível concluir. Tente de novo.')
  return j as T
}
const msg = (e: unknown) => e instanceof Error ? e.message : 'Não foi possível concluir.'

/** Etiquetas do card no quadro: com quem está e o que falta. */
export function EtiquetasPedidoGrupo({ card }: { card: OrcamentoRapido }) {
  const falta = card.ia_validacao_status === 'aguardando' ? faltaNoPedido(card) : []
  return <div data-pedido-grupo="etiquetas" className="mb-1 flex flex-wrap gap-1 text-[11px] font-semibold">
    <span className={`rounded-full px-2 py-0.5 ${card.assumido_por_nome ? 'bg-blue-100 text-blue-900' : 'bg-amber-100 text-amber-900'}`}>{card.assumido_por_nome ? `Com ${card.assumido_por_nome}` : 'Em aberto'}</span>
    {falta.length > 0 && <span className="rounded-full bg-white px-2 py-0.5 text-slate-800">Falta: {falta.join(', ')}</span>}
  </div>
}

/** Topo do card aberto: assumir, o que falta e o que conferir. */
export function PainelPedidoGrupo({ card, eu, ehMaster, aoMudar }: { card: OrcamentoRapido; eu: string | null; ehMaster: boolean; aoMudar: (patch: Partial<OrcamentoRapido>) => void }) {
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  const falta = faltaNoPedido(card), aberto = card.ia_validacao_status === 'aguardando'
  const conferir = aberto && Array.isArray(card.ia_fontes?.pendencias) ? (card.ia_fontes!.pendencias as string[]).filter(p => !/^(Identificar o cliente|Confirmar o que deve|Faltam as medidas)/.test(p)) : []
  const meu = !!card.assumido_por_id && card.assumido_por_id === eu
  async function fazer(acao: string, texto: string) {
    setOcupado(true); setErro(''); setAviso('')
    try { const r = await api<{ patch?: Partial<OrcamentoRapido> }>({ acao, id: card.id }); if (r.patch) aoMudar(r.patch); setAviso(texto) } catch (e) { setErro(msg(e)) } finally { setOcupado(false) }
  }
  return <section data-pedido-grupo="painel" className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="min-w-0 text-sm font-bold text-slate-900">{meu ? 'Este orçamento está com você' : card.assumido_por_nome ? `Com ${card.assumido_por_nome}` : 'Ninguém assumiu este orçamento'}{card.assumido_em && <span className="block text-xs font-normal text-slate-600">desde {new Date(card.assumido_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span>}</p>
      <div className="flex flex-wrap gap-2">
        {(!card.assumido_por_id || (ehMaster && !meu)) && <button type="button" disabled={ocupado} onClick={() => void fazer('assumir', 'Você assumiu este orçamento.')} className={botao + ' border-blue-900 bg-blue-900 text-white'}>{card.assumido_por_id ? 'Passar para mim' : 'Assumir'}</button>}
        {card.assumido_por_id && (meu || ehMaster) && <button type="button" disabled={ocupado} onClick={() => void fazer('soltar', 'O orçamento voltou a ficar em aberto.')} className={botao}>Soltar</button>}
      </div>
    </div>
    {falta.length > 0 && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><strong>Falta preencher:</strong> {falta.join(', ')}.</p>}
    {conferir.length > 0 && <div className="mt-2 text-sm text-slate-700"><p className="font-bold">Para conferir</p><ul className="list-disc space-y-0.5 pl-5">{conferir.map(p => <li key={p}>{p}</li>)}</ul></div>}
    {aberto && card.ia_fontes?.ai_erro && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-700"><p className="min-w-0 flex-1 basis-56">A IA não respondeu. O card foi montado pela leitura da mensagem, e o Atlas tenta de novo sozinho.</p><button type="button" disabled={ocupado} onClick={() => void fazer('ler_de_novo', 'Pedido feito. Feche e abra o card em alguns minutos.')} className={botao}>Tentar agora</button></div>}
    {erro && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{erro}</p>}
    {aviso && <p role="status" className="mt-2 text-sm font-semibold text-emerald-800">{aviso}</p>}
  </section>
}

type Conversa = { id: string; quem: string | null; texto: string; em: string | null }
/** Mensagens do grupo que pareciam só conversa. Nada some: aqui dá para transformar em card. */
export function ConversasSemCard() {
  const [lista, setLista] = useState<Conversa[]>([]), [ocupado, setOcupado] = useState(''), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { const r = await api<{ conversas: Conversa[] }>(); setLista(r.conversas || []) }, [])
  useEffect(() => { carregar().catch(() => {}) }, [carregar])
  async function fazer(c: Conversa, acao: 'criar_card' | 'nao_e_pedido') {
    setOcupado(c.id); setErro(''); setAviso('')
    try { await api({ acao, id: c.id }); setLista(l => l.filter(x => x.id !== c.id)); if (acao === 'criar_card') setAviso('O card aparece no quadro em até 1 minuto, com o WhatsApp ligado.') } catch (e) { setErro(msg(e)); carregar().catch(() => {}) } finally { setOcupado('') }
  }
  if (!lista.length && !aviso) return null
  return <details data-pedido-grupo="conversas" className="mb-4 rounded-xl border border-slate-300 bg-white p-3" open={!lista.length || undefined}>
    <summary className="flex min-h-9 cursor-pointer items-center text-sm font-bold text-slate-800">Mensagens do grupo que não viraram card ({lista.length})</summary>
    {aviso && <p role="status" className="mt-2 text-sm font-semibold text-emerald-800">{aviso}</p>}
    {erro && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{erro}</p>}
    <ul className="mt-1 divide-y">{lista.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div className="min-w-0 flex-1 basis-56"><p className="line-clamp-3 whitespace-pre-line break-words text-sm text-slate-900">{c.texto || 'Mensagem sem texto'}</p><p className="text-xs text-slate-600">{[c.quem, c.em && new Date(c.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })].filter(Boolean).join(' · ')}</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" disabled={!!ocupado} onClick={() => void fazer(c, 'criar_card')} className={botao}>Criar card</button><button type="button" disabled={!!ocupado} onClick={() => void fazer(c, 'nao_e_pedido')} className={botao}>Não é pedido</button></div>
    </li>)}</ul>
  </details>
}
