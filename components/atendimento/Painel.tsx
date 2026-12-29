'use client'
import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import { ExternalLink, Play, X } from 'lucide-react'
import { nomeDePessoa, telefoneLegivel } from '@/lib/whatsappIdentidadeContato'
import { nomeConversa, PRIORIDADES, type ConversaCentral } from '@/lib/atendimentoCentral'
import { api, botao, campo, CENTRAL, diaHora, erroDe, icone, Rosto, WPP, type Agir, type Dados, type Detalhe } from './base'

const Bloco = ({ t, aberto = true, children }: { t: string; aberto?: boolean; children: ReactNode }) => <details open={aberto} className="border-b border-slate-200 px-4"><summary className="cursor-pointer py-3 text-sm font-semibold text-slate-900">{t}</summary><div className="pb-4">{children}</div></details>
export default function Painel({ c, dados, detalhe, agir, recarregar, fechar, avisar }: { c: ConversaCentral; dados: Dados; detalhe: Detalhe | null; agir: Agir; recarregar: () => void; fechar: () => void; avisar: (t: string, erro?: boolean) => void }) {
  const [rodando, setRodando] = useState(''), eq = dados.equipes.find(e => e.id === c.equipe_id), grupo = c.whatsapp_chat_tipo === 'grupo'
  const rotulo = 'mb-3 block text-xs font-semibold text-slate-600', sel = campo + ' mt-1 font-normal'
  const nomeDe = (id: string) => dados.usuarios.find(u => u.id === id)?.nome || 'Usuário'
  // Com equipe escolhida, os membros dela aparecem primeiro.
  const pessoas = [...dados.usuarios].sort((a, b) => Number(!!eq?.membros.includes(b.id)) - Number(!!eq?.membros.includes(a.id)))
  async function macro(id: string, nome: string) {
    setRodando(id)
    try { const r = await api(CENTRAL, { acao: 'macro', conversaId: c.id, macroId: id, fuso: new Date().getTimezoneOffset() }); avisar(r.erro ? `A macro "${nome}" parou depois de ${r.feitas} de ${r.total} ações: ${r.erro}` : `Macro "${nome}" concluída.`, !!r.erro) } catch (e) { avisar(erroDe(e), true) } finally { setRodando(''); recarregar() }
  }
  async function acompanhar() { try { await api(`${WPP}/conversas`, { acao: c.acompanhando ? 'parar_acompanhar' : 'acompanhar', conversaId: c.id }); recarregar() } catch (e) { avisar(erroDe(e), true) } }
  return <aside className="flex h-full w-full flex-col overflow-y-auto border-l border-slate-200 bg-white" aria-label="Detalhes da conversa">
    <div className="flex justify-end px-2 pt-2 xl:hidden"><button type="button" className={icone} onClick={fechar} aria-label="Fechar detalhes"><X size={18} /></button></div>
    <div className="border-b border-slate-200 p-4"><div className="flex items-center gap-3"><Rosto nome={nomeConversa(c)} tamanho={44} /><div className="min-w-0"><p className="font-semibold text-slate-900 [overflow-wrap:anywhere]">{nomeConversa(c)}</p>{!grupo && <p className="text-sm text-slate-600">{telefoneLegivel(c.telefone)}</p>}</div></div>
      <div className="mt-3 flex flex-wrap gap-2">{c.cliente_id ? <Link href={`/clientes/${c.cliente_id}`} className={botao}>Abrir cliente</Link> : !grupo && <Link href={`/clientes/novo?origem=whatsapp&nome=${encodeURIComponent(nomeDePessoa(c.contato_nome))}&whatsapp=${encodeURIComponent(c.telefone)}&conversaId=${c.id}`} className={botao}>Cadastrar cliente</Link>}<Link href={`/whatsapp?conversaId=${c.id}`} className={botao}><ExternalLink size={14} />Abrir na tela antiga</Link></div></div>
    <Bloco t="Ações da conversa">
      <label className={rotulo}>Responsável<select className={sel} value={c.responsavel_id || ''} onChange={e => void agir('atribuir', e.target.value === dados.eu.id ? 'eu' : e.target.value)}><option value="" disabled>Ninguém</option>{pessoas.map(u => <option key={u.id} value={u.id}>{u.nome}{u.id === dados.eu.id ? ' (você)' : eq?.membros.includes(u.id) ? ` (${eq.nome})` : ''}</option>)}</select></label>
      <label className={rotulo}>Equipe<select className={sel} value={c.equipe_id || ''} onChange={e => void agir('equipe', e.target.value || null)}><option value="">Nenhuma</option>{dados.equipes.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></label>
      <label className={rotulo}>Prioridade<select className={sel} value={c.prioridade || ''} onChange={e => void agir('prioridade', e.target.value || null)}><option value="">Nenhuma</option>{Object.entries(PRIORIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <p className="mb-1.5 text-xs font-semibold text-slate-600">Etiquetas</p><div className="flex flex-wrap gap-1.5">{dados.etiquetas.map(e => { const tem = !!c.etiquetas?.includes(e.id); return <button type="button" key={e.id} aria-pressed={tem} onClick={() => void agir(tem ? 'etiqueta_menos' : 'etiqueta_mais', e.id)} className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold ${tem ? 'border-slate-700 bg-slate-700 text-white' : 'border-slate-300 text-slate-700'}`}><span className="h-2.5 w-2.5 rounded-full" style={{ background: e.cor }} />{e.nome}</button> })}{!dados.etiquetas.length && <p className="text-sm text-slate-500">Nenhuma etiqueta criada.</p>}</div>
    </Bloco>
    <Bloco t="Macros">{dados.macros.map(m => <button type="button" key={m.id} disabled={!!rodando} onClick={() => void macro(m.id, m.nome)} className={botao + ' mb-2 w-full !justify-between'}><span className="truncate">{m.nome}</span>{rodando === m.id ? '…' : <Play size={14} className="shrink-0" />}</button>)}{!dados.macros.length && <p className="text-sm text-slate-500">Uma macro faz várias ações com um clique. Crie a primeira em Ajustes.</p>}</Bloco>
    <Bloco t="Quem acompanha" aberto={false}>{detalhe?.acompanhantes.map(id => <p key={id} className="py-1 text-sm text-slate-700">{nomeDe(id)}</p>)}<button type="button" className={botao + ' mt-1 w-full'} onClick={() => void acompanhar()}>{c.acompanhando ? 'Parar de acompanhar' : 'Acompanhar esta conversa'}</button></Bloco>
    <Bloco t="Atendimentos anteriores" aberto={false}>{detalhe?.sessoes.map(s => <p key={s.id} className="border-b border-slate-100 py-2 text-sm text-slate-700 last:border-0">{diaHora(s.queued_at)}{s.closed_at ? ` a ${diaHora(s.closed_at)}` : ' · em aberto'}<span className="block text-xs text-slate-500">{s.responsavel_nome || 'Sem responsável'}</span></p>)}{!detalhe?.sessoes.length && <p className="text-sm text-slate-500">Nenhum atendimento registrado.</p>}</Bloco>
  </aside>
}
