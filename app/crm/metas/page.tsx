'use client'
import CampoMoeda from '@/components/CampoMoeda'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { AlvosMeta, ConfigMeta, FrequenciaMeta, IndicadorMeta } from '@/lib/metasComerciais'

// Metas comerciais com dados reais. Sem envio de WhatsApp/PDF (aguarda homologação).
type Indicador = { indicador: IndicadorMeta; real: number; meta: number | null; percentual: number | null; faltante: number | null; superado: number | null; status: string }
type Linha = { vendedorId: string; indicadores: Indicador[]; configuracao: ConfigMeta | null }
type Painel = { periodo: { inicio: string; fim: string }; linhas: Linha[] }
const rotulos: Record<IndicadorMeta, string> = { visitas: 'Visitas', orcamentos: 'Orçamentos', vendas: 'Vendas', valorOrcado: 'Valor orçado', valorVendido: 'Valor vendido' }
const chaves = Object.keys(rotulos) as IndicadorMeta[]
const moeda = (k: IndicadorMeta) => k === 'valorOrcado' || k === 'valorVendido'
const fmt = (k: IndicadorMeta, n: number | null) => n === null ? 'Sem meta' : moeda(k) ? (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : n.toLocaleString('pt-BR')
const status: Record<string, string> = { atingida: 'Atingida', atrasada: 'Abaixo do ritmo', no_ritmo: 'No ritmo', nao_atingida: 'Não atingida', sem_meta: 'Sem meta' }
const hoje = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)

