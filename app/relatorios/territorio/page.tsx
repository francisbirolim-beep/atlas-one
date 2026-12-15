'use client'
import {useMemo,useState} from 'react'
import Link from 'next/link'
import {useRelatoriosAcesso,autorizarExportacaoRelatorio} from '@/components/relatorios/RelatoriosAcesso'
import {tokenAtual} from '@/lib/auth'
import {baixarCsv} from '@/lib/relatorios'
import {chaveTerritorio,celulaCsvTerritorial,type LinhaTerritorio,type LinhaVendaTerritorial} from '@/lib/territorioComercial'
const cidadeId=(r:Pick<LinhaTerritorio,'cidade'|'uf'>)=>JSON.stringify([chaveTerritorio(r.cidade),r.uf])
const mes=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-01'}
export default function RelatorioTerritorio(){
 const acesso=useRelatoriosAcesso().comercial
 const [inicio,setInicio]=useState(mes)
 const [fim,setFim]=useState(()=>new Date().toLocaleDateString('sv-SE'))
 const [periodo,setPeriodo]=useState('')
 const [linhas,setLinhas]=useState<LinhaTerritorio[]>([])
 const [vendas,setVendas]=useState<LinhaVendaTerritorial[]>([])
 const [cidade,setCidade]=useState('')
 const [bairro,setBairro]=useState('')
 const [vendedor,setVendedor]=useState('')
 const [vendedores,setVendedores]=useState<{id:string;nome:string}[]>([])
 const [erro,setErro]=useState('')
 const [carregando,setCarregando]=useState(false)
 const [exportando,setExportando]=useState(false)
 const cidades=useMemo(()=>[...new Map([...linhas,...vendas].map(r=>[cidadeId(r),r.cidade+(r.uf?' / '+r.uf:' / UF não informada')])).entries()],[linhas,vendas])
 const bairros=useMemo(()=>[...new Map([...linhas,...vendas].filter(r=>!cidade||cidadeId(r)===cidade).map(r=>[chaveTerritorio(r.bairro),r.bairro])).entries()],[linhas,vendas,cidade])
 const filtrados=linhas.filter(r=>(!cidade||cidadeId(r)===cidade)&&(!bairro||chaveTerritorio(r.bairro)===bairro))
 const vendasFiltradas=vendas.filter(r=>(!cidade||cidadeId(r)===cidade)&&(!bairro||chaveTerritorio(r.bairro)===bairro))
 const totalVendas=vendasFiltradas.reduce((a,r)=>({vendas:a.vendas+r.vendas,valor:a.valor+r.valor,semObra:a.semObra+r.semObra}),{vendas:0,valor:0,semObra:0})
 const moeda=(v:number)=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
 const totais=filtrados.reduce((s,r)=>({total:s.total+r.total,abertos:s.abertos+r.abertos,fechados:s.fechados+r.fechados,recusados:s.recusados+r.recusados,outros:s.outros+r.outros}),{total:0,abertos:0,fechados:0,recusados:0,outros:0})
 async function carregar(){
  setCarregando(true);setErro('');setPeriodo('');setLinhas([]);setVendas([])
  try{
   const token=await tokenAtual()
   if(!token)throw Error('Sessão expirada.')
   const res=await fetch('/api/relatorios/territorio?'+new URLSearchParams(vendedor?{inicio,fim,vendedor}:{inicio,fim}),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
   const dados=await res.json()
   if(!res.ok)throw Error(dados.error||'Falha na consulta.')
   setLinhas(dados.propostas);setVendas(dados.vendasPeriodo);setVendedores(dados.vendedores||[]);setCidade('');setBairro('');setPeriodo(inicio+' a '+fim)
  }catch(e){setErro(e instanceof Error?e.message:'Falha na consulta.')}
  finally{setCarregando(false)}
 }
 async function exportar(){
  setExportando(true);setErro('')
  try{await autorizarExportacaoRelatorio('comercial');baixarCsv('atlas-orcamentos-territorio.csv',[['Período',periodo],['Cidade','UF','Bairro','Total','Em aberto','Fechados','Recusados/cancelados','Sem confirmação de venda'],...filtrados.map(r=>[r.cidade,r.uf,r.bairro,r.total,r.abertos,r.fechados,r.recusados,r.outros]),[],['Vendas na competência comercial'],['Cidade','UF','Bairro','Vendas confirmadas','Valor vendido','Sem obra validada'],...vendasFiltradas.map(r=>[r.cidade,r.uf,r.bairro,r.vendas,r.valor,r.semObra])].map(linha=>linha.map(celulaCsvTerritorial)))}
  catch(e){setErro(e instanceof Error?e.message:'Exportação não autorizada.')}
  finally{setExportando(false)}
 }
 if(!acesso.consultar)return <p className="p-6">Acesso ao relatório comercial não autorizado.</p>
 return <main className="mx-auto max-w-6xl space-y-4 p-4">
  <Link href="/relatorios" className="text-sm font-semibold text-blue-700">Voltar aos relatórios</Link>
  <h1 className="text-2xl font-bold">Orçamentos e vendas por cidade e bairro</h1>
  <p className="text-sm text-slate-600">Endereço da obra, não do cliente. Orçamentos pela data de criação; vendas pela competência comercial já registrada no Atlas. Vendas canceladas não entram nos totais.</p>
  <div className="flex flex-wrap gap-3 text-sm"><label>De <input type="date" value={inicio} onChange={e=>setInicio(e.target.value)} disabled={carregando} className="rounded border p-2"/></label><label>Até <input type="date" value={fim} onChange={e=>setFim(e.target.value)} disabled={carregando} className="rounded border p-2"/></label><button disabled={carregando||inicio>fim||!inicio||!fim} onClick={()=>void carregar()} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{carregando?'Consultando…':'Consultar'}</button><Link href="/relatorios/prospeccao" className="rounded border p-2 text-blue-700">Relatório de prospecção</Link></div>
  {erro&&<p role="alert" className="text-sm text-red-700">{erro}</p>}
  {periodo&&<>
   <p className="text-xs text-slate-500">Período consultado: {periodo}</p>
   <div className="flex flex-wrap gap-3"><label>Cidade <select value={cidade} onChange={e=>{setCidade(e.target.value);setBairro('')}} className="rounded border p-2"><option value="">Todas</option>{cidades.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>{vendedores.length>0&&<label>Vendedor (quem criou o orçamento) <select value={vendedor} onChange={e=>setVendedor(e.target.value)} disabled={carregando} className="max-w-full rounded border p-2"><option value="">Todos</option>{vendedores.map(v=><option key={v.id} value={v.id}>{v.nome}</option>)}</select></label>}<label>Bairro <select value={bairro} onChange={e=>setBairro(e.target.value)} className="rounded border p-2"><option value="">Todos</option>{bairros.map(([id,n])=><option key={id} value={id}>{n}</option>)}</select></label>{acesso.exportar&&<button disabled={exportando} onClick={()=>void exportar()} className="rounded border px-3 py-2">CSV / Excel</button>}</div>
   <h2 className="font-bold">Orçamentos criados no período</h2>
   <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">{Object.entries({'Total':totais.total,'Em aberto':totais.abertos,'Fechados':totais.fechados,'Recusados/cancelados':totais.recusados,'Sem confirmação de venda':totais.outros}).map(([nome,n])=><div key={nome} className="rounded border bg-white p-3"><p className="text-xs text-slate-500">{nome}</p><strong className="text-2xl">{n}</strong></div>)}</div>
   <div className="overflow-x-auto rounded border"><table className="w-full min-w-[680px] text-sm"><thead><tr>{['Cidade / UF','Bairro','Total','Abertos','Fechados','Recusados/cancelados','Outros'].map(n=><th key={n} className="p-2 text-left">{n}</th>)}</tr></thead><tbody>{filtrados.map(r=><tr key={JSON.stringify([cidadeId(r),r.bairro])} className="border-t">{[r.cidade+' / '+(r.uf||'—'),r.bairro,r.total,r.abertos,r.fechados,r.recusados,r.outros].map((v,i)=><td key={i} className="p-2">{v}</td>)}</tr>)}</tbody></table></div>
   {!filtrados.length&&<p>Nenhum orçamento localizado.</p>}
   <h2 className="font-bold">Vendas confirmadas no período comercial</h2>
   <div className="grid gap-2 sm:grid-cols-3">{[['Vendas confirmadas',totalVendas.vendas],['Valor vendido',moeda(totalVendas.valor)],['Sem obra validada',totalVendas.semObra]].map(([nome,n])=><div key={nome} className="rounded border bg-white p-3"><p className="text-xs text-slate-500">{nome}</p><strong className="text-2xl">{n}</strong></div>)}</div>
   <div className="overflow-x-auto rounded border"><table className="w-full min-w-[600px] text-sm"><thead><tr>{['Cidade / UF','Bairro','Vendas','Valor vendido','Sem obra validada'].map(n=><th key={n} className="p-2 text-left">{n}</th>)}</tr></thead><tbody>{vendasFiltradas.map(r=><tr key={JSON.stringify([cidadeId(r),r.bairro])} className="border-t">{[r.cidade+' / '+(r.uf||'—'),r.bairro,r.vendas,moeda(r.valor),r.semObra].map((v,i)=><td key={i} className="p-2">{v}</td>)}</tr>)}</tbody></table></div>
   {!vendasFiltradas.length&&<p>Nenhuma venda confirmada na competência selecionada.</p>}
   <p className="text-xs text-slate-500">Vendas do período podem ter sido orçadas em meses anteriores. A quantidade não é usada como numerador da conversão da coorte. Sem obra validada é uma pendência de localização, não uma venda perdida.</p>
   <p className="text-xs text-slate-500">Registros antigos sem bairro ou UF continuam visíveis como não informados; não são atribuídos a outro território por suposição.</p>
  </>}
 </main>
}
