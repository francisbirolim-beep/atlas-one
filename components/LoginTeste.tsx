'use client'
// Login de teste em Configurações › Usuários: campos ao criar e controle do prazo depois.
import { useState } from 'react'
import { AlertTriangle, Hourglass, Loader2 } from 'lucide-react'
import { fetchTeste } from '@/lib/testeLoginApi'
import { APPS_TESTE, NOME_APP, situacaoTeste, textoRestante, type AppTeste, type Teste } from '@/lib/testeLogin'

export type NovoTeste = { quantidade: string; unidade: 'horas' | 'dias'; apps: AppTeste[]; ciente: boolean }
export const NOVO_TESTE: NovoTeste = { quantidade: '1', unidade: 'dias', apps: [], ciente: false }
export type TesteLinha = Teste & { usuario_id: string }

const ATALHOS: [string, string, 'horas' | 'dias'][] = [['3 horas', '3', 'horas'], ['1 dia', '1', 'dias'], ['7 dias', '7', 'dias']]

function Prazo({ valor, mudar }: { valor: Pick<NovoTeste, 'quantidade' | 'unidade'>; mudar: (v: Pick<NovoTeste, 'quantidade' | 'unidade'>) => void }) {
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2">{ATALHOS.map(([nome, quantidade, unidade]) => {
      const ativo = valor.quantidade === quantidade && valor.unidade === unidade
      return <button key={nome} type="button" aria-pressed={ativo} onClick={() => mudar({ quantidade, unidade })} className={`min-h-11 rounded-xl border px-4 text-sm font-semibold ${ativo ? 'border-brand-navy bg-brand-navy text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{nome}</button>
    })}</div>
    <div className="flex gap-2">
      <input aria-label="Tempo de teste" type="number" inputMode="numeric" min={1} value={valor.quantidade} onChange={e => mudar({ ...valor, quantidade: e.target.value })} className="w-24 rounded-xl border border-slate-300 p-3 text-sm" />
      <select aria-label="Horas ou dias" value={valor.unidade} onChange={e => mudar({ ...valor, unidade: e.target.value as 'horas' | 'dias' })} className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white p-3 text-sm"><option value="horas">horas</option><option value="dias">dias</option></select>
    </div>
  </div>
}

export function CamposTeste({ valor, mudar }: { valor: NovoTeste; mudar: (v: NovoTeste) => void }) {
  const alternar = (a: AppTeste) => mudar({ ...valor, ciente: false, apps: valor.apps.includes(a) ? valor.apps.filter(x => x !== a) : [...valor.apps, a] })
  return <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
    <div><p className="mb-2 text-xs font-semibold text-amber-900">Por quanto tempo</p><Prazo valor={valor} mudar={p => mudar({ ...valor, ...p })} /></div>
    <fieldset><legend className="mb-2 text-xs font-semibold text-amber-900">O que essa pessoa vai usar</legend>
      <div className="space-y-2">{APPS_TESTE.map(a => <label key={a} className="flex min-h-11 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800"><input type="checkbox" className="h-5 w-5" checked={valor.apps.includes(a)} onChange={() => alternar(a)} />{NOME_APP[a]}</label>)}</div>
    </fieldset>
    {valor.apps.includes('ponto') && <p className="text-xs text-amber-900">Para bater ponto, ligue este login a um colaborador em Ponto › Equipe depois de criar.</p>}
    {valor.apps.includes('chat') && <p className="text-xs text-amber-900">No chat, a pessoa vê a lista da sua equipe, com e-mail e telefone. Não abre conversas de clientes.</p>}
    {valor.apps.includes('sistema') && <p className="flex gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-xs font-semibold text-red-800"><AlertTriangle size={16} className="shrink-0" aria-hidden="true" />O Atlas Sistema usa os dados reais desta empresa. Quem recebe este acesso pode chegar a clientes, obras e valores. Não use com alguém de fora.</p>}
    {valor.apps.some(a => a !== 'ponto') && <label className="flex min-h-11 items-center gap-3 text-xs font-semibold text-amber-900"><input type="checkbox" className="h-5 w-5 shrink-0" checked={valor.ciente} onChange={e => mudar({ ...valor, ciente: e.target.checked })} />Entendi que ela verá dados reais desta empresa.</label>}
  </div>
}

export function SeloTeste({ teste }: { teste?: TesteLinha }) {
  if (!teste) return null
  const ativo = situacaoTeste(teste) === 'ativo'
  return <span className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ativo ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-800'}`}><Hourglass size={11} aria-hidden="true" />{ativo ? `Teste: faltam ${textoRestante(teste.expira_em)}` : 'Teste encerrado'}</span>
}