export default function MetasReal() {
  const [frequencia, setFrequencia] = useState<FrequenciaMeta>('semanal')
  const [referencia, setReferencia] = useState(hoje)
  const [painel, setPainel] = useState<Painel | null>(null)
  const [nomes, setNomes] = useState<Record<string, string>>({})
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [msg, setMsg] = useState('')
  const [aba, setAba] = useState<'geral' | 'individual'>('geral')
  const [acesso, setAcesso] = useState<{ master: boolean; gestor: boolean; gerentes?: string[]; usuarios?: { id: string; nome: string }[] } | null>(null)

  const chamar = useCallback(async (url: string, init?: RequestInit) => {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) throw Error('Sessão expirada')
    const r = await fetch(url, { ...init, headers: { ...(init?.headers || {}), Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw Error(j.erro || 'Não foi possível concluir')
    return j
  }, [])

  const carregar = useCallback(async () => {
    setCarregando(true); setErro('')
    try {
      const j = await chamar(`/api/comercial/metas?modo=painel&frequencia=${frequencia}&referencia=${referencia}`)
      setPainel(j)
      const { data } = await supabase.from('usuarios').select('id,nome')
      setNomes(Object.fromEntries((data || []).map(u => [u.id as string, u.nome as string])))
    } catch (e) { setPainel(null); const m = e instanceof Error ? e.message : 'Falha ao carregar'; setErro(m === 'Acesso negado' ? 'Você ainda não foi incluído nas metas comerciais. Peça ao Master para adicionar você.' : m) }
    finally { setCarregando(false) }
  }, [chamar, frequencia, referencia])
  useEffect(() => { carregar() }, [carregar])
  useEffect(() => { chamar('/api/comercial/metas/acesso').then(setAcesso).catch(() => setAcesso({ master: false, gestor: false })) }, [chamar])

  async function salvar(l: Linha, form: FormData) {
    if (!painel) return
    const alvos: AlvosMeta = {}
    for (const k of chaves) { const raw = String(form.get(k) ?? '').trim(); if (raw) alvos[k] = moeda(k) ? Math.round(Number(raw) * 100) : Math.round(Number(raw)) }
    try {
      await chamar('/api/comercial/metas', { method: 'POST', body: JSON.stringify({ vendedorId: l.vendedorId, frequencia, inicio: painel.periodo.inicio, alvos, revisaoEsperada: l.configuracao?.revisao ?? 0 }) })
      setMsg('Meta salva.'); await carregar()
    } catch (e) { setMsg(''); setErro(e instanceof Error ? e.message : 'Erro ao salvar') }
  }

  return <main className="min-h-screen bg-slate-50 p-3 text-slate-900 sm:p-6">
    <header className="mb-4 rounded-2xl bg-slate-900 p-5 text-white">
      <Link href="/crm/comercial" className="text-xs text-teal-300">← Central Comercial</Link>
      <h1 className="mt-1 text-2xl font-bold">Metas comerciais</h1>
      <p className="mt-1 text-sm text-slate-300">Dados reais do Atlas. Você vê {acesso?.gestor ? 'as metas de toda a equipe' : 'somente as suas metas'}.</p>
    </header>
    <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl bg-white p-3 shadow-sm">
      <label className="grid gap-1 text-sm">Período<select className="rounded border p-2" value={frequencia} onChange={e => setFrequencia(e.target.value as FrequenciaMeta)}><option value="semanal">Semanal</option><option value="mensal">Mensal</option></select></label>
      <label className="grid gap-1 text-sm">Data de referência<input className="rounded border p-2" type="date" value={referencia} onChange={e => e.target.value && setReferencia(e.target.value)} /></label>
      {painel && <p className="text-sm text-slate-600">{painel.periodo.inicio} a {painel.periodo.fim}</p>}
    </div>
    {erro && <p role="alert" className="mb-3 rounded bg-red-50 p-3 text-red-700">{erro}</p>}
    {msg && <p className="mb-3 rounded bg-emerald-50 p-3 text-emerald-800">{msg}</p>}
    {carregando && <p>Carregando…</p>}
    {acesso?.gestor && <div role="tablist" className="mb-4 flex gap-2">{([['geral', 'Meta geral'], ['individual', 'Meta individual']] as const).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={aba === k} onClick={() => setAba(k)} className={`min-h-11 flex-1 rounded-lg px-4 py-2 font-semibold sm:flex-none ${aba === k ? 'bg-slate-900 text-white' : 'border bg-white'}`}>{t}</button>)}</div>}
    {acesso?.gestor && aba === 'geral' && <>
      {painel && <MetaGeral chamar={chamar} frequencia={frequencia} referencia={referencia} />}
      {acesso.master && <DiagnosticoDiario chamar={chamar} />}
      {acesso.master && <RelatoriosAgenda chamar={chamar} />}
      {acesso.master && <GerentesMetas chamar={chamar} acesso={acesso} />}
    </>}
    {(aba === 'individual' || !acesso?.gestor) && <>
    {acesso?.master && <VendedoresMetas chamar={chamar} onMudou={carregar} />}
    <p className="mb-3 text-xs text-slate-600">Dica: metas de vendas valem para o período Mensal; metas de visitas (prospecção) e orçamentos, para o período Semanal. Troque o período acima para configurar cada um.</p>
    <p className="mb-3 text-xs text-slate-600">Visitas contam prospecções com foto e localização/endereço. Orçamentos contam status enviado/vendido com valor. Vendas sem vínculo de vendedor confirmado ficam sem atribuição (nenhum número é inventado).</p>
    {painel?.linhas.map(l => <section key={l.vendedorId} className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
      <h2 className="mb-3 text-lg font-bold">{nomes[l.vendedorId] || l.vendedorId}</h2>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">{l.indicadores.map(i => <article key={i.indicador} className="rounded-xl border p-3">
        <p className="text-sm text-slate-600">{rotulos[i.indicador]}</p>
        <p className="mt-1 text-xl font-bold">{fmt(i.indicador, i.real)}</p>
        <p className="text-sm">Meta: {fmt(i.indicador, i.meta)}</p>
        <progress className="my-2 w-full accent-teal-600" max={100} value={Math.min(100, i.percentual ?? 0)} />
        <p className="text-sm">{i.percentual === null ? '—' : i.percentual.toFixed(1) + '%'} · {status[i.status]}</p>
        {i.faltante !== null && i.faltante > 0 && <p className="text-xs text-slate-600">Faltam {fmt(i.indicador, i.faltante)}</p>}
        {i.superado !== null && i.superado > 0 && <p className="text-xs text-emerald-700">Superada em {fmt(i.indicador, i.superado)}</p>}
      </article>)}</div>
      {acesso?.gestor && <form key={frequencia + painel.periodo.inicio + (l.configuracao?.revisao ?? 0)} className="mt-3" onSubmit={e => { e.preventDefault(); salvar(l, new FormData(e.currentTarget)) }}>
        <h3 className="text-sm font-semibold">Definir metas (vazio = sem meta)</h3>
        <div className="my-2 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">{chaves.map(k => <label key={k} className="grid gap-1 text-sm">{rotulos[k]}{moeda(k) ? ' (R$)' : ''}
          {moeda(k) ? <CampoMoeda name={k} defaultValue={l.configuracao?.alvos[k] === undefined ? '' : l.configuracao.alvos[k]! / (moeda(k) ? 100 : 1)} /> : <input className="rounded border p-2" name={k} type="number" inputMode="numeric" min="0" step="1" defaultValue={l.configuracao?.alvos[k] === undefined ? '' : l.configuracao.alvos[k]! / (moeda(k) ? 100 : 1)} />}</label>)}</div>
        <button className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar meta</button>
      </form>}
    </section>)}
    {painel && painel.linhas.length === 0 && <p className="rounded-xl bg-white p-4 text-sm text-slate-600">Nenhum vendedor com meta ainda.{acesso?.master ? ' Adicione um colaborador acima.' : ''}</p>}
    {acesso?.master && <ValidacaoVendas chamar={chamar} onMudou={carregar} />}
    {acesso?.master && painel && <VisitasPeriodo chamar={chamar} inicio={painel.periodo.inicio} fim={painel.periodo.fim} onMudou={carregar} />}
    {acesso?.master && painel && <OrcamentosVendedor chamar={chamar} inicio={painel.periodo.inicio} fim={painel.periodo.fim} onMudou={carregar} />}
    </>}
  </main>
}

