'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Check, ClipboardCheck, Loader2 } from 'lucide-react'
import { DataDoPreco, lerValor } from '@/components/orcamento/PrecosConferencia'
import { usuarioAtual } from '@/lib/auth'
import { supabase } from '@/lib/supabase'
import { chaveVidro, idadeEmDias } from '@/lib/orcamentoPrecoAcessorio'
import { podeValidarPreco } from '@/lib/orcamentoPrecificacao'
import { rotuloVidro } from '@/lib/orcamentoVidro'
import { lerPrazosPreco, salvarPrazoPreco, TIPOS_PRECO, type PrazosPreco, type TipoPreco } from '@/lib/precoAlerta'
import { salvarPrecoKgAluminio } from '@/lib/configuracoesPrecificacao'

type Linha = { id: string; tipo: TipoPreco; nome: string; unidade: string; preco: number; sugerido: number; data: string | null; por: string | null; validado: boolean; provisorios: number; compra?: number; produtoId?: string; vidro?: string }
const money = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const n = (v: unknown) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }

async function paginar(consulta: (de: number, ate: number) => PromiseLike<{ data: any[] | null; error: any }>) {
  const todos: any[] = []
  for (let i = 0; ; i += 1000) {
    const { data, error } = await consulta(i, i + 999)
    if (error) throw error
    todos.push(...(data || []))
    if ((data || []).length < 1000) return todos
  }
}

async function carregarLinhas(): Promise<Linha[]> {
  const { data: { session } } = await supabase.auth.getSession()
  const [kg, produtos, vidrosDb, provisorios, resposta] = await Promise.all([
    supabase.from('configuracoes_precificacao').select('valor,updated_at').eq('chave', 'preco_kg_aluminio').maybeSingle(),
    paginar((de, ate) => supabase.from('produtos').select('id,codigo,nome,unidade,unidade_origem,custo,custo_wvetro_ultimo,custo_wvetro_atualizado_em,custo_atualizado_em,custo_atualizado_por_nome,custo_validado_em,ultima_compra_custo').eq('categoria', 'acessorio').eq('ativo', true).order('id').range(de, ate)),
    supabase.from('catalogo_custos_tecnicos').select('id,chave,descricao,custo_unitario,updated_at,atualizado_por_nome').eq('categoria', 'vidro').eq('ativo', true).not('chave', 'is', null),
    paginar((de, ate) => supabase.from('orcamento_precificacao_componentes').select('id,produto_id,categoria,referencia_custo_dados').eq('excluido', false).contains('referencia_custo_dados', { preco_provisorio: true }).order('id').range(de, ate)),
    fetch('/api/orcamento/wvetro-referencias?so=vidros', { cache: 'no-store', headers: { Authorization: `Bearer ${session?.access_token || ''}` } }).then(r => r.ok ? r.json() : { vidros: [] }).catch(() => ({ vidros: [] })),
  ])
  const contagem = new Map<string, number>()
  for (const p of provisorios) { const k = p.categoria === 'vidro' ? chaveVidro(p.referencia_custo_dados?.vidro) : String(p.produto_id || ''); if (k) contagem.set(k, (contagem.get(k) || 0) + 1) }
  const linhas: Linha[] = []
  linhas.push({ id: 'kg', tipo: 'perfil', nome: 'Alumínio natural', unidade: 'kg', preco: n(kg.data?.valor), sugerido: 0, data: n(kg.data?.valor) > 0 ? kg.data?.updated_at || null : null, por: null, validado: n(kg.data?.valor) > 0, provisorios: 0 })
  for (const p of produtos) {
    const preco = n(p.custo), sugerido = n(p.custo_wvetro_ultimo), usos = contagem.get(p.id) || 0
    // Acessório nunca usado e sem nenhum preço não precisa de conferência.
    if (!preco && !sugerido && !usos) continue
    linhas.push({ id: p.id, tipo: 'acessorio', nome: p.nome, unidade: p.unidade_origem || p.unidade || 'UN', preco, sugerido, data: p.custo_atualizado_em || (sugerido && (!preco || preco === sugerido) ? p.custo_wvetro_atualizado_em : null), por: p.custo_atualizado_por_nome, validado: preco > 0 && !!p.custo_validado_em, provisorios: usos, compra: n(p.ultima_compra_custo), produtoId: p.id })
  }
  const tabela = new Map((vidrosDb.data || []).map(v => [chaveVidro(v.chave), v])), vistos = new Set<string>()
  for (const v of [...(resposta.vidros || []), ...(vidrosDb.data || []).map(x => ({ nome: x.descricao, sugerido: 0, em: null }))] as Array<{ nome: string; sugerido: number; em: string | null }>) {
    const k = chaveVidro(v.nome), t = tabela.get(k)
    if (!k || vistos.has(k)) continue
    vistos.add(k)
    linhas.push({ id: `vidro:${k}`, tipo: 'vidro', nome: rotuloVidro(v.nome), unidade: 'm²', preco: n(t?.custo_unitario), sugerido: v.sugerido, data: t?.updated_at || v.em, por: t?.atualizado_por_nome || null, validado: n(t?.custo_unitario) > 0, provisorios: contagem.get(k) || 0, vidro: v.nome })
  }
  return linhas
}

