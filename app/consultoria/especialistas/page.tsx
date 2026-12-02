'use client'
import {useEffect,useState} from 'react'
import Link from 'next/link'
import {usuarioAtual} from '@/lib/auth'
import {especialistas} from '@/lib/contabilidade/fontes'
export default function ConsultoriaEspecialistas(){
 const [master,setMaster]=useState<boolean|null>(null)
 useEffect(()=>{let ativo=true;void usuarioAtual().then(u=>{if(ativo)setMaster(u?.role==='master')}).catch(()=>{if(ativo)setMaster(false)});return()=>{ativo=false}},[])
 if(master!==true)return <main className="p-6">{master===null?'Verificando acesso…':'Acesso reservado ao Master nesta etapa.'}</main>
 return <main className="mx-auto max-w-6xl space-y-4 p-4 md:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-2xl font-bold">Consultoria especializada</h1><p className="text-sm text-slate-600">Homologação · especialistas propostos</p></div><Link className="rounded border p-2" href="/contabilidade">Central Contábil</Link></div>
 <div className="grid gap-4 md:grid-cols-3">{especialistas.map(e=><article key={e.nome} className="space-y-3 rounded-xl border bg-white p-4"><h2 className="font-semibold">{e.nome}</h2><p className="text-sm">{e.escopo}</p><p className="text-xs text-amber-800">Monitoramento ainda não ativado</p><h3 className="text-sm font-semibold">Fontes oficiais previstas</h3>{e.fontes.map(([n,url])=><a className="block text-sm text-blue-700 underline" key={url} href={url} target="_blank" rel="noreferrer">{n}</a>)}</article>)}</div>
 <section className="rounded-xl border bg-white p-4"><h2 className="font-semibold">Auditoria e alertas</h2><p className="text-sm mt-2">Fluxo planejado: publicação oficial → análise de vigência e impacto → revisão humana → alerta → aprovação → homologação. Nenhuma atualização automática em produção. Sem alertas reais coletados nesta etapa.</p></section>
 <Link href="/consultoria/alertas" className="block rounded-xl border bg-white p-4 font-semibold text-blue-700">Monitoramento de fontes e alertas →</Link>
 <Link href="/consultoria" className="text-sm text-blue-700 underline">Abrir caderno histórico existente</Link>
 </main>
}