type Cfg = { diasSemana: number[]; ativo: boolean; hora: number; quinzenalAtivo: boolean; quinzenalHora: number; mensalAtivo: boolean; mensalHora: number; destinatarios: string[]; usuarios: { id: string; nome: string }[]; contatos: { id: string; nome: string; telefone: string }[]; envios: { chave: string; usuario_id: string; tipo: string; teste: boolean; data: string; conteudo: string; estado: string }[] }
const dias = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [7, 'Dom']] as const
function RelatoriosAgenda({ chamar }: { chamar: (u: string, i?: RequestInit) => Promise<any> }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [cfg, setCfg] = useState<Cfg | null>(null)
  const [aviso, setAviso] = useState('')
  const [confirmar, setConfirmar] = useState(false)
  const [testando, setTestando] = useState('')
  const carregar = useCallback(async () => { try { setCfg(await chamar('/api/comercial/metas/relatorios/config')) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  if (!cfg) return aviso ? <p className="text-sm text-slate-600">{aviso}</p> : null
  const nome = (id: string) => cfg.usuarios.find(u => u.id === id)?.nome || cfg.contatos.find(c => c.id === id)?.nome || id
  async function contato(corpo: Record<string, unknown>, f?: HTMLFormElement) {
    try { await chamar('/api/comercial/metas/relatorios/config', { method: 'POST', body: JSON.stringify(corpo) }); f?.reset(); setAviso(corpo.acao === 'contato_adicionar' ? 'Destinatário adicionado.' : 'Destinatário removido.'); carregar() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') }
  }
  async function reenviar(chave: string) {
    try { await chamar('/api/comercial/metas/relatorios/config', { method: 'POST', body: JSON.stringify({ acao: 'reenviar', chave, confirmar: true }) }); setAviso('Reenviado.'); carregar() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro no reenvio'); carregar() }
  }
  async function testar(id: string) {
    try { await chamar('/api/comercial/metas/relatorios/config', { method: 'POST', body: JSON.stringify({ acao: 'contato_testar', id, confirmar: true }) }); setAviso('Teste enviado pelo número principal do Atlas.') }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro no teste') }
    finally { setTestando('') }
  }
  const mascara = (t: string) => t.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
  async function salvar(f: FormData) {
    try {
      await chamar('/api/comercial/metas/relatorios/config', { method: 'POST', body: JSON.stringify({ acao: 'salvar', diasSemana: f.getAll('dia').map(Number), ativo: f.get('ativo') === 'on', hora: Number(f.get('hora')), quinzenalAtivo: f.get('qAtivo') === 'on', quinzenalHora: Number(f.get('qHora')), mensalAtivo: f.get('mAtivo') === 'on', mensalHora: Number(f.get('mHora')), destinatarios: f.getAll('dest').map(String) }) })
      setAviso('Programação salva.'); carregar()
    } catch (e) { setAviso(e instanceof Error ? e.message : 'Erro ao salvar') }
  }
  async function teste() {
    try { const r = await chamar('/api/comercial/metas/relatorios/config', { method: 'POST', body: JSON.stringify({ acao: 'teste' }) }); setAviso(`Prévia gerada (${r.gerados} novas). Nada foi enviado.`); carregar() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') }
  }
  async function verPdfs(modo = '') {
    try {
      const r = await chamar('/api/comercial/metas/relatorios/config' + (modo ? `?modo=${modo}` : ''), { method: 'PUT' })
      for (const p of r.pdfs as { arquivo: string; base64: string }[]) {
        const bin = atob(p.base64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = p.arquivo; a.click()
      }
      setAviso(`${r.pdfs.length} PDF(s) gerado(s) com dados reais. Nada foi enviado.`)
    } catch (e) { setAviso(e instanceof Error ? e.message : 'Erro ao gerar PDFs') }
  }
  async function enviarMaster() {
    try { const r = await chamar('/api/comercial/metas/relatorios/config', { method: 'POST', body: JSON.stringify({ acao: 'enviar_pdf_master', confirmar: true }) }); setAviso(`${r.enviados} PDF(s) enviados para o seu WhatsApp.`) }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro no envio') }
    finally { setConfirmar(false) }
  }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">Relatórios automáticos (Master)</h2>
    <p className="text-sm text-slate-600">Cada vendedor com meta recebe o PDF dele; os destinatários escolhidos recebem o gerencial. Com a programação ATIVA, o Atlas envia os PDFs por WhatsApp nos dias marcados, em seu nome (a conversa fica com você). Use a prévia e o envio para o seu número antes de ativar.</p>
    <form key={JSON.stringify([cfg.diasSemana, cfg.hora, cfg.quinzenalAtivo, cfg.quinzenalHora, cfg.mensalAtivo, cfg.mensalHora, cfg.ativo, cfg.destinatarios])} className="mt-3 grid gap-3" onSubmit={e => { e.preventDefault(); salvar(new FormData(e.currentTarget)) }}>
      <fieldset className="flex flex-wrap gap-3"><legend className="text-sm font-semibold">Dias e horário do envio (horário de São Paulo)</legend>{dias.map(([n, r]) => <label key={n} className="inline-flex min-h-11 items-center gap-1"><input type="checkbox" name="dia" value={n} defaultChecked={cfg.diasSemana.includes(n)} />{r}</label>)}</fieldset>
      <label className="grid max-w-xs gap-1 text-sm">Horário do envio<select name="hora" defaultValue={cfg.hora} className="min-h-11 rounded border p-2">{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}h</option>)}</select></label>
      <fieldset className="grid gap-2 rounded-xl border p-3"><legend className="px-1 text-sm font-semibold">Relatórios por período (mesmos destinatários)</legend>
        <div className="flex flex-wrap items-center gap-3"><label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="qAtivo" defaultChecked={cfg.quinzenalAtivo} /> Quinzenal, todo dia 15, às</label><select name="qHora" defaultValue={cfg.quinzenalHora} className="min-h-11 rounded border p-2">{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}h</option>)}</select></div>
        <div className="flex flex-wrap items-center gap-3"><label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="mAtivo" defaultChecked={cfg.mensalAtivo} /> Fechamento do mês anterior, todo dia 1º, às</label><select name="mHora" defaultValue={cfg.mensalHora} className="min-h-11 rounded border p-2">{Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{String(h).padStart(2, '0')}h</option>)}</select></div>
      </fieldset>
      <SeletorPessoas legenda="Quem recebe o relatório geral (WhatsApp cadastrado no usuário)" name="dest" usuarios={cfg.usuarios} inicial={cfg.destinatarios} />
      <label className="inline-flex min-h-11 items-center gap-2"><input type="checkbox" name="ativo" defaultChecked={cfg.ativo} /> Programação ativa (envia de verdade por WhatsApp)</label>
      <div className="flex flex-wrap gap-2"><button className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar programação</button><button type="button" onClick={teste} className="min-h-11 rounded-lg border px-4 py-2 font-semibold">Gerar prévia agora (sem enviar)</button></div>
    </form>
    <div className="mt-3 border-t pt-3">
      <h3 className="text-sm font-semibold">Outros destinatários do relatório geral (não precisam ser usuários do Atlas)</h3>
      <ul className="mt-2 grid gap-1">{cfg.contatos.length === 0 && <li className="text-sm text-slate-500">Nenhum cadastrado.</li>}{cfg.contatos.map(c => <li key={c.id} className="flex items-center justify-between gap-2 rounded bg-slate-50 px-3 py-2 text-sm"><span>{c.nome} · {mascara(c.telefone)}</span><span className="flex items-center gap-1">{testando === c.id ? <><button type="button" onClick={() => testar(c.id)} className="min-h-9 rounded bg-red-700 px-2 text-white">Confirmar envio</button><button type="button" onClick={() => setTestando('')} className="min-h-9 px-2">Cancelar</button></> : <button type="button" onClick={() => setTestando(c.id)} className="min-h-9 rounded border px-2 font-semibold">Enviar teste</button>}<button type="button" aria-label={`Remover ${c.nome}`} onClick={() => contato({ acao: 'contato_remover', id: c.id })} className="min-h-9 px-2 font-bold text-slate-500">×</button></span></li>)}</ul>
      <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); contato({ acao: 'contato_adicionar', nome: f.get('nome'), whatsapp: f.get('whatsapp') }, e.currentTarget) }}>
        <label className="grid gap-1 text-sm">Nome<input name="nome" required maxLength={80} className="min-h-11 rounded border p-2" /></label>
        <label className="grid gap-1 text-sm">WhatsApp (com DDD)<input name="whatsapp" required type="tel" inputMode="tel" placeholder="(11) 91234-5678" className="min-h-11 rounded border p-2" /></label>
        <button className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Adicionar</button>
      </form>
    </div>
    <div className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3">
      <button type="button" onClick={() => verPdfs()} className="min-h-11 rounded-lg border px-4 py-2 font-semibold">Baixar PDFs (prévia com dados reais)</button><button type="button" onClick={() => verPdfs('quinzenal')} className="min-h-11 rounded-lg border px-4 py-2 font-semibold">Prévia quinzenal</button><button type="button" onClick={() => verPdfs('mensal')} className="min-h-11 rounded-lg border px-4 py-2 font-semibold">Prévia fechamento do mês</button>
      {!confirmar ? <button type="button" onClick={() => setConfirmar(true)} className="min-h-11 rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white">Enviar PDFs para o meu WhatsApp</button>
        : <><span className="text-sm">Envia o gerencial e o de cada vendedor para o SEU número cadastrado. Confirmar?</span><button type="button" onClick={enviarMaster} className="min-h-11 rounded-lg bg-red-700 px-4 py-2 font-semibold text-white">Sim, enviar agora</button><button type="button" onClick={() => setConfirmar(false)} className="min-h-11 rounded-lg border px-4 py-2">Cancelar</button></>}
    </div>
    {aviso && <p className="mt-2 text-sm">{aviso}</p>}
    {cfg.envios.length > 0 && <div className="mt-3"><h3 className="text-sm font-semibold">Últimas mensagens geradas</h3>{cfg.envios.map(x => <details key={x.chave} className="mt-1 rounded border p-2"><summary className="text-sm">{nome(x.usuario_id)} · {x.tipo}{x.teste ? ' · teste' : ''} · {x.data} · {x.estado === 'pendente_canal' ? 'não enviada' : x.estado === 'falha' ? 'FALHOU' : x.estado}</summary>{x.estado === 'falha' && !x.teste && <button type="button" onClick={() => reenviar(x.chave)} className="my-1 min-h-9 rounded border px-3 text-sm font-semibold">Reenviar (só falhas de hoje)</button>}<pre className="whitespace-pre-wrap text-xs">{x.conteudo}</pre></details>)}</div>}
  </section>
}

