'use client'
import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Download, RefreshCw } from 'lucide-react'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { baixarArquivo, nomeArquivo } from '@/lib/exportarRelatorio'
import { CLAUSULAS, CONFERIDO_EM, NOMES_REGIME, OPORTUNIDADES, O_QUE_MUDA, type ItemBase } from '@/lib/vigia/base'
import type { Area, Regime } from '@/lib/vigia/fontes'
import { gerarPdfContrato, gerarPdfVigia } from '@/lib/vigia/pdf'
import { NOME_REGIME, UFS, type Analise, type Perfil } from '@/lib/vigia/perfil'

type Situacao = 'novo' | 'levado' | 'validado' | 'descartado'
type Alerta = { id: string; fonte: string; titulo: string; url: string; resumo: string | null; publicado_em: string | null; areas: Area[]; regimes: Regime[]; nivel: 'info' | 'atencao' | 'urgente'; situacao: Situacao; anotacao: string | null; analise: Analise }
type Rodada = { data: string; updated_at: string; fontes: { id: string; nome: string; ok: boolean; erro?: string }[] }
const SITUACOES: Record<Situacao, string> = { novo: 'Novo', levado: 'Levado ao profissional', validado: 'Validado', descartado: 'Não se aplica' }
const NIVEL = { urgente: ['Urgente: tem prazo ou começa a valer', 'text-red-700'], atencao: ['Importante', 'text-amber-800'], info: ['Para saber', 'text-slate-600'] } as const
const EFEITO = { afeta: ['Pode afetar a empresa', 'bg-red-100 text-red-800'], conferir: ['Vale conferir', 'bg-amber-100 text-amber-900'], nao_afeta: ['Não afeta', 'bg-slate-100 text-slate-700'] } as const
const ABAS = [['alertas', 'Mudanças'], ['perguntar', 'Perguntar'], ['muda', 'O que muda'], ['oportunidades', 'Oportunidades'], ['contrato', 'Contrato de trabalho']] as const
const PESO = { urgente: 0, atencao: 1, info: 2 }
const data = (d?: string | null) => d ? d.slice(0, 10).split('-').reverse().join('/') : 'sem data'
const cartao = 'rounded-xl border bg-white p-4'
const campo = 'w-full rounded-lg border bg-white p-3 text-base text-slate-900'

