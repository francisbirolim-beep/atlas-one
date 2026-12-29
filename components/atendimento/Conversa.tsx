'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { AlarmClock, ArrowLeft, Check, ChevronDown, Info, Lock, Mic, Paperclip, Reply, RotateCcw, Send, SmilePlus, Square, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { esperandoDesde, estaAdiada, nomeConversa, OPCOES_ADIAR, PRIORIDADES, preencher, quandoVolta, type Adiar, type ConversaCentral } from '@/lib/atendimentoCentral'
import { api, botao, botaoForte, campo, CENTRAL, COR_PRIORIDADE, diaHora, erroDe, haQuanto, hora, icone, Janela, Rosto, WPP, type Agir, type Dados, type Detalhe, type Mensagem } from './base'

const MIME: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'audio/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', opus: 'audio/opus', aac: 'audio/aac', pdf: 'application/pdf', txt: 'text/plain', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }
const LEGENDAS = ['🎤 Áudio', '📷 Imagem', '🖼️ Figurinha', '🎥 Vídeo', '📎 Documento']
function textoEvento(e: Detalhe['eventos'][number]) {
  const q = e.usuario_nome || 'O sistema', d = e.dados || {}
  const f: Record<string, string> = {
    conversa_assumida: `${q} assumiu a conversa`, conversa_transferida: `${q} passou a conversa para ${d.destino_nome || 'outra pessoa'}`, conversa_finalizada: d.automatico ? 'Encerrada por ficar parada' : `${q} resolveu a conversa`, regra_rodizio: `Rodízio: ficou com ${d.para}`, regra_aplicada: `Regra "${d.regra}": ${(d.feitas || []).join(', ') || 'nada a fazer'}`, avaliacao_pedida: 'Pedido de nota enviado ao cliente', avaliacao_recebida: `O cliente deu nota ${d.nota}`, conversa_reaberta: `${q} reabriu a conversa`, conversa_arquivada: `${q} arquivou a conversa`,
    conversa_adiada: `${q} adiou a conversa ${d.ate ? 'até ' + diaHora(d.ate) : 'até o cliente responder'}`, prioridade_alterada: `${q} mudou a prioridade para ${d.para}`, equipe_alterada: `${q} mudou a equipe para ${d.para}`, etiqueta_alterada: `${q} ${d.colocada ? 'colocou' : 'tirou'} a etiqueta ${d.etiqueta}`, macro_executada: `${q} usou a macro ${d.macro}`,
    automacao_robo_sem_resposta: 'Mensagem de sistema: o Atlas não respondeu', automacao_repasse: 'Repassada por demora na resposta', automacao_fora_horario: 'Encaminhada para o plantão', automacao_devolvida_principal: 'Devolvida na abertura do atendimento', contato_bloqueado: `${q} bloqueou o contato`, cliente_360_vinculado: `${q} ligou a conversa ao cadastro do cliente`,
  }
  return f[e.tipo] || null
}

export function MenuAdiar({ adiar, fechar }: { adiar: (v: string | null) => void; fechar: () => void }) {
  const [livre, setLivre] = useState('')
  return <Janela titulo="Adiar conversa" fechar={fechar}><p className="mb-3 text-sm text-slate-600">Ela sai das abertas e volta sozinha na hora escolhida, ou antes, se o cliente escrever.</p>
    <div className="space-y-2">{(Object.keys(OPCOES_ADIAR) as Adiar[]).map(o => { const q = quandoVolta(o); return <button type="button" key={o} className={botao + ' w-full !justify-between'} onClick={() => adiar(q?.toISOString() ?? null)}><span>{OPCOES_ADIAR[o]}</span>{q && <span className="font-normal text-slate-500">{diaHora(q.toISOString())}</span>}</button> })}</div>
    <label className="mt-4 block text-sm font-semibold text-slate-700">Outra data e hora<input type="datetime-local" className={campo + ' mt-1'} value={livre} onChange={e => setLivre(e.target.value)} /></label>
    <button type="button" className={botaoForte + ' mt-3 w-full'} disabled={!livre} onClick={() => adiar(new Date(livre).toISOString())}>Adiar até essa data</button></Janela>
}