function MetaGeral({ chamar, frequencia, referencia }: { chamar: (u: string, i?: RequestInit) => Promise<any>; frequencia: FrequenciaMeta; referencia: string }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [g, setG] = useState<{ inicio: string; alvos: AlvosMeta; revisao: number; conversao?: { percentual: number | null; valorOrcado: number } } | null>(null)
  const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { try { setG(await chamar(`/api/comercial/metas/geral?frequencia=${frequencia}&referencia=${referencia}`)) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar, frequencia, referencia])
  useEffect(() => { carregar() }, [carregar])
  if (!g) return aviso ? <p className="mb-3 text-sm text-red-700">{aviso}</p> : null
  async function salvar(f: FormData) {
    const alvos: AlvosMeta = {}
    for (const k of chaves) { const raw = String(f.get(k) ?? '').trim(); if (raw) alvos[k] = moeda(k) ? Math.round(Number(raw) * 100) : Math.round(Number(raw)) }
    try { await chamar('/api/comercial/metas/geral', { method: 'POST', body: JSON.stringify({ frequencia, inicio: g!.inicio, alvos, revisaoEsperada: g!.revisao }) }); setAviso('Meta geral salva.'); carregar() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro ao salvar') }
  }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">Meta geral da empresa · {frequencia === 'mensal' ? 'mensal' : 'semanal'}</h2>
    <p className="text-sm text-slate-600">Independente da soma das metas por vendedor. O relatório gerencial usa esta meta.</p>
    <p className="mt-1 text-sm font-semibold">Taxa de conversão financeira ({frequencia === 'mensal' ? 'mês' : 'semana'}): {g.conversao?.percentual == null ? 'sem orçamentos no período' : g.conversao.percentual.toFixed(1).replace('.', ',') + '%'}</p>
    <form key={frequencia + g.inicio + g.revisao} className="mt-3" onSubmit={e => { e.preventDefault(); salvar(new FormData(e.currentTarget)) }}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">{chaves.map(k => <label key={k} className="grid gap-1 text-sm">{rotulos[k]}{moeda(k) ? ' (R$)' : ''}
        {moeda(k) ? <CampoMoeda name={k} defaultValue={g.alvos[k] === undefined ? '' : g.alvos[k]! / (moeda(k) ? 100 : 1)} /> : <input className="rounded border p-2" name={k} type="number" inputMode="numeric" min="0" step="1" defaultValue={g.alvos[k] === undefined ? '' : g.alvos[k]! / (moeda(k) ? 100 : 1)} />}</label>)}</div>
      <button className="mt-3 min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar meta geral</button>
      {aviso && <span className="ml-3 text-sm">{aviso}</span>}
    </form>
  </section>
}