export default function ConferenciaPrecosPage() {
  const [carregando, setCarregando] = useState(true), [linhas, setLinhas] = useState<Linha[]>([]), [podeValidar, setPodeValidar] = useState(false), [master, setMaster] = useState(false)
  const [prazos, setPrazos] = useState<PrazosPreco>({ perfil: 90, acessorio: 90, vidro: 90 }), [aba, setAba] = useState<TipoPreco>('acessorio')
  const [todos, setTodos] = useState(false), [busca, setBusca] = useState(''), [limite, setLimite] = useState(40), [valores, setValores] = useState<Record<string, string>>({}), [ocupado, setOcupado] = useState(''), [erro, setErro] = useState('')

  useEffect(() => { void (async () => {
    try {
      const [me, pode, p, l] = await Promise.all([usuarioAtual(), podeValidarPreco(), lerPrazosPreco(), carregarLinhas()])
      setMaster(me?.role === 'master'); setPodeValidar(pode); setPrazos(p); setLinhas(l)
    } catch { setErro('Não foi possível carregar os preços. Atualize a página.') }
    setCarregando(false)
  })() }, [])

  const falta = (l: Linha) => { const i = idadeEmDias(l.data); return !l.validado || l.provisorios > 0 || (i !== null && i > prazos[l.tipo]) }
  const contagem = useMemo(() => Object.fromEntries(TIPOS_PRECO.map(t => [t.id, linhas.filter(l => l.tipo === t.id && falta(l)).length])), [linhas, prazos]) // eslint-disable-line react-hooks/exhaustive-deps
  const visiveis = linhas.filter(l => l.tipo === aba && (todos || falta(l)) && chaveVidro(l.nome).includes(chaveVidro(busca))).sort((a, b) => b.provisorios - a.provisorios || a.nome.localeCompare(b.nome))

  async function salvar(l: Linha, preco: number) {
    if (preco <= 0) { setErro('Informe um valor maior que zero.'); return }
    setOcupado(l.id); setErro('')
    const { error } = l.tipo === 'perfil' ? await salvarPrecoKgAluminio(preco)
      : await supabase.rpc('validar_precos_v1', { p_itens: [l.vidro ? { vidro_chave: chaveVidro(l.vidro), vidro_nome: l.vidro, custo: preco } : { produto_id: l.produtoId, custo: preco }] })
    setOcupado('')
    if (error) { setErro(error.message); return }
    setLinhas(prev => prev.map(x => x.id === l.id ? { ...x, preco, data: new Date().toISOString(), validado: true, provisorios: 0 } : x))
    setValores(prev => ({ ...prev, [l.id]: '' }))
  }
  async function mudarPrazo(tipo: TipoPreco, dias: number) {
    if (!(dias >= 1 && dias <= 730) || dias === prazos[tipo]) return
    const { error } = await salvarPrazoPreco(tipo, Math.round(dias))
    if (error) setErro('Não foi possível salvar o prazo.'); else setPrazos(prev => ({ ...prev, [tipo]: Math.round(dias) }))
  }

  return <main className="min-h-screen bg-slate-50 p-4 md:p-7"><div className="mx-auto max-w-4xl space-y-4">
    <header className="flex items-start gap-3"><Link href="/cadastro/produtos" aria-label="Voltar aos produtos" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border bg-white"><ArrowLeft size={18} /></Link><div><h1 className="flex items-center gap-2 text-xl font-bold text-slate-900"><ClipboardCheck size={20} className="text-emerald-700" /> Conferência de preços</h1><p className="text-sm text-slate-600">O que está sem validar, vencido ou com valor provisório em algum orçamento.</p></div></header>
    {erro && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
    {carregando ? <p className="grid place-items-center py-16 text-slate-500"><Loader2 className="animate-spin" /></p> : <>
      <div className="grid grid-cols-3 gap-2">{TIPOS_PRECO.map(t => <button key={t.id} type="button" onClick={() => { setAba(t.id); setLimite(40) }} className={`min-h-14 rounded-xl border px-2 py-2 text-sm font-semibold ${aba === t.id ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'bg-white text-slate-700'}`}>{t.label}<span className={`block text-xs font-normal ${contagem[t.id] ? 'mx-auto w-fit rounded bg-red-100 px-1.5 text-red-800' : 'text-slate-600'}`}>{contagem[t.id] ? `${contagem[t.id]} para conferir` : 'Em dia'}</span></button>)}</div>
      <section className="flex flex-col gap-3 rounded-2xl border bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2 text-sm text-slate-700">Avisar depois de <input key={`${aba}-${prazos[aba]}`} type="number" inputMode="numeric" min={1} max={730} disabled={!master} defaultValue={prazos[aba]} onBlur={e => void mudarPrazo(aba, Number(e.target.value))} className="w-20 rounded-lg border border-slate-300 px-2 py-2 text-base disabled:bg-slate-100" /> dias</label>
        <label className="flex min-h-10 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={todos} onChange={e => setTodos(e.target.checked)} className="h-4 w-4" /> Mostrar todos</label>
      </section>
      {aba !== 'perfil' && <input value={busca} onChange={e => { setBusca(e.target.value); setLimite(40) }} placeholder={aba === 'vidro' ? 'Buscar vidro' : 'Buscar acessório'} aria-label="Buscar" className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base" />}
      {aba === 'perfil' && <p className="text-sm text-slate-600">O adicional de cada cor fica em <Link href="/cadastro/materiais" className="font-semibold text-blue-700 underline">Materiais</Link>.</p>}
      <ul className="divide-y rounded-2xl border bg-white">{visiveis.slice(0, limite).map(l => {
        const digitado = lerValor(valores[l.id] || ''), base = l.preco || l.sugerido, pode = l.tipo === 'perfil' ? master : podeValidar
        return <li key={l.id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
          <div className="min-w-0"><p className="font-semibold text-slate-900">{l.nome}</p>
            <p className="text-sm text-slate-700">{l.preco > 0 ? <>Preço <b>{money(l.preco)}</b> por {l.unidade}</> : 'Sem preço na tabela'}{l.sugerido > 0 && <span className="text-slate-600"> · sugerido W.Vetro {money(l.sugerido)}</span>}{!!l.compra && <span className="text-slate-600"> · última compra {money(l.compra)}</span>}</p>
            <p className="text-xs"><DataDoPreco data={l.data} por={l.por} dias={prazos[l.tipo]} />{!l.validado && <span className="ml-2 inline-block rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900">A validar</span>}{l.provisorios > 0 && <span className="ml-2 inline-block rounded bg-violet-100 px-1.5 py-0.5 font-semibold text-violet-800">Provisório em {l.provisorios} orçamento(s)</span>}</p></div>
          {pode && <div className="flex flex-wrap gap-2">
            <input inputMode="decimal" value={valores[l.id] || ''} onChange={e => setValores(prev => ({ ...prev, [l.id]: e.target.value }))} placeholder="Novo preço" aria-label={`Novo preço de ${l.nome}`} className="w-32 flex-1 rounded-xl border border-slate-300 px-3 py-2.5 text-base md:flex-none" />
            {digitado > 0 ? <button type="button" disabled={!!ocupado} onClick={() => void salvar(l, digitado)} className="min-h-11 rounded-xl bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50">Atualizar</button>
              : base > 0 && <button type="button" disabled={!!ocupado} onClick={() => void salvar(l, Math.round(base * 100) / 100)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white disabled:opacity-50">{ocupado === l.id ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {l.preco <= 0 ? 'Usar sugerido' : l.validado ? 'Mesmo valor' : 'Validar'}</button>}
          </div>}
        </li>
      })}{visiveis.length === 0 && <li className="p-8 text-center text-sm text-slate-600">{busca ? 'Nada encontrado.' : 'Tudo em dia por aqui.'}</li>}</ul>
      {visiveis.length > limite && <button type="button" onClick={() => setLimite(limite + 40)} className="min-h-11 w-full rounded-xl border bg-white text-sm font-semibold">Mostrar mais ({visiveis.length - limite})</button>}
    </>}
  </div></main>
}
