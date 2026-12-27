'use client'
// Configurações › Testes: marca o login de teste, mostra o que ele gravou no sistema real e desfaz tudo.
import { useCallback, useEffect, useState } from 'react'
import { Loader2, RotateCcw } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import { nomeTabela } from '@/lib/modoTeste'

type Previa = { tabelas: { tabela: string; criados: number; alterados: number; excluidos: number }[]; outros: { tabela: string; apagar: number; presos: number }[] }
type Dados = { usuarios: { id: string; nome: string }[]; marcados: string[]; sessoes: { id: string; usuario_id: string; iniciada_em: string; previa: Previa | null }[] }
type Resultado = { desfeitos: number; outros: number; conflitos: { tabela: string; campo?: string }[]; arquivosComFalha: number }

async function api(corpo?: unknown) {
  const t = await tokenAtual(); if (!t) throw new Error('Sessão expirada. Entre de novo.')
  const r = await fetch('/api/testes/modo', { method: corpo ? 'POST' : 'GET', cache: 'no-store', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Não foi possível concluir.')
  return j
}
const botao = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold disabled:opacity-50'

export default function ModoTestePainel() {
  const [d, setD] = useState<Dados | null>(null)
  const [escolhido, setEscolhido] = useState('')
  const [confirmar, setConfirmar] = useState('')
  const [incluir, setIncluir] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState<Resultado | null>(null)
  const carregar = useCallback(async () => { try { setD(await api()) } catch (e: any) { setErro(e.message) } }, [])
  useEffect(() => { void carregar() }, [carregar])

  async function agir(corpo: Record<string, unknown>) {
    setOcupado(true); setErro(''); setFeito(null)
    try { const r = await api(corpo); if (corpo.acao === 'reverter') setFeito(r); setConfirmar(''); setIncluir(false); setEscolhido('') } catch (e: any) { setErro(e.message) }
    await carregar(); setOcupado(false)
  }
  const nome = (id: string) => d?.usuarios.find(u => u.id === id)?.nome || 'Login de teste'

  return (
    <section className="space-y-4 rounded-xl border bg-white p-4">
      <div>
        <h2 className="font-bold text-slate-900">Teste no sistema real, com reversão</h2>
        <p className="text-sm text-slate-600">Entre no Atlas com o login de teste e faça o fluxo de verdade. Até reverter, os lançamentos aparecem no caixa e no DRE. Ao reverter, tudo que esse login gravou é desfeito. WhatsApp e avisos no celular não saem.</p>
      </div>
      {!d && !erro && <p className="text-sm text-slate-500">Carregando...</p>}
      {d?.marcados.map(id => {
        const s = d.sessoes.find(x => x.usuario_id === id), p = s?.previa, outros = p?.outros || [], presos = outros.some(o => o.presos > 0)
        return <div key={id} className="space-y-3 border-t pt-4">
          <p className="font-semibold text-slate-900">{nome(id)}</p>
          {!s && <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"><p>Nada gravado ainda.</p><button type="button" disabled={ocupado} onClick={() => void agir({ acao: 'desmarcar', id })} className={botao + ' border border-slate-300 text-slate-800'}>Tirar do modo teste</button></div>}
          {s && <>
            <p className="text-sm text-slate-600">Teste aberto desde {new Date(s.iniciada_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}.</p>
            {!p && <p className="text-sm text-amber-900">Não foi possível montar a lista do que foi gravado. Atualize a página antes de reverter.</p>}
            {p && <details className="text-sm"><summary className="cursor-pointer font-semibold text-slate-700">O que será desfeito ({p.tabelas.reduce((n, t) => n + t.criados + t.alterados + t.excluidos, 0)} registros)</summary>
              <ul className="mt-2 space-y-1 text-slate-700">{p.tabelas.map(t => <li key={t.tabela} className="break-words">{nomeTabela(t.tabela)}: {[t.criados && `${t.criados} criado(s)`, t.alterados && `${t.alterados} alterado(s)`, t.excluidos && `${t.excluidos} excluído(s)`].filter(Boolean).join(', ')}</li>)}</ul></details>}
            {outros.length > 0 && <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-semibold">Outras pessoas gravaram em cima do teste:</p>
              <ul className="mt-1">{outros.map(o => <li key={o.tabela}>{nomeTabela(o.tabela)}: {o.apagar + o.presos}{o.presos > 0 && ' (registro de verdade ligado ao teste; desligue antes de reverter)'}</li>)}</ul>
              {!presos && <label className="mt-2 flex min-h-[44px] items-center gap-2 font-semibold"><input type="checkbox" checked={incluir} onChange={e => setIncluir(e.target.checked)} className="h-5 w-5" />Apagar também esses registros</label>}
            </div>}
            {confirmar === s.id
              ? <div className="flex flex-wrap items-center gap-2"><p className="w-full text-sm text-slate-800">Reverter o teste de {nome(id)}? Tudo que ele gravou será desfeito.</p>
                <button type="button" disabled={ocupado} onClick={() => void agir({ acao: 'reverter', id: s.id, incluirOutros: incluir })} className={botao + ' bg-red-700 text-white'}>{ocupado ? <Loader2 size={18} className="animate-spin" /> : <RotateCcw size={18} />}{ocupado ? 'Revertendo...' : 'Reverter o teste'}</button>
                <button type="button" disabled={ocupado} onClick={() => setConfirmar('')} className={botao + ' border border-slate-300 text-slate-800'}>Voltar</button></div>
              : <button type="button" disabled={ocupado || !p || presos || (outros.length > 0 && !incluir)} onClick={() => setConfirmar(s.id)} className={botao + ' bg-slate-900 text-white'}><RotateCcw size={18} />Reverter tudo</button>}
          </>}
        </div>
      })}
      {d && <div className="flex flex-wrap items-end gap-3 border-t pt-4">
        <label className="min-w-0 flex-1 text-sm font-semibold text-slate-700">Usar este login para testes
          <select value={escolhido} onChange={e => setEscolhido(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-base text-slate-900"><option value="">Escolha</option>{d.usuarios.filter(u => !d.marcados.includes(u.id)).map(u => <option key={u.id} value={u.id}>{u.nome}</option>)}</select></label>
        <button type="button" disabled={ocupado || !escolhido} onClick={() => void agir({ acao: 'marcar', id: escolhido })} className={botao + ' bg-slate-900 text-white'}>Marcar como teste</button>
        <p className="w-full text-sm text-slate-600">Nunca marque o login de quem trabalha de verdade: tudo que a pessoa fizer será desfeito na reversão.</p>
      </div>}
      {erro && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      {feito && <div role="status" className="rounded-lg border border-green-300 bg-green-50 p-3 text-sm text-green-900">
        <p className="font-semibold">Teste revertido. {feito.desfeitos + feito.outros} alterações desfeitas.</p>
        {feito.conflitos.length > 0 && <><p className="mt-1">Alguém mudou estes dados depois do teste, então ficou o valor atual. Confira:</p><ul>{feito.conflitos.map((c, i) => <li key={i}>{nomeTabela(c.tabela)}{c.campo && `, campo ${c.campo.replace(/_/g, ' ')}`}</li>)}</ul></>}
        {feito.arquivosComFalha > 0 && <p className="mt-1">{feito.arquivosComFalha} arquivo(s) do teste não puderam ser apagados.</p>}
      </div>}
    </section>
  )
}