export default function Conversa({ c, dados, detalhe, agir, recarregar, atualizacao, voltar, abrirPainel, avisar }: { c: ConversaCentral; dados: Dados; detalhe: Detalhe | null; agir: Agir; recarregar: () => void; atualizacao: number; voltar: () => void; abrirPainel: () => void; avisar: (t: string, erro?: boolean) => void }) {
  const [msgs, setMsgs] = useState<Mensagem[] | null>(null), [mais, setMais] = useState(false), [falha, setFalha] = useState('')
  const [modo, setModo] = useState<'resposta' | 'nota'>('resposta'), [texto, setTexto] = useState(''), [resp, setResp] = useState<Mensagem | null>(null), [ocupado, setOcupado] = useState(false)
  const [adiando, setAdiando] = useState(false), [grav, setGrav] = useState(0), [reagindo, setReagindo] = useState(''), [ver, setVer] = useState<Mensagem | null>(null), [sel, setSel] = useState(0)
  const lista = useRef<HTMLDivElement>(null), area = useRef<HTMLTextAreaElement>(null), arq = useRef<HTMLInputElement>(null), gravador = useRef<MediaRecorder | null>(null), rascunhos = useRef(new Map<string, string>()), mencoes = useRef(new Map<string, string>()), atual = useRef(c.id), noFim = useRef(true)
  const grupo = c.whatsapp_chat_tipo === 'grupo', pode = c.responsavel_id === dados.eu.id && c.status === 'em_atendimento', nota = modo === 'nota', adiada = estaAdiada(c), espera = esperandoDesde(c)
  const podeAssumir = !grupo || dados.eu.master || c.grupo_pode_atender === true
  async function carregar(id = c.id, antes?: Mensagem, inicial = false) {
    const j = await api(`${WPP}/mensagens?conversaId=${id}` + (antes ? '&antes=' + encodeURIComponent(`${antes.created_at}|${antes.id}`) : ''))
    if (atual.current !== id) return
    const novas = j.mensagens as Mensagem[]
    setMsgs(v => { if (!v) return novas; const ids = new Set(novas.map(m => m.id)); return antes ? [...novas, ...v.filter(m => !ids.has(m.id))] : [...v.filter(m => !ids.has(m.id) && m.created_at < (novas[0]?.created_at || '')), ...novas] })
    if (antes || inicial) setMais(!!j.temAnteriores); setFalha('')
  }
  useEffect(() => {
    atual.current = c.id; setMsgs(null); setResp(null); setReagindo(''); setModo('resposta'); setTexto(rascunhos.current.get(c.id) || ''); noFim.current = true
    carregar(c.id, undefined, true).catch(e => atual.current === c.id && setFalha(erroDe(e)))
    return () => { if (gravador.current?.state === 'recording') { gravador.current.onstop = () => gravador.current?.stream.getTracks().forEach(t => t.stop()); gravador.current.stop(); setGrav(0) } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (atualizacao && msgs) void carregar().catch(() => {}) }, [atualizacao])
  // Só marca como lida quando a pessoa responsável está com a conversa aberta na frente.
  useEffect(() => { if (msgs && c.nao_lidas && c.responsavel_id === dados.eu.id && document.visibilityState === 'visible') void api(`${WPP}/conversas`, { acao: 'marcar_lida', conversaId: c.id }).then(recarregar).catch(() => {}) }, [msgs, c.nao_lidas, c.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const l = lista.current; if (l && noFim.current) l.scrollTop = l.scrollHeight }, [msgs, detalhe])
  useEffect(() => { if (!grav) return; const t = setInterval(() => setGrav(g => g && g + 1), 1000); return () => clearInterval(t) }, [!!grav]) // eslint-disable-line react-hooks/exhaustive-deps
  const escrever = (t: string) => { setTexto(t); setSel(0); if (modo === 'resposta') rascunhos.current.set(c.id, t) }
  const trocar = (m: 'resposta' | 'nota') => { if (m === modo) return; if (modo === 'resposta') rascunhos.current.set(c.id, texto); setModo(m); setTexto(m === 'resposta' ? rascunhos.current.get(c.id) || '' : ''); setTimeout(() => area.current?.focus()) }
  useEffect(() => { const f = (e: KeyboardEvent) => { if (!e.altKey || e.ctrlKey || e.metaKey) return; if (e.code === 'KeyP') { e.preventDefault(); trocar('nota') } if (e.code === 'KeyL') { e.preventDefault(); trocar('resposta') } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f) })

  const itens = useMemo(() => {
    const alvo = new Map<string, string>(), reac = new Map<string, string[]>()
    for (const m of msgs || []) if (m.whatsapp_message_id) alvo.set(m.whatsapp_message_id, m.id)
    for (const m of msgs || []) if (m.tipo === 'reacao') { const p = m.payload || {}, id = p.reactionTargetMessageId || alvo.get(String(p.reactionTargetWhatsappId || p.reactionKey?.id || '')); if (id && m.texto) reac.set(id, [...(reac.get(id) || []), m.texto]) }
    const desde = mais && msgs?.[0] ? msgs[0].created_at : ''
    const l: { k: string; em: string; m?: Mensagem; n?: Detalhe['notas'][number]; e?: string; r?: string[] }[] = (msgs || []).filter(m => m.tipo !== 'reacao').map(m => ({ k: m.id, em: m.created_at, m, r: reac.get(m.id) }))
    for (const n of detalhe?.notas || []) if (n.created_at >= desde) l.push({ k: n.id, em: n.created_at, n })
    for (const e of detalhe?.eventos || []) { const t = textoEvento(e); if (t && e.created_at >= desde) l.push({ k: e.id, em: e.created_at, e: t }) }
    return l.sort((a, b) => Date.parse(a.em) - Date.parse(b.em))
  }, [msgs, detalhe, mais])

  // "/" no começo abre as respostas prontas; "@" na nota chama alguém.
  const arroba = nota ? /(?:^|\s)@([^\s@]*)$/.exec(texto) : null
  const sug = !nota && /^\/\S*$/.test(texto) ? dados.rapidas.filter(r => `${r.atalho || ''} ${r.titulo}`.toLowerCase().includes(texto.slice(1).toLowerCase())).slice(0, 8).map(r => ({ id: r.id, a: r.atalho ? '/' + r.atalho : r.titulo, b: r.atalho ? `${r.titulo}: ${r.mensagem}` : r.mensagem, usar: () => escrever(preencher(r.mensagem, { contato: nomeConversa(c), atendente: dados.eu.nome })) }))
    : arroba ? dados.usuarios.filter(u => u.id !== dados.eu.id && u.nome.toLowerCase().includes(arroba[1].toLowerCase())).slice(0, 8).map(u => ({ id: u.id, a: u.nome, b: '', usar: () => { mencoes.current.set(u.id, '@' + u.nome); escrever(texto.slice(0, texto.length - arroba[1].length - 1) + '@' + u.nome + ' ') } })) : []
  const usar = (i: number) => { sug[i]?.usar(); area.current?.focus() }
  async function enviar() {
    const t = texto.trim(); if (!t || ocupado) return; const id = c.id
    setOcupado(true); noFim.current = true
    try {
      if (nota) {
        const j = await api(CENTRAL, { acao: 'nota', conversaId: id, texto: t, mencoes: [...mencoes.current].filter(([, n]) => t.includes(n)).map(([x]) => x) }); mencoes.current.clear()
        avisar(j.semAcesso?.length ? `Nota salva. ${j.semAcesso.join(', ')} não foi avisado: não tem acesso a esta conversa.` : 'Nota salva. O cliente não vê.', !!j.semAcesso?.length)
      } else { await api(`${WPP}/mensagens`, { conversaId: id, texto: t, respostaMensagemId: resp?.id || null }); rascunhos.current.delete(id) }
      if (atual.current === id) { setTexto(''); setResp(null); if (!nota) await carregar(id).catch(() => {}) }
      recarregar()
    } catch (e) { avisar(erroDe(e), true) } finally { setOcupado(false) }
  }
  async function enviarArquivo(f: File, ptt = false) {
    const id = c.id; setOcupado(true); noFim.current = true
    try {
      if (!f.size) throw new Error('O arquivo está vazio.'); if (f.size > 50 * 1024 * 1024) throw new Error('O arquivo passa de 50 MB.')
      const mimeType = f.type.split(';')[0].toLowerCase() || MIME[f.name.split('.').pop()?.toLowerCase() || ''] || 'application/octet-stream'
      const p = await api(`${WPP}/midia`, { acao: 'preparar', conversaId: id, nome: f.name, mimeType, tamanho: f.size })
      const { error } = await supabase.storage.from('whatsapp-midia').uploadToSignedUrl(p.path, p.token, f, { contentType: mimeType, upsert: false }); if (error) throw new Error(error.message)
      await api(`${WPP}/midia`, { acao: 'enviar', conversaId: id, mediaPath: p.path, mimeType, fileName: f.name, tamanho: f.size, ptt })
      await carregar(id).catch(() => {}); recarregar()
    } catch (e) { avisar(erroDe(e), true) } finally { setOcupado(false); if (arq.current) arq.current.value = '' }
  }
  async function audio() {
    if (gravador.current?.state === 'recording') return gravador.current.stop()
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true }), tipo = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find(x => MediaRecorder.isTypeSupported(x)), g = new MediaRecorder(s, tipo ? { mimeType: tipo } : undefined), partes: Blob[] = []
      gravador.current = g; g.ondataavailable = e => { if (e.data.size) partes.push(e.data) }
      g.onstop = () => { s.getTracks().forEach(t => t.stop()); setGrav(0); const m = (g.mimeType || partes[0]?.type || '').split(';')[0], ext = ({ 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg' } as Record<string, string>)[m]; if (!ext) return avisar('Este navegador não grava áudio aqui. Envie um arquivo de áudio.', true); void enviarArquivo(new File(partes, `audio-${Date.now()}.${ext}`, { type: m }), true) }
      g.start(250); setGrav(1)
    } catch { avisar('Não foi possível usar o microfone. Autorize o microfone para este site.', true) }
  }
  async function reagir(m: Mensagem, emoji: string) { setReagindo(''); try { await api(`${WPP}/mensagens`, { acao: 'reagir', conversaId: c.id, mensagemId: m.id, emoji }); await carregar() } catch (e) { avisar(erroDe(e), true) } }
  async function baixar(m: Mensagem) { try { const j = await api(`${WPP}/midia?conversaId=${c.id}&mensagemId=${m.id}`), a = document.createElement('a'); a.href = j.url; a.download = m.arquivo_nome || ''; a.rel = 'noopener'; a.click() } catch (e) { avisar(erroDe(e), true) } }

  function Corpo(m: Mensagem) {
    const t = m.texto && !(m.media_url && LEGENDAS.includes(m.texto)) ? m.texto : '', p = m.payload || {}, cit = p.quotedMessageId ? msgs?.find(x => x.id === p.quotedMessageId)?.texto || p.quotedText : p.quotedText
    return <>{cit && <p className="mb-1.5 truncate border-l-2 border-slate-400 pl-2 text-xs text-slate-600">{String(cit)}</p>}
      {m.media_url && m.tipo === 'imagem' && <button type="button" onClick={() => setVer(m)} aria-label="Ampliar imagem"><img src={m.media_url} alt={m.arquivo_nome || 'Imagem enviada na conversa'} className="max-h-72 max-w-full rounded-lg object-contain" /></button>}
      {m.media_url && m.tipo === 'audio' && <audio controls preload="metadata" src={m.media_url} className="w-64 max-w-full" />}
      {m.media_url && m.tipo === 'video' && <video controls preload="metadata" src={m.media_url} className="max-h-72 max-w-full rounded-lg" />}
      {m.media_url && !['imagem', 'audio', 'video'].includes(m.tipo) && <button type="button" onClick={() => void baixar(m)} className={botao + ' max-w-full'}><Paperclip size={15} className="shrink-0" /><span className="truncate">{m.arquivo_nome || 'Baixar arquivo'}</span></button>}
      {t && <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{t}</p>}{!t && !m.media_url && <p className="text-slate-500">Conteúdo indisponível.</p>}</>
  }
  let dia = ''
  return <section className="flex h-full min-w-0 flex-1 flex-col bg-white" aria-label={'Conversa com ' + nomeConversa(c)}>
    <header className="flex min-h-14 items-center gap-2 border-b border-slate-200 px-2 py-1.5 sm:px-3">
      <button type="button" className={icone + ' lg:hidden'} onClick={voltar} aria-label="Voltar para a lista"><ArrowLeft size={19} /></button>
      <span className="hidden sm:block"><Rosto nome={nomeConversa(c)} tamanho={36} /></span>
      <div className="min-w-0 flex-1"><h2 className="truncate text-sm font-semibold text-slate-900">{nomeConversa(c)}</h2><p className="truncate text-xs text-slate-500">{c.responsavel_nome ? `Com ${c.responsavel_nome}` : 'Sem responsável'}{espera && <span className="text-red-700"> · esperando há {haQuanto(espera)}</span>}</p></div>
      {c.prioridade && <span className={`hidden rounded-full px-2 py-0.5 text-xs font-semibold sm:inline ${COR_PRIORIDADE[c.prioridade]}`}>{PRIORIDADES[c.prioridade]}</span>}
      {c.status === 'finalizado' || adiada ? <button type="button" className={botao} onClick={() => void agir('reabrir')}><RotateCcw size={15} />Reabrir</button>
        : <div className="flex"><button type="button" className={botaoForte + ' !rounded-r-none'} onClick={() => void agir('resolver')}><Check size={16} />Resolver</button><button type="button" className={botaoForte + ' !rounded-l-none border-l border-emerald-900/40 !px-2'} onClick={() => setAdiando(true)} aria-label="Adiar conversa"><ChevronDown size={16} /></button></div>}
      <button type="button" className={icone + ' xl:hidden'} onClick={abrirPainel} aria-label="Detalhes da conversa"><Info size={19} /></button>
    </header>
    {adiada && c.status !== 'finalizado' && <p className="flex items-center gap-2 bg-amber-50 px-3 py-2 text-sm text-amber-900"><AlarmClock size={15} className="shrink-0" />{c.adiada_ate ? `Adiada até ${diaHora(c.adiada_ate)}.` : 'Adiada até o cliente responder.'}</p>}
    <div ref={lista} onScroll={e => { const l = e.currentTarget; noFim.current = l.scrollHeight - l.scrollTop - l.clientHeight < 80 }} className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-3 py-4 sm:px-5">
      {falha && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{falha} <button type="button" className="underline" onClick={() => void carregar(c.id, undefined, true).catch(e => setFalha(erroDe(e)))}>Tentar de novo</button></div>}
      {!msgs && !falha && <p className="py-10 text-center text-sm text-slate-500">Carregando a conversa…</p>}
      {mais && msgs?.[0] && <button type="button" className={botao + ' mx-auto mb-4 !flex'} onClick={() => { const l = lista.current!, h = l.scrollHeight; noFim.current = false; void carregar(c.id, msgs[0]).then(() => requestAnimationFrame(() => { l.scrollTop = l.scrollHeight - h })).catch(e => avisar(erroDe(e), true)) }}>Ver mensagens anteriores</button>}
      {itens.map(i => { const d = new Date(i.em).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }), novo = d !== dia; dia = d; const saida = !!i.n || i.m?.direcao === 'saida'
        return <div key={i.k}>{novo && <p className="my-4 text-center text-xs font-semibold text-slate-500">{d}</p>}
          {i.e ? <p className="my-2 text-center text-xs text-slate-500">{i.e} · {hora(i.em)}</p> : <div className={`group mb-2 flex items-center gap-1 ${saida ? 'flex-row-reverse' : ''}`}>
            <div className={`relative min-w-0 max-w-[86%] rounded-xl px-3 py-2 text-sm text-slate-900 sm:max-w-[72%] ${i.n ? 'border border-amber-300 bg-amber-50' : saida ? 'bg-emerald-100' : 'border border-slate-200 bg-white'}`}>
              {i.n ? <><p className="mb-1 flex items-center gap-1 text-xs font-semibold text-amber-800"><Lock size={12} />Nota de {i.n.usuario_nome || 'alguém da equipe'}</p><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{i.n.texto}</p></> : <>
                {(saida || grupo) && (i.m!.usuario_nome || i.m!.payload?.pushName) && <p className="mb-0.5 text-xs font-semibold text-slate-600">{saida ? i.m!.usuario_nome : i.m!.payload?.pushName}</p>}{Corpo(i.m!)}</>}
              <p className="mt-1 text-right text-[11px] text-slate-500">{hora(i.em)}</p>{i.r && <p className="absolute -bottom-2.5 right-2 rounded-full border border-slate-200 bg-white px-1 text-xs">{[...new Set(i.r)].join('')}</p>}
            </div>
            {i.m?.whatsapp_message_id && pode && <span className="flex lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100">{reagindo === i.k ? ['👍', '❤️', '😂', '🙏', '✅'].map(x => <button type="button" key={x} className="h-9 w-8" onClick={() => void reagir(i.m!, x)} aria-label={'Reagir com ' + x}>{x}</button>) : <><button type="button" className={icone + ' !h-8 !w-8'} onClick={() => { trocar('resposta'); setResp(i.m!); area.current?.focus() }} aria-label="Responder esta mensagem"><Reply size={15} /></button><button type="button" className={icone + ' !h-8 !w-8'} onClick={() => setReagindo(i.k)} aria-label="Reagir"><SmilePlus size={15} /></button></>}</span>}
          </div>}</div> })}
      {msgs && !itens.length && <p className="py-10 text-center text-sm text-slate-500">Ainda não há mensagens aqui.</p>}
    </div>
    <footer className={`relative border-t px-3 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-2 ${nota ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}`}>
      {sug.length > 0 && <ul role="listbox" className="absolute inset-x-3 bottom-full mb-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg">{sug.map((s, i) => <li key={s.id}><button type="button" role="option" aria-selected={i === sel} onMouseEnter={() => setSel(i)} onClick={() => usar(i)} className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-3 text-left text-sm ${i === sel ? 'bg-slate-100' : ''}`}><b className="shrink-0 font-semibold">{s.a}</b><span className="truncate text-slate-500">{s.b}</span></button></li>)}</ul>}
      <div className="mb-2 flex gap-1" role="tablist">{(['resposta', 'nota'] as const).map(m => <button type="button" role="tab" aria-selected={modo === m} key={m} onClick={() => trocar(m)} className={`min-h-9 rounded-lg px-3 text-sm font-semibold ${modo === m ? m === 'nota' ? 'bg-amber-200 text-amber-900' : 'bg-slate-200 text-slate-900' : 'text-slate-600'}`}>{m === 'nota' ? 'Nota interna' : 'Responder'}</button>)}</div>
      {resp && !nota && <p className="mb-2 flex items-center gap-2 rounded-lg bg-slate-100 py-1 pl-3 text-xs text-slate-600"><span className="min-w-0 flex-1 truncate">Respondendo: {resp.texto || resp.tipo}</span><button type="button" className={icone + ' !h-8 !w-8'} onClick={() => setResp(null)} aria-label="Cancelar resposta"><X size={14} /></button></p>}
      {!nota && !pode ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-100 p-3 text-sm text-slate-700"><span>{c.status === 'finalizado' ? 'Esta conversa está resolvida.' : c.responsavel_id && c.responsavel_id !== dados.eu.id ? `Esta conversa está com ${c.responsavel_nome}.` : 'Assuma a conversa para responder.'}</span>{podeAssumir && <button type="button" className={botaoForte} onClick={() => void agir('atribuir', 'eu')}>{c.status === 'finalizado' ? 'Reabrir e assumir' : 'Assumir'}</button>}</div> : <>
        <textarea ref={area} rows={2} value={texto} maxLength={4000} onChange={e => escrever(e.target.value)} aria-label={nota ? 'Nota interna' : 'Mensagem ao cliente'} placeholder={nota ? 'Só a equipe vê. Use @ para chamar alguém' : 'Escreva ao cliente. Use / para respostas prontas'} className="max-h-48 min-h-[3.5rem] w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 outline-none focus:border-emerald-600 sm:text-sm"
          onPaste={e => { const f = [...e.clipboardData.files][0]; if (f && !nota && confirm(`Enviar "${f.name}" ao cliente?`)) { e.preventDefault(); void enviarArquivo(f) } }}
          onKeyDown={e => { if (e.nativeEvent.isComposing) return; if (sug.length) { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setSel(s => (s + (e.key === 'ArrowDown' ? 1 : sug.length - 1)) % sug.length); return } if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); usar(sel); return } } if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); void enviar() } }} />
        <div className="mt-1.5 flex items-center gap-1">{!nota && <><input ref={arq} type="file" hidden onChange={e => { const f = e.target.files?.[0]; if (f) void enviarArquivo(f) }} /><button type="button" className={icone} disabled={ocupado || !!grav} onClick={() => arq.current?.click()} aria-label="Enviar arquivo"><Paperclip size={18} /></button><button type="button" className={icone + (grav ? ' !bg-red-100 !text-red-700' : '')} disabled={ocupado} onClick={() => void audio()} aria-label={grav ? 'Parar e enviar áudio' : 'Gravar áudio'}>{grav ? <Square size={16} /> : <Mic size={18} />}</button>{grav > 0 && <span className="text-sm tabular-nums text-red-700">{Math.floor(grav / 60)}:{String(grav % 60).padStart(2, '0')}</span>}</>}
          <button type="button" className={botaoForte + ' ml-auto'} disabled={ocupado || !texto.trim()} onClick={() => void enviar()}>{nota ? <Lock size={15} /> : <Send size={15} />}{ocupado ? 'Enviando…' : nota ? 'Salvar nota' : 'Enviar'}</button></div></>}
    </footer>
    {adiando && <MenuAdiar fechar={() => setAdiando(false)} adiar={v => { setAdiando(false); void agir('adiar', v) }} />}
    {ver && <div className="fixed inset-0 z-[70] flex flex-col bg-slate-900/90 p-3" role="dialog" aria-label="Imagem ampliada" onClick={() => setVer(null)}><div className="flex justify-end gap-2" onClick={e => e.stopPropagation()}><button type="button" className={botao} onClick={() => void baixar(ver)}>Baixar</button><button type="button" className={botao} onClick={() => setVer(null)}>Fechar</button></div><img src={ver.media_url!} alt="" className="m-auto max-h-[85dvh] max-w-full object-contain" /></div>}
  </section>
}