function GerentesMetas({ chamar, acesso }: { chamar: (u: string, i?: RequestInit) => Promise<any>; acesso: { gerentes?: string[]; usuarios?: { id: string; nome: string }[] } }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [aviso, setAviso] = useState('')
  async function salvar(f: FormData) {
    try { await chamar('/api/comercial/metas/acesso', { method: 'POST', body: JSON.stringify({ gerentes: f.getAll('g').map(String) }) }); setAviso('Acesso salvo.') } catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') }
  }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">Quem pode ver e editar todas as metas</h2>
    <p className="text-sm text-slate-600">Além de você (Master), marque quem terá acesso gerencial (ex.: gerente de vendas). Os demais vendedores veem só as próprias metas.</p>
    <form className="mt-2 grid gap-3" onSubmit={e => { e.preventDefault(); salvar(new FormData(e.currentTarget)) }}>
      <SeletorPessoas legenda="Acesso gerencial" name="g" usuarios={acesso.usuarios || []} inicial={acesso.gerentes || []} />
      <div className="flex flex-wrap items-center gap-3"><button className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">Salvar acesso</button>{aviso && <span className="text-sm">{aviso}</span>}</div>
    </form>
  </section>
}

function SeletorPessoas({ legenda, name, usuarios, inicial }: { legenda: string; name: string; usuarios: { id: string; nome: string }[]; inicial: string[] }) {
  const [ids, setIds] = useState<string[]>(inicial)
  const nome = (id: string) => usuarios.find(u => u.id === id)?.nome || id
  const livres = usuarios.filter(u => !ids.includes(u.id))
  return <fieldset className="grid gap-2"><legend className="text-sm font-semibold">{legenda}</legend>
    <div className="flex flex-wrap gap-2">{ids.length === 0 && <span className="text-sm text-slate-500">Ninguém adicionado.</span>}{ids.map(id => <span key={id} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-slate-100 px-3 text-sm">{nome(id)}<input type="hidden" name={name} value={id} /><button type="button" aria-label={`Remover ${nome(id)}`} onClick={() => setIds(ids.filter(x => x !== id))} className="font-bold text-slate-500">×</button></span>)}</div>
    {livres.length > 0 && <select aria-label="Adicionar pessoa" className="min-h-11 max-w-xs rounded border p-2" value="" onChange={e => e.target.value && setIds([...ids, e.target.value])}><option value="">+ Adicionar pessoa…</option>{livres.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}</select>}
  </fieldset>
}

function VendedoresMetas({ chamar, onMudou }: { chamar: (u: string, i?: RequestInit) => Promise<any>; onMudou: () => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<{ vendedores: string[]; usuarios: { id: string; nome: string }[] } | null>(null)
  const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { try { setD(await chamar('/api/comercial/metas/vendedores')) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  if (!d) return aviso ? <p className="mb-3 text-sm text-red-700">{aviso}</p> : null
  async function mudar(acao: 'adicionar' | 'inativar', usuarioId: string) {
    try { await chamar('/api/comercial/metas/vendedores', { method: 'POST', body: JSON.stringify({ acao, usuarioId }) }); setAviso(''); await carregar(); onMudou() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') }
  }
  const nome = (id: string) => d.usuarios.find(u => u.id === id)?.nome || id
  const livres = d.usuarios.filter(u => !d.vendedores.includes(u.id))
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">Vendedores com meta</h2>
    <p className="text-sm text-slate-600">Só quem estiver aqui aparece nas metas e recebe o relatório individual. Inativar não exclui o usuário.</p>
    <div className="mt-2 flex flex-wrap gap-2">{d.vendedores.length === 0 && <span className="text-sm text-slate-500">Ninguém adicionado.</span>}{d.vendedores.map(id => <span key={id} className="inline-flex min-h-9 items-center gap-2 rounded-full bg-slate-100 px-3 text-sm">{nome(id)}<button type="button" aria-label={`Inativar ${nome(id)}`} onClick={() => mudar('inativar', id)} className="font-bold text-slate-500">×</button></span>)}</div>
    {livres.length > 0 && <select aria-label="Adicionar vendedor" className="mt-2 min-h-11 max-w-xs rounded border p-2" value="" onChange={e => e.target.value && mudar('adicionar', e.target.value)}><option value="">+ Adicionar vendedor…</option>{livres.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}</select>}
    {aviso && <p className="mt-2 text-sm text-red-700">{aviso}</p>}
  </section>
}

type VendaVal = { id: string; numero: number | null; cliente: string | null; data: string; valorConfirmado: number; validacao: { vendedorId: string; valorCentavos: number; revisao: number } | null }
function ValidacaoVendas({ chamar, onMudou }: { chamar: (u: string, i?: RequestInit) => Promise<any>; onMudou: () => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<{ vendas: VendaVal[]; usuarios: { id: string; nome: string }[] } | null>(null)
  const [todas, setTodas] = useState(false)
  const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { try { setD(await chamar('/api/comercial/metas/vendas')) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  if (!d) return aviso ? <p className="mb-3 text-sm text-red-700">{aviso}</p> : null
  const pend = d.vendas.filter(v => !v.validacao), lista = todas ? d.vendas : pend
  async function validar(v: VendaVal, f: FormData) {
    try { await chamar('/api/comercial/metas/vendas', { method: 'POST', body: JSON.stringify({ vendaId: v.id, vendedorId: f.get('vendedor'), valor: Number(f.get('valor')) }) }); setAviso(`Venda ${v.numero ?? ''} validada.`); await carregar(); onMudou() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro ao validar') }
  }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">Vendas aguardando validação ({pend.length})</h2>
    <p className="text-sm text-slate-600">Confirme o valor final (com descontos) e o vendedor. A venda passa a contar na meta desse vendedor e na meta geral. Cada alteração fica no histórico. Últimos 120 dias.</p>
    <label className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={todas} onChange={e => setTodas(e.target.checked)} /> Mostrar também as já validadas</label>
    {aviso && <p className="text-sm">{aviso}</p>}
    <div className="mt-2 grid gap-3">{lista.length === 0 && <p className="text-sm text-slate-500">Nenhuma venda pendente.</p>}{lista.map(v => <form key={v.id + (v.validacao?.revisao ?? 0)} className="rounded-xl border p-3" onSubmit={e => { e.preventDefault(); validar(v, new FormData(e.currentTarget)) }}>
      <p className="text-sm font-semibold">Venda {v.numero ?? '—'} · {v.cliente || 'cliente não informado'} · {v.data.split('-').reverse().join('/')} {v.validacao && <span className="ml-1 rounded bg-emerald-100 px-2 text-emerald-800">validada (rev. {v.validacao.revisao})</span>}</p>
      <p className="text-xs text-slate-600">Valor confirmado na venda: {(v.valorConfirmado / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</p>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-sm">Valor final (R$)<CampoMoeda name="valor" required defaultValue={((v.validacao?.valorCentavos ?? v.valorConfirmado) / 100).toFixed(2)} className="min-h-11 rounded border p-2" /></label>
        <label className="grid gap-1 text-sm">Vendedor<select name="vendedor" required defaultValue={v.validacao?.vendedorId || ''} className="min-h-11 rounded border p-2"><option value="" disabled>Escolha…</option>{d.usuarios.map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
        <button className="min-h-11 rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white">{v.validacao ? 'Corrigir' : 'Validar'}</button>
      </div></form>)}</div>
  </section>
}

function OrcamentosVendedor({ chamar, inicio, fim, onMudou }: { chamar: (u: string, i?: RequestInit) => Promise<any>; inicio: string; fim: string; onMudou: () => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<{ vendedores: { id: string; nome: string }[]; orcamentos: { id: string; cliente: string | null; valor: number; status: string; data: string; vendedorId: string | null; abertoPor: string | null }[] } | null>(null)
  const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { try { setD(await chamar(`/api/comercial/metas/orcamentos?inicio=${inicio}&fim=${fim}`)) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar, inicio, fim])
  useEffect(() => { carregar() }, [carregar])
  if (!d) return aviso ? <p className="mb-3 text-sm text-red-700">{aviso}</p> : null
  async function mudar(id: string, vendedorId: string) {
    try { await chamar('/api/comercial/metas/orcamentos', { method: 'POST', body: JSON.stringify({ orcamentoId: id, vendedorId: vendedorId || null }) }); setAviso('Vendedor atualizado; a meta acompanha.'); await carregar(); onMudou() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') }
  }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <h2 className="text-lg font-bold">Vendedor dos orçamentos ({d.orcamentos.length})</h2>
    <p className="text-sm text-slate-600">Orçamentos enviados ou vendidos no período. Por padrão vale o vendedor da obra (ou quem abriu o orçamento, se for vendedor com meta). Escolha aqui para fixar ou transferir: a meta passa para o vendedor escolhido.</p>
    {aviso && <p className="mt-1 text-sm">{aviso}</p>}
    <div className="mt-2 grid gap-2">{d.orcamentos.length === 0 && <p className="text-sm text-slate-500">Nenhum orçamento no período.</p>}{d.orcamentos.map(o => <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 text-sm">
      <span>{o.cliente || 'Cliente não informado'} · {(o.valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} · {o.status} · {o.data.split('-').reverse().join('/')}{o.abertoPor ? ` · aberto por ${o.abertoPor}` : ''}</span>
      <select aria-label="Vendedor do orçamento" value={o.vendedorId || ''} onChange={e => mudar(o.id, e.target.value)} className="min-h-11 rounded border p-2"><option value="">Automático (obra/quem abriu)</option>{d.vendedores.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}</select>
    </div>)}</div>
  </section>
}

type VisitaV = { id: string; cliente: string | null; endereco: string | null; data: string; vendedor: string | null; conta: boolean; motivoNaoConta: string | null; rejeitada: boolean; motivoRejeicao: string | null }
function VisitasPeriodo({ chamar, inicio, fim, onMudou }: { chamar: (u: string, i?: RequestInit) => Promise<any>; inicio: string; fim: string; onMudou: () => void }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [v, setV] = useState<VisitaV[] | null>(null)
  const [aberto, setAberto] = useState(false)
  const [aviso, setAviso] = useState('')
  const carregar = useCallback(async () => { try { setV((await chamar(`/api/comercial/metas/visitas?inicio=${inicio}&fim=${fim}`)).visitas) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar, inicio, fim])
  useEffect(() => { if (aberto) carregar() }, [aberto, carregar])
  async function agir(id: string, acao: 'rejeitar' | 'restaurar', motivo: string) {
    try { await chamar('/api/comercial/metas/visitas', { method: 'POST', body: JSON.stringify({ prospeccaoId: id, acao, motivo }) }); setAviso(acao === 'rejeitar' ? 'Visita rejeitada; sai da meta.' : 'Visita restaurada.'); await carregar(); onMudou() }
    catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') }
  }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)} className="flex min-h-11 w-full items-center justify-between text-left"><h2 className="text-lg font-bold">Visitas do período{v ? ` (${v.filter(x => x.conta).length} contam de ${v.length})` : ''}</h2><span>{aberto ? '−' : '+'}</span></button>
    {aberto && <>
      <p className="text-sm text-slate-600">Contam automaticamente as visitas com foto e localização/endereço, sem duplicidade (mesmo vendedor, mesmo dia, a menos de 30 m ou mesmo endereço). Você pode rejeitar uma visita com motivo; ela sai da meta e pode ser restaurada.</p>
      {aviso && <p className="mt-1 text-sm">{aviso}</p>}
      <div className="mt-2 grid gap-2">{(v || []).length === 0 && <p className="text-sm text-slate-500">Nenhuma visita no período.</p>}{(v || []).map(x => <form key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-2 text-sm" onSubmit={e => { e.preventDefault(); const m = String(new FormData(e.currentTarget).get('motivo') || ''); agir(x.id, x.rejeitada ? 'restaurar' : 'rejeitar', m) }}>
        <span>{x.cliente || 'Sem nome'} · {x.vendedor || '—'} · {x.data.split('-').reverse().join('/')}{x.endereco ? ` · ${x.endereco}` : ''} · <b className={x.conta ? 'text-emerald-700' : 'text-red-700'}>{x.conta ? 'conta' : 'não conta: ' + x.motivoNaoConta}</b>{x.motivoRejeicao ? ` (${x.motivoRejeicao})` : ''}</span>
        <span className="flex items-center gap-2">{!x.rejeitada && <input name="motivo" required placeholder="Motivo da rejeição" maxLength={200} className="min-h-11 rounded border p-2" />}<button className="min-h-11 rounded-lg border px-3 font-semibold">{x.rejeitada ? 'Restaurar' : 'Rejeitar'}</button></span>
      </form>)}</div></>}
  </section>
}

type ItemDiag = { severidade: 'alta' | 'media' | 'info'; titulo: string; evidencia: string; causas: string; acao: string }
function DiagnosticoDiario({ chamar }: { chamar: (u: string, i?: RequestInit) => Promise<any> }) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const [d, setD] = useState<{ data: string; tipo: 'comercial' | 'tecnico'; itens: ItemDiag[]; criado_em: string }[] | null>(null)
  const [aviso, setAviso] = useState('')
  const [rodando, setRodando] = useState(false)
  const carregar = useCallback(async () => { try { setD((await chamar('/api/comercial/metas/diagnostico')).diagnosticos) } catch (e) { setAviso(e instanceof Error ? e.message : 'Falha') } }, [chamar])
  useEffect(() => { carregar() }, [carregar])
  async function gerar() { setRodando(true); try { await chamar('/api/comercial/metas/diagnostico', { method: 'POST' }); setAviso('Diagnóstico gerado agora.'); await carregar() } catch (e) { setAviso(e instanceof Error ? e.message : 'Erro') } finally { setRodando(false) } }
  const cor = { alta: 'border-red-300 bg-red-50', media: 'border-amber-300 bg-amber-50', info: 'border-slate-200 bg-slate-50' }
  return <section className="mb-4 rounded-2xl bg-white p-4 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Diagnóstico diário</h2><button type="button" onClick={gerar} disabled={rodando} className="min-h-11 rounded-lg border px-4 font-semibold disabled:opacity-50">{rodando ? 'Gerando…' : 'Gerar agora'}</button></div>
    <p className="text-sm text-slate-600">Gerado todo dia às 07h (São Paulo) com dados reais: problemas, evidências, possíveis causas e ações recomendadas. Somente leitura; nada é enviado.</p>
    {aviso && <p className="mt-1 text-sm">{aviso}</p>}
    {(d || []).length === 0 && <p className="mt-2 text-sm text-slate-500">Ainda não há diagnóstico. Clique em "Gerar agora".</p>}
    {(d || []).map(x => <div key={x.tipo + x.data} className="mt-3"><h3 className="text-sm font-semibold">{x.tipo === 'comercial' ? 'Comercial' : 'Técnico'} · {x.data.split('-').reverse().join('/')}</h3>
      <div className="mt-1 grid gap-2">{x.itens.map((i, k) => <article key={k} className={`rounded-xl border p-3 text-sm ${cor[i.severidade]}`}><p className="font-semibold">{i.titulo}</p><p>{i.evidencia}</p><p className="text-slate-600">Possíveis causas: {i.causas}</p><p>Ação: {i.acao}</p></article>)}</div></div>)}
  </section>
}