export function GestaoTeste({ teste, nome, aoMudar }: { teste: TesteLinha; nome: string; aoMudar: () => Promise<void> }) {
  const [prazo, setPrazo] = useState<Pick<NovoTeste, 'quantidade' | 'unidade'>>({ quantidade: '1', unidade: 'dias' })
  const [confirmar, setConfirmar] = useState<'encerrar' | 'definitivo' | null>(null)
  const [ocupado, setOcupado] = useState(false), [msg, setMsg] = useState('')
  const ativo = situacaoTeste(teste) === 'ativo'
  async function agir(acao: 'prorrogar' | 'encerrar' | 'definitivo') {
    setOcupado(true); setMsg('')
    try {
      await fetchTeste({ usuarioId: teste.usuario_id, acao, ...(acao === 'prorrogar' ? { quantidade: Number(prazo.quantidade), unidade: prazo.unidade } : {}) })
      setMsg(acao === 'prorrogar' ? 'Prazo atualizado.' : acao === 'encerrar' ? 'Teste encerrado. O acesso já parou.' : 'Agora é um usuário definitivo.')
      setConfirmar(null)
      await aoMudar()
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Não foi possível salvar.') }
    setOcupado(false)
  }
  const botao = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold disabled:opacity-50'
  return <section className="rounded-2xl border border-amber-200 bg-white p-5">
    <h2 className="flex items-center gap-2 font-semibold text-slate-900"><Hourglass size={18} className="text-amber-600" />Login de teste</h2>
    <p className="mt-1 text-sm text-slate-600">{ativo ? <>Vale até <b>{new Date(teste.expira_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</b> (faltam {textoRestante(teste.expira_em)}).</> : 'Encerrado: esta pessoa não consegue mais usar o Atlas.'}</p>
    <p className="mt-1 text-xs text-slate-500">Usa: {teste.apps.map(a => NOME_APP[a]).join(', ')}.</p>
    <div className="mt-4 space-y-3"><p className="text-xs font-semibold text-slate-700">{ativo ? 'Prorrogar por mais' : 'Liberar de novo por'}</p><Prazo valor={prazo} mudar={setPrazo} />
      <button type="button" disabled={ocupado} onClick={() => void agir('prorrogar')} className={botao + ' w-full bg-brand-navy text-white'}>{ocupado && <Loader2 size={16} className="animate-spin" />}{ativo ? 'Prorrogar' : 'Liberar de novo'}</button>
      {confirmar
        ? <div className="space-y-2 rounded-xl border border-slate-300 bg-slate-50 p-3 text-sm text-slate-800"><p>{confirmar === 'encerrar' ? `Encerrar o teste de ${nome} agora? O acesso para na hora e nada é apagado.` : `Tornar ${nome} um usuário definitivo? O prazo deixa de valer e as permissões passam a ser as marcadas abaixo.`}</p><div className="flex gap-2"><button type="button" disabled={ocupado} onClick={() => void agir(confirmar)} className={botao + ' flex-1 bg-brand-navy text-white'}>Confirmar</button><button type="button" onClick={() => setConfirmar(null)} className={botao + ' flex-1 border border-slate-300 bg-white text-slate-700'}>Voltar</button></div></div>
        : <div className="grid gap-2 sm:grid-cols-2">{ativo && <button type="button" onClick={() => setConfirmar('encerrar')} className={botao + ' border border-red-300 text-red-700'}>Encerrar agora</button>}<button type="button" onClick={() => setConfirmar('definitivo')} className={botao + ' border border-slate-300 text-slate-700'}>Tornar definitivo</button></div>}
      {msg && <p role="status" className="text-sm text-slate-700">{msg}</p>}
    </div>
  </section>
}