async function api(url: string, method = 'GET', body?: unknown) {
  const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada. Entre de novo.')
  const r = await fetch(url, { method, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
  return j
}
function Item({ i }: { i: ItemBase }) {
  return <article className={cartao + ' space-y-1 text-sm'}><h3 className="text-base font-bold">{i.titulo}</h3>
    {i.prazo && <p className="font-semibold text-red-600">Data: {data(i.prazo)}</p>}<p>{i.texto}</p><p><b>O que fazer:</b> {i.fazer}</p>
    <p className="text-xs text-slate-600"><a className="text-blue-700 underline" href={i.url} target="_blank" rel="noreferrer">{i.fonte}</a>{i.confianca === 'secundaria' ? ' · confirmar na lei com o profissional' : ' · fonte oficial'}</p></article>
}

type Avisos = { ativo: boolean; outro: boolean; hora: number; dia: number; confirmado: boolean; numero: boolean }
function AvisosWhatsApp() {
  const [d, setD] = useState<Avisos | null>(null), [msg, setMsg] = useState(''), [ocupado, setOcupado] = useState(false)
  useEffect(() => { api('/api/vigia/avisos').then(setD).catch(e => setMsg(e.message)) }, [])
  async function salvar(v: Partial<Avisos>) { if (!d) return; const n = { ...d, ...v }; setOcupado(true); setMsg(''); try { await api('/api/vigia/avisos', 'POST', { ativo: n.ativo, hora: n.hora, dia: n.dia }); setD({ ...n, outro: n.ativo ? false : n.outro }); setMsg('Salvo.') } catch (e) { setMsg(e instanceof Error ? e.message : 'Falha ao salvar.') } finally { setOcupado(false) } }
  return <section className={cartao + ' space-y-2 text-sm'}><h2 className="text-base font-bold">Avisos no meu WhatsApp</h2>
    <p>Urgente chega na hora. Uma vez por dia vem o importante e, em separado, o que saiu só para você ficar por dentro. À tarde vem um lembrete para dar uma olhada. Uma vez por semana chega o resumo de tudo.</p>
    <p>Cada aviso vem com o que mudou e um texto pronto para você encaminhar ao escritório.</p>
    {d && !d.confirmado && <p className="text-amber-800">Falta confirmar o seu número. <Link className="font-semibold text-blue-700 underline" href="/chat/whatsapp">Confirmar meu número</Link></p>}
    {d && !d.numero && <p className="text-amber-800">Falta conectar o número que manda os avisos, ou ele está desconectado. Nada sai pelo número da empresa. <Link className="font-semibold text-blue-700 underline" href="/chat/whatsapp">Ver números</Link></p>}
    {d && <div className="flex flex-wrap items-end gap-3"><label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="h-5 w-5 accent-blue-700" checked={d.ativo} disabled={ocupado || !(d.confirmado && d.numero) && !d.ativo} onChange={e => void salvar({ ativo: e.target.checked })} />Receber avisos</label>
      <label>Resumo a partir das<select className={campo} value={d.hora} disabled={ocupado || !d.ativo} onChange={e => void salvar({ hora: Number(e.target.value) })}>{[7, 10, 13, 16, 18, 20].map(h => <option key={h} value={h}>{h}h</option>)}</select></label>
      <label>Resumo da semana<select className={campo} value={d.dia} disabled={ocupado || !d.ativo} onChange={e => void salvar({ dia: Number(e.target.value) })}>{['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'].map((n, i) => <option key={n} value={i}>{n}</option>)}</select></label></div>}
    {d?.outro && <p className="text-xs text-slate-600">Hoje os avisos vão para outro Master. Se você ligar, passam a vir para você.</p>}
    <p className="text-xs text-slate-600">Saem só pelo número de avisos, nunca pelo número da empresa.</p>{msg && <p role="status">{msg}</p>}</section>
}

function PerfilDaEmpresa({ perfil, salvo }: { perfil: Perfil; salvo: () => Promise<void> }) {
  const [p, setP] = useState(perfil), [msg, setMsg] = useState(''), [ocupado, setOcupado] = useState(false)
  async function salvar() { setOcupado(true); setMsg(''); try { await api('/api/vigia/perfil', 'POST', p); await salvo(); setMsg('Salvo. As mudanças já foram analisadas de novo.') } catch (e) { setMsg(e instanceof Error ? e.message : 'Falha ao salvar.') } finally { setOcupado(false) } }
  const marca = (k: 'exporta' | 'importa' | 'funcionarios', n: string) => <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-blue-700" checked={p[k]} onChange={e => setP({ ...p, [k]: e.target.checked })} />{n}</label>
  return <details className={cartao + ' text-sm'}><summary className="min-h-11 cursor-pointer py-2 text-base font-bold">Sobre a empresa: {NOME_REGIME[perfil.regime]}{perfil.ramo ? `, ${perfil.ramo}` : ''}</summary>
    <div className="space-y-3 pt-2"><p>É com isto que o Atlas separa o que pode afetar a empresa. Se o regime mudar, troque aqui.</p>
      <div className="grid gap-3 sm:grid-cols-2"><label>Regime de imposto<select className={campo} value={p.regime} onChange={e => setP({ ...p, regime: e.target.value as Regime })}>{Object.entries(NOME_REGIME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label>Estado<select className={campo} value={p.uf} onChange={e => setP({ ...p, uf: e.target.value })}><option value="">Escolha</option>{UFS.map(u => <option key={u}>{u}</option>)}</select></label>
        <label>Ramo<input className={campo} maxLength={120} value={p.ramo} onChange={e => setP({ ...p, ramo: e.target.value })} placeholder="Esquadrias de alumínio" /></label>
        <label>CNAE principal<input className={campo} inputMode="numeric" maxLength={12} value={p.cnae} onChange={e => setP({ ...p, cnae: e.target.value })} placeholder="0000-0/00" /></label></div>
      <div className="grid gap-x-3 sm:grid-cols-3">{marca('funcionarios', 'Tem funcionários')}{marca('exporta', 'Exporta')}{marca('importa', 'Importa')}</div>
      <button disabled={ocupado} onClick={() => void salvar()} className="min-h-11 rounded-lg bg-slate-900 px-4 text-white disabled:opacity-50">{ocupado ? 'Salvando...' : 'Salvar'}</button>{msg && <p role="status">{msg}</p>}</div></details>
}

export default function JuridicoFiscal() {
  const [master, setMaster] = useState<boolean | null>(null)
  const [aba, setAba] = useState<(typeof ABAS)[number][0]>('alertas')
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [rodada, setRodada] = useState<Rodada | null>(null)
  const [area, setArea] = useState<'' | Area>('')
  const [regime, setRegime] = useState<Regime>('simples')
  const [ver, setVer] = useState<'abertos' | 'todos' | 'nao'>('abertos')
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [pergunta, setPergunta] = useState('')
  const [resposta, setResposta] = useState<any>(null)

  const carregar = useCallback(async () => { const j = await api('/api/vigia/alertas'); setAlertas(j.alertas); setRodada(j.rodada); setPerfil(j.perfil); setRegime(j.perfil.regime) }, [])
  useEffect(() => { void usuarioAtual().then(u => setMaster(u?.role === 'master')).catch(() => setMaster(false)) }, [])
  useEffect(() => { if (master) { carregar().catch(e => setErro(e.message)) } }, [master, carregar])

  async function executar(f: () => Promise<void>) { setOcupado(true); setErro(''); setAviso(''); try { await f() } catch (e) { setErro(e instanceof Error ? e.message : 'Falha.') } finally { setOcupado(false) } }
  const buscar = () => executar(async () => { const j = await api('/api/vigia/alertas', 'POST', {}); await carregar(); setAviso(j.novos ? `${j.novos} publicações novas.` : 'Nada novo nas fontes consultadas.') })
  const andar = (a: Alerta, situacao: Situacao, anotacao?: string) => executar(async () => { await api('/api/vigia/alertas', 'PATCH', { id: a.id, situacao, anotacao }); setAlertas(l => l.map(x => x.id === a.id ? { ...x, situacao, anotacao: anotacao ?? x.anotacao } : x)) })
  const perguntar = (texto: string) => executar(async () => { setPergunta(texto); setResposta(null); setResposta(await api('/api/vigia/perguntar', 'POST', { pergunta: texto })) })
  if (master !== true) return <main className="p-6">{master === null ? 'Verificando acesso...' : 'Acesso reservado ao Master.'}</main>

  const lista = alertas.filter(a => (!area || a.areas.includes(area)) && (ver === 'todos' || (a.situacao === 'novo' || a.situacao === 'levado') && (a.analise.efeito === 'nao_afeta') === (ver === 'nao'))).sort((a, b) => PESO[a.nivel] - PESO[b.nivel])
  const urgentes = alertas.filter(a => a.nivel === 'urgente' && a.situacao === 'novo' && a.analise.efeito !== 'nao_afeta').length
  const mudancas = O_QUE_MUDA.filter(i => i.regimes.includes(regime) && (!area || i.area === area))
  const pdf = () => executar(async () => { baixarArquivo(await gerarPdfVigia({ regime: NOMES_REGIME[regime], mudancas, alertas: lista.filter(a => a.nivel !== 'info' && a.analise.efeito !== 'nao_afeta').slice(0, 30), oportunidades: OPORTUNIDADES }), nomeArquivo('Mudancas de lei para o contador', 'pdf')) })
  const falhas = rodada?.fontes.filter(f => !f.ok) || []
  const filtroArea = <label className="text-sm">Assunto<select className={campo} value={area} onChange={e => setArea(e.target.value as '' | Area)}><option value="">Impostos e RH</option><option value="tributario">Impostos</option><option value="rh">RH</option></select></label>

  return <main className="mx-auto max-w-4xl space-y-4 p-3 text-slate-900 md:p-6">
    <header className={cartao + ' space-y-2'}><h1 className="text-xl font-bold">Jurídico e Fiscal</h1>
      <p className="text-sm">O Atlas olha as fontes oficiais e as notícias de imposto e trabalho várias vezes por dia e separa o que é urgente, importante ou só para saber. Leve ao contador ou ao advogado antes de mudar qualquer coisa.</p>
      <div className="flex flex-wrap gap-2"><button disabled={ocupado} onClick={() => void pdf()} className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-slate-900 px-4 text-white disabled:opacity-50"><Download size={16} />PDF para o contador</button>
        <button disabled={ocupado} onClick={() => void buscar()} className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 disabled:opacity-50"><RefreshCw size={16} />{ocupado ? 'Aguarde...' : 'Consultar agora'}</button>
        <Link href="/tributario" className="inline-flex min-h-11 items-center rounded-lg border px-4">Simular regimes</Link></div>
      <p className="text-xs text-slate-600">{rodada ? `Última consulta: ${new Date(rodada.updated_at).toLocaleString('pt-BR')}` : 'Ainda não houve consulta.'}</p>
      {falhas.length > 0 && <p className="text-sm text-amber-800">Não consegui ler: {falhas.map(f => f.nome).join(', ')}. Pode haver novidade que não apareceu aqui.</p>}
      {erro && <p role="alert" className="text-sm text-red-600">{erro}</p>}{aviso && <p role="status" className="text-sm">{aviso}</p>}</header>
    {urgentes > 0 && aba !== 'alertas' && <button onClick={() => setAba('alertas')} className="min-h-11 w-full rounded-xl border border-red-300 bg-red-50 px-4 text-left text-sm font-semibold text-red-800">{urgentes === 1 ? '1 mudança urgente para ver' : `${urgentes} mudanças urgentes para ver`}</button>}
    <nav className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Partes do vigia">{ABAS.map(([k, n]) => <button key={k} aria-pressed={aba === k} onClick={() => setAba(k)} className={'min-h-11 rounded-lg border px-3 text-sm font-semibold ' + (aba === k ? 'border-blue-700 bg-blue-700 text-white' : 'bg-white')}>{n}</button>)}</nav>

    {aba === 'alertas' && <><AvisosWhatsApp />{perfil && <PerfilDaEmpresa perfil={perfil} salvo={carregar} />}<div className="grid gap-3 sm:grid-cols-2">{filtroArea}<label className="text-sm">Mostrar<select className={campo} value={ver} onChange={e => setVer(e.target.value as 'abertos' | 'todos' | 'nao')}><option value="abertos">Em aberto, para olhar</option><option value="nao">Não afetam a empresa</option><option value="todos">Todos</option></select></label></div>
      {!lista.length && <p className={cartao + ' text-sm'}>{rodada ? 'Nenhum alerta com esse filtro.' : 'Toque em Consultar agora para buscar as publicações.'}</p>}
      {lista.map(a => <article key={a.id} className={cartao + ' space-y-2 text-sm' + (a.nivel === 'urgente' && a.situacao === 'novo' && a.analise.efeito !== 'nao_afeta' ? ' !border-red-300 !bg-red-50' : '')}><p className={'font-semibold ' + NIVEL[a.nivel][1]}>{NIVEL[a.nivel][0]}</p><h2 className="text-base font-bold">{a.titulo}</h2>
        <p className="text-xs text-slate-600">{a.fonte} · {data(a.publicado_em)} · {a.areas.map(x => x === 'rh' ? 'RH' : 'Impostos').join(' e ')} · {a.regimes.length === 4 ? 'todos os regimes' : a.regimes.map(r => NOMES_REGIME[r]).join(', ')}</p>
        <p><span className={'mr-2 inline-block rounded-md px-2 py-0.5 font-semibold ' + EFEITO[a.analise.efeito][1]}>{EFEITO[a.analise.efeito][0]}</span>{a.analise.porque[0].toUpperCase() + a.analise.porque.slice(1)}</p>
        {a.resumo && <p>{a.resumo}</p>}<a className="inline-block text-blue-700 underline" href={a.url} target="_blank" rel="noreferrer">Abrir publicação</a>
        <div className="grid gap-2 sm:grid-cols-2"><label>Andamento<select className={campo} disabled={ocupado} value={a.situacao} onChange={e => void andar(a, e.target.value as Situacao)}>{Object.entries(SITUACOES).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <label>O que o profissional disse<input className={campo} defaultValue={a.anotacao || ''} onBlur={e => { if (e.target.value !== (a.anotacao || '')) void andar(a, a.situacao, e.target.value) }} /></label></div></article>)}</>}

    {aba === 'muda' && <><div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Se a empresa estiver no<select className={campo} value={regime} onChange={e => setRegime(e.target.value as Regime)}>{Object.entries(NOMES_REGIME).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>{filtroArea}</div>
      <p className="text-xs text-slate-600">Conferido em {data(CONFERIDO_EM)}. O que saiu depois disso aparece em Alertas.</p>{mudancas.map(i => <Item key={i.id} i={i} />)}</>}

    {aba === 'oportunidades' && <><p className="text-sm">Caminhos dentro da lei para o advogado tributário ou o contador analisar.</p>{OPORTUNIDADES.map(o => <article key={o.id} className={cartao + ' space-y-1 text-sm'}><h2 className="text-base font-bold">{o.titulo}</h2><p>{o.porque}</p><p><b>Levar:</b> {o.levar}</p><p><b>Cuidado:</b> {o.cuidado}</p>{o.url && <a className="text-xs text-blue-700 underline" href={o.url} target="_blank" rel="noreferrer">{o.fonte}</a>}</article>)}</>}

    {aba === 'contrato' && <><section className={cartao + ' space-y-2 text-sm'}><p>Pontos para o aditivo e para contratos novos. Quem valida é o advogado trabalhista, junto com a convenção coletiva.</p>
      <button disabled={ocupado} onClick={() => void executar(async () => baixarArquivo(await gerarPdfContrato(CLAUSULAS), nomeArquivo('Aditivo para o advogado trabalhista', 'pdf')))} className="inline-flex min-h-11 items-center gap-2 rounded-lg border px-4 disabled:opacity-50"><Download size={16} />PDF para o advogado trabalhista</button></section>
      {CLAUSULAS.map(c => <article key={c.id} className={cartao + ' space-y-1 text-sm'}><p className={'font-semibold ' + (c.grupo === 'obrigatorio' ? 'text-red-600' : c.grupo === 'evitar' ? 'text-amber-800' : 'text-slate-600')}>{c.grupo === 'obrigatorio' ? 'Por causa da nova jornada' : c.grupo === 'evitar' ? 'Evitar' : 'Vale discutir'}</p><h2 className="text-base font-bold">{c.titulo}</h2><p>{c.porque}</p>{c.texto && <p className="border-l-2 pl-3">{c.texto}</p>}<p><b>Cuidado:</b> {c.cuidado}</p><a className="text-xs text-blue-700 underline" href={c.url} target="_blank" rel="noreferrer">{c.fonte}</a></article>)}</>}

    {aba === 'perguntar' && <section className={cartao + ' space-y-3 text-sm'}><label className="block">Sua pergunta<textarea rows={3} className={campo} value={pergunta} onChange={e => setPergunta(e.target.value)} placeholder="Se eu estivesse no Lucro Real, o que mudaria?" /></label>
      <button disabled={ocupado || pergunta.trim().length < 5} onClick={() => void perguntar(pergunta)} className="min-h-11 rounded-lg bg-slate-900 px-4 text-white disabled:opacity-50">{ocupado ? 'Procurando...' : 'Perguntar'}</button>
      <div className="flex flex-wrap gap-2">{['O que mudou este mês?', 'O que mudou esta semana no RH?', 'O que muda para o Simples?', 'Se eu estivesse no Lucro Real, o que mudaria?', 'O que muda no RH?'].map(q => <button key={q} disabled={ocupado} onClick={() => void perguntar(q)} className="min-h-11 rounded-lg border px-3 text-left">{q}</button>)}</div>
      {resposta?.origem === 'ia' && <div className="space-y-2 border-t pt-3"><p className="whitespace-pre-wrap">{resposta.texto}</p><p className="text-xs text-slate-600">Resposta da IA com base nas regras e alertas do Atlas. Confirme com o profissional.</p></div>}
      {resposta?.origem === 'alertas' && <div className="space-y-3 border-t pt-3"><h2 className="text-base font-bold">{resposta.titulo}</h2>{!resposta.itens.length && <p>Nada encontrado nas fontes consultadas.</p>}{resposta.itens.map((a: Alerta) => <article key={a.id}><p className={'text-xs font-semibold ' + NIVEL[a.nivel][1]}>{NIVEL[a.nivel][0]}</p><a className="font-semibold text-blue-700 underline" href={a.url} target="_blank" rel="noreferrer">{a.titulo}</a><p className="text-xs text-slate-600">{a.fonte} · {data(a.publicado_em)}</p></article>)}</div>}
      {resposta?.origem === 'base' && <div className="space-y-3 border-t pt-3"><h2 className="text-base font-bold">{resposta.titulo}</h2>{resposta.itens.map((i: ItemBase) => <Item key={i.id} i={i} />)}</div>}</section>}
  </main>
}
