'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowUpRight, Building2, CircleDollarSign, ClipboardCheck, Cog, Factory, Hammer } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { tokenAtual } from '@/lib/auth'
import type { DashboardId } from '@/lib/homeUsuario'

type Props = { dashboard: DashboardId }
type Dados = { obras: number; medicoes: number; producao: number; receber: number; vencido: number; contasAbertas: number; etapasProducao: { nome:string; total:number }[]; etapasEngenharia: { nome:string; total:number }[]; etapasInstalacao: { nome:string; total:number }[] }

export default function HomeSectorOverview({ dashboard }: Props) {
  const [dados, setDados] = useState<Dados>({ obras: 0, medicoes: 0, producao: 0, receber: 0, vencido: 0, contasAbertas: 0, etapasProducao: [], etapasEngenharia: [], etapasInstalacao: [] })
  const [carregando, setCarregando] = useState(true)
  const [podeVerReceber, setPodeVerReceber] = useState(false)

  useEffect(() => {
    let ativo = true
    Promise.all([
      supabase.from('obras').select('id,status'),
      supabase.from('medicoes_finais').select('id,status_operacional'),
      supabase.from('producao_itens').select('id,coluna_id'),
      // Valores a receber só chegam a quem pode consultar Contas a Receber (conferido no servidor).
      (async()=>{try{const token=await tokenAtual();if(!token)return null;const r=await fetch('/api/financeiro/saldo-obras',{headers:{Authorization:'Bearer '+token},cache:'no-store'});if(!r.ok)return null;const j=await r.json();return j.permitido?j:null}catch{return null}})(),
      supabase.from('producao_colunas').select('id,nome,ordem').order('ordem',{ascending:true}),
      supabase.from('setor_kanban_colunas').select('id,nome,ordem').eq('setor_id','engenharia-projeto').order('ordem',{ascending:true}),
      supabase.from('setor_kanban_itens').select('id,coluna_id').eq('setor_id','engenharia-projeto'),
      supabase.from('setor_kanban_colunas').select('id,nome,ordem').eq('setor_id','instalacao').order('ordem',{ascending:true}),
      supabase.from('setor_kanban_itens').select('id,coluna_id').eq('setor_id','instalacao'),
    ]).then(([obras, medicoes, producao, contas, colunas, colunasEng, itensEng, colunasInst, itensInst]) => {
      if (!ativo) return
      const statusObra = dashboard === 'engenharia' ? 'engenharia' : dashboard === 'producao' ? 'producao' : dashboard === 'instalacao' ? 'instalacao' : ''
      const receber = contas?.receber || 0
      const vencido = contas?.vencido || 0
      const abertas = { length: contas?.abertas || 0 }
      setPodeVerReceber(!!contas)
      setDados({
        obras: statusObra ? (obras.data || []).filter(o => o.status === statusObra).length : (obras.data || []).length,
        medicoes: (medicoes.data || []).filter(m => m.status_operacional !== 'aprovado').length,
        producao: (producao.data || []).length,
        receber,
        vencido,
        contasAbertas: abertas.length,
        etapasProducao: (colunas.data || []).map(coluna => ({ nome: coluna.nome, total: (producao.data || []).filter(item => item.coluna_id === coluna.id).length })),
        etapasEngenharia: (colunasEng.data || []).map(coluna => ({ nome: coluna.nome, total: (itensEng.data || []).filter(item => item.coluna_id === coluna.id).length })),
        etapasInstalacao: (colunasInst.data || []).map(coluna => ({ nome: coluna.nome, total: (itensInst.data || []).filter(item => item.coluna_id === coluna.id).length })),
      })
      setCarregando(false)
    })
    return () => { ativo = false }
  }, [dashboard])

  const moeda = (v:number) => v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
  const base = dashboard === 'engenharia'
    ? [
        { label:'Obras na engenharia', value:dados.obras, href:'/obras?status=engenharia', icon:Cog },
        { label:'Medições pendentes', value:dados.medicoes, href:'/producao/medicao-final', icon:ClipboardCheck },
      ]
    : dashboard === 'producao'
      ? [
          { label:'Obras em produção', value:dados.obras, href:'/obras?status=producao', icon:Factory },
          { label:'Itens no quadro', value:dados.producao, href:'/producao', icon:Building2 },
        ]
      : dashboard === 'instalacao'
        ? [
            { label:'Obras em instalação', value:dados.obras, href:'/obras?status=instalacao', icon:Hammer },
            { label:'Medições pendentes', value:dados.medicoes, href:'/producao/medicao-final', icon:ClipboardCheck },
          ]
        : [
            ...(podeVerReceber ? [
              { label:'A receber', value:moeda(dados.receber), href:'/obras', icon:CircleDollarSign },
              { label:'Vencido', value:moeda(dados.vencido), href:'/obras', icon:CircleDollarSign },
              { label:'Contas em aberto', value:dados.contasAbertas, href:'/obras', icon:Building2 },
            ] : []),
            { label:'Obras acompanhadas', value:dados.obras, href:'/obras', icon:Building2 },
          ]

  return <section className="mx-auto w-full max-w-7xl px-4 pt-4 md:px-6"><div className="grid gap-3 sm:grid-cols-2">{base.map(card => { const Icon=card.icon; return <Link key={card.label} href={card.href} className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:shadow-md"><div className="flex items-center justify-between"><span className="rounded-xl bg-slate-100 p-2 text-slate-700"><Icon size={18}/></span><ArrowUpRight size={15} className="text-slate-300"/></div><p className="mt-3 text-xs font-medium text-slate-500">{card.label}</p><p className="mt-1 text-2xl font-bold text-slate-900">{carregando ? '—' : card.value}</p></Link>})}</div>{dashboard === 'instalacao' && dados.etapasInstalacao.length > 0 && <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3"><h3 className="text-sm font-bold text-slate-900">Instalação por etapa</h3><p className="text-xs text-slate-500">Obras distribuídas pelo fluxo real de instalação.</p></div><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{dados.etapasInstalacao.map(etapa => <Link href="/setor/instalacao" key={etapa.nome} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="truncate text-xs font-medium text-slate-500">{etapa.nome}</p><p className="mt-1 text-xl font-bold text-slate-900">{carregando ? '—' : etapa.total}</p></Link>)}</div></div>}{dashboard === 'engenharia' && dados.etapasEngenharia.length > 0 && <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3"><h3 className="text-sm font-bold text-slate-900">Engenharia por etapa</h3><p className="text-xs text-slate-500">Cards reais do fluxo Conferir Projeto.</p></div><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{dados.etapasEngenharia.map(etapa => <Link href="/setor/engenharia-projeto" key={etapa.nome} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="truncate text-xs font-medium text-slate-500">{etapa.nome}</p><p className="mt-1 text-xl font-bold text-slate-900">{carregando ? '—' : etapa.total}</p></Link>)}</div></div>}{dashboard === 'producao' && dados.etapasProducao.length > 0 && <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="mb-3"><h3 className="text-sm font-bold text-slate-900">Produção por etapa</h3><p className="text-xs text-slate-500">Quantidade de itens em cada coluna do quadro.</p></div><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{dados.etapasProducao.map(etapa => <Link href="/producao" key={etapa.nome} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><p className="truncate text-xs font-medium text-slate-500">{etapa.nome}</p><p className="mt-1 text-xl font-bold text-slate-900">{carregando ? '—' : etapa.total}</p></Link>)}</div></div>}</section>
}
