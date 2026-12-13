'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { usuarioAtual } from '@/lib/auth'
import { temAcessoTotal } from '@/lib/perfilAcesso'

// Histórico de alterações por setor: quem criou, alterou ou excluiu, com o perfil (Master / Acesso total / Funcionário).
// Somente leitura. O banco só libera a consulta para Master e Acesso total da empresa (RLS).
type Registro = {
  id: string
  criado_em: string
  usuario_id: string | null
  usuario_nome: string | null
  perfil: string
  setor: string
  tabela: string
  registro_id: string | null
  acao: 'criou' | 'alterou' | 'excluiu'
  campos_alterados: string[] | null
  antes: Record<string, unknown> | null
  depois: Record<string, unknown> | null
}

const PERFIS: Record<string, string> = { master: 'Master', acesso_total: 'Acesso total', funcionario: 'Funcionário', servidor: 'Sistema/servidor', desconhecido: 'Desconhecido' }
const ACOES: Record<string, string> = { criou: 'Criou', alterou: 'Alterou', excluiu: 'Excluiu' }
const COR_ACAO: Record<string, string> = { criou: 'bg-emerald-100 text-emerald-800', alterou: 'bg-amber-100 text-amber-800', excluiu: 'bg-red-100 text-red-800' }
const LIMITE = 100

function valor(v: unknown) {
  if (v === null || v === undefined) return '—'
  const s = typeof v === 'string' ? v : JSON.stringify(v)
  return s.length > 160 ? s.slice(0, 160) + '…' : s
}

export default function HistoricoPage() {
  const [permitido, setPermitido] = useState<boolean | null>(null)
  const [itens, setItens] = useState<Registro[]>([])
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')
  const [fim, setFim] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null)
  const [setor, setSetor] = useState('')
  const [perfil, setPerfil] = useState('')
  const [acao, setAcao] = useState('')
  const [de, setDe] = useState('')
  const [ate, setAte] = useState('')
  const [busca, setBusca] = useState('')
  const [setores, setSetores] = useState<string[]>([])

  useEffect(() => {
    usuarioAtual().then(u => setPermitido(temAcessoTotal(u?.role))).catch(() => setPermitido(false))
  }, [])

  const buscar = useCallback(async (inicio: number, anexar: boolean) => {
    setCarregando(true); setErro('')
    let q = supabase.from('atlas_auditoria').select('*').order('criado_em', { ascending: false }).range(inicio, inicio + LIMITE - 1)
    if (setor) q = q.eq('setor', setor)
    if (perfil) q = q.eq('perfil', perfil)
    if (acao) q = q.eq('acao', acao)
    if (de) q = q.gte('criado_em', new Date(de + 'T00:00:00-03:00').toISOString())
    if (ate) q = q.lte('criado_em', new Date(ate + 'T23:59:59-03:00').toISOString())
    const { data, error } = await q
    setCarregando(false)
    if (error) { setErro('Não foi possível carregar o histórico.'); return }
    const lista = (data || []) as Registro[]
    setFim(lista.length < LIMITE)
    setItens(prev => anexar ? [...prev, ...lista] : lista)
  }, [setor, perfil, acao, de, ate])

  useEffect(() => { if (permitido) void buscar(0, false) }, [permitido, buscar])
  useEffect(() => {
    if (!permitido) return
    supabase.from('atlas_auditoria').select('setor').order('criado_em', { ascending: false }).limit(1000)
      .then(({ data }) => setSetores(Array.from(new Set((data || []).map((r: { setor: string }) => r.setor))).sort()))
  }, [permitido])

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase()
    if (!t) return itens
    return itens.filter(i => [i.usuario_nome, i.tabela, i.registro_id, i.setor].some(v => (v || '').toLowerCase().includes(t)))
  }, [itens, busca])

  if (permitido === null) return <main className="p-4 text-sm text-slate-500">Carregando…</main>
  if (!permitido) return <main className="p-4"><div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">O histórico de alterações é visível apenas para Master e Acesso total.</div></main>

  const campo = 'w-full min-w-0 rounded-xl border border-slate-300 bg-white p-3 text-sm'
  return (
    <main className="mx-auto w-full max-w-5xl overflow-x-hidden p-3 sm:p-6">
      <h1 className="text-xl font-semibold text-slate-900">Histórico de alterações</h1>
      <p className="mt-1 text-sm text-slate-600">Quem criou, alterou ou excluiu, em cada setor. Somente leitura: ninguém edita ou apaga este histórico. Vale a partir de 13/12/2026.</p>

      <section className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <select className={campo} value={setor} onChange={e => setSetor(e.target.value)} aria-label="Setor">
          <option value="">Todos os setores</option>{setores.map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className={campo} value={perfil} onChange={e => setPerfil(e.target.value)} aria-label="Perfil">
          <option value="">Todos os perfis</option>{Object.entries(PERFIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className={campo} value={acao} onChange={e => setAcao(e.target.value)} aria-label="Ação">
          <option value="">Todas as ações</option>{Object.entries(ACOES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <label className="text-xs text-slate-600">De<input type="date" className={campo} value={de} onChange={e => setDe(e.target.value)} /></label>
        <label className="text-xs text-slate-600">Até<input type="date" className={campo} value={ate} onChange={e => setAte(e.target.value)} /></label>
        <label className="text-xs text-slate-600">Buscar nesta lista<input className={campo} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Usuário, tabela ou código" /></label>
      </section>

      {erro && <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{erro}</p>}
      <ul className="mt-4 space-y-2">
        {visiveis.map(i => (
          <li key={i.id} className="rounded-2xl border border-slate-200 bg-white p-3">
            <button type="button" className="flex w-full min-h-[44px] flex-col gap-1 text-left" onClick={() => setAberto(aberto === i.id ? null : i.id)}>
              <span className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${COR_ACAO[i.acao]}`}>{ACOES[i.acao]}</span>
                <span className="text-sm font-semibold text-slate-900">{i.setor}</span>
                <span className="text-xs text-slate-500">{i.tabela}{i.registro_id ? ` · ${i.registro_id.slice(0, 8)}` : ''}</span>
              </span>
              <span className="text-xs text-slate-600">
                {i.usuario_nome || 'Sistema'} · {PERFIS[i.perfil] || i.perfil} · {new Date(i.criado_em).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
                {i.campos_alterados?.length ? ` · ${i.campos_alterados.join(', ')}` : ''}
              </span>
            </button>
            {aberto === i.id && (
              <div className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                {[['Antes', i.antes], ['Depois', i.depois]].map(([t, o]) => (
                  <div key={String(t)} className="min-w-0 rounded-xl bg-slate-50 p-2">
                    <p className="mb-1 font-semibold text-slate-700">{String(t)}</p>
                    {o ? Object.entries(o as Record<string, unknown>).map(([k, v]) => <p key={k} className="break-words"><span className="text-slate-500">{k}:</span> {valor(v)}</p>) : <p className="text-slate-400">—</p>}
                  </div>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
      {!carregando && visiveis.length === 0 && !erro && <p className="mt-6 text-center text-sm text-slate-500">Nenhuma alteração registrada para esse filtro.</p>}
      {carregando && <p className="mt-4 text-center text-sm text-slate-500">Carregando…</p>}
      {!fim && !carregando && itens.length > 0 && (
        <button type="button" className="mt-4 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white p-3 text-sm font-medium text-slate-800" onClick={() => void buscar(itens.length, true)}>Carregar mais</button>
      )}
    </main>
  )
}
