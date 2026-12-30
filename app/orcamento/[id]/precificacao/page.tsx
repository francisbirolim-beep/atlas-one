'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Calculator, Check, ChevronLeft, ChevronRight, FileText, Loader2, Plus, RefreshCw, Shuffle, Trash2, TriangleAlert } from 'lucide-react'
import FluxoPrecificacaoEtapas from '@/components/orcamento/FluxoPrecificacaoEtapas'
import PrecosConferencia from '@/components/orcamento/PrecosConferencia'
import { materiaisDesatualizados } from '@/lib/orcamentoPacoteAtual'
import { precoDaTabela } from '@/lib/orcamentoPrecoAcessorio'
import { acharCor, corDoPerfil } from '@/lib/orcamentoCor'
import { listarCores } from '@/lib/cores'
import { lerPrecoKgAluminio } from '@/lib/configuracoesPrecificacao'
import { lerPrazosPreco, type PrazosPreco } from '@/lib/precoAlerta'
import type { Cor } from '@/lib/tipos'
import {
  adicionarComponenteOrcamento,
  adicionarCustoExtra,
  carregarPrecificacaoOrcamento,
  excluirComponentePrecificacao,
  gerarBasePrecificacao,
  podeValidarPreco,
  removerComponenteOrcamento,
  salvarCustoComponente,
  salvarPoliticaGeral,
  salvarPoliticaItem,
  salvarPrecosProvisorios,
  sincronizarPrecosDaTabela,
  trocarComponenteOrcamento,
  validarPrecos,
  type CategoriaPrecificacao,
  type ComponentePrecificacao,
  type PrecificacaoOrcamento,
  type ProdutoPrecificacao,
} from '@/lib/orcamentoPrecificacao'

const ABAS: Array<{id:string;label:string;cats:CategoriaPrecificacao[]}> = [
  { id:'perfis', label:'Perfis', cats:['perfil'] },
  { id:'acessorios', label:'Acessórios', cats:['acessorio'] },
  { id:'vidros', label:'Vidros', cats:['vidro'] },
  { id:'servicos', label:'Serviços', cats:['mao_obra','instalacao','pintura','terceiro'] },
  { id:'despesas', label:'Despesas', cats:['deslocamento','frete','consumivel','outro'] },
]
const ABA_IDS = new Set(ABAS.map(a=>a.id))
const EXTRA_CATS: Array<{value:CategoriaPrecificacao;label:string}> = [
  {value:'mao_obra',label:'Mão de obra fabricação'},{value:'instalacao',label:'Instalação'},{value:'deslocamento',label:'Deslocamento'},
  {value:'frete',label:'Frete'},{value:'pintura',label:'Pintura / beneficiamento'},{value:'terceiro',label:'Terceiros'},
  {value:'consumivel',label:'Consumíveis'},{value:'outro',label:'Outros'},
]
function money(v:any){return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function pct(v:any){return Number(v||0).toLocaleString('pt-BR',{maximumFractionDigits:2})}
function itemRef(item:any,index:number){return String(item?.id||`item-${index+1}`)}
function itemLabel(item:any,index:number){return item?.ambiente ? `${item.ambiente} · ${item.tipo_outro_texto||item.tipo_esquadria||item.tipo||`Item ${index+1}`}` : (item?.tipo_outro_texto||item?.tipo_esquadria||item?.tipo||`Item ${index+1}`)}

function dataHoraCurta(v:any){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}
function statusCusto(c:ComponentePrecificacao){
  if(c.custo_pendente)return {label:'Pendente regra',cls:'bg-amber-100 text-amber-800'}
  if(Number(c.custo_unitario||0)<=0)return {label:'Sem custo',cls:'bg-red-100 text-red-700'}
  if(c.origem_custo_oficial==='manual'||c.origem_custo==='manual')return {label:'Validado manualmente',cls:'bg-blue-100 text-blue-700'}
  if(c.referencia_custo_origem==='wvetro'&&c.origem_custo_oficial==='pendente')return {label:'Ref. W.Vetro',cls:'bg-violet-100 text-violet-700'}
  return {label:'Custo válido',cls:'bg-emerald-100 text-emerald-700'}
}
function origemCusto(c:ComponentePrecificacao){
  if(c.origem_custo_oficial==='manual'||c.origem_custo==='manual')return 'Manual'
  if(c.origem_custo==='produto')return 'Cadastro do produto'
  if(c.origem_custo==='catalogo')return 'Catálogo técnico'
  if(c.origem_custo==='calculado')return 'Cálculo técnico'
  return 'Pendente'
}

export default function PrecificacaoOrcamentoPage(){
  const params=useParams(); const orcamentoId=String(params?.id||'')
  const router=useRouter(); const searchParams=useSearchParams()
  const etapaDaUrl=searchParams.get('etapa')||'perfis'
  const itemRefFiltro=searchParams.get('itemRef')||''
  const [dados,setDados]=useState<PrecificacaoOrcamento|null>(null)
  const [aba,setAba]=useState(ABA_IDS.has(etapaDaUrl)?etapaDaUrl:'perfis'),[carregando,setCarregando]=useState(true),[ocupado,setOcupado]=useState(false)
  const [erro,setErro]=useState(''),[mensagem,setMensagem]=useState('')
  const [margemGeral,setMargemGeral]=useState('40'),[sobraGeral,setSobraGeral]=useState(false)
  const [perdaCorte,setPerdaCorte]=useState('0'),[sobraMinima,setSobraMinima]=useState('300')
  const [extra,setExtra]=useState({categoria:'mao_obra' as CategoriaPrecificacao,item_ref:'',descricao:'',quantidade:'1',custo:'0'})
  const [troca,setTroca]=useState<{componente:ComponentePrecificacao;produtoId:string;escopo:'orcamento'|'tipologia_definitiva';justificativa:string}|null>(null)
  const [adicao,setAdicao]=useState<{item_ref:string;tipo:'perfil'|'acessorio'|'vidro'|'outro';produtoId:string;descricao:string;quantidade:string;comprimento:string;justificativa:string}|null>(null)

  const [podeValidar,setPodeValidar]=useState(false),[prazos,setPrazos]=useState<PrazosPreco>({perfil:90,acessorio:90,vidro:90}),[precoKg,setPrecoKg]=useState(0),[cores,setCores]=useState<Cor[]>([]),[verValores,setVerValores]=useState(false)
  useEffect(()=>{void podeValidarPreco().then(setPodeValidar);void lerPrazosPreco().then(setPrazos);void lerPrecoKgAluminio().then(setPrecoKg);void listarCores().then(setCores)},[])
  useEffect(()=>{if(orcamentoId)void carregar(true)},[orcamentoId])
  useEffect(()=>{const etapa=searchParams.get('etapa')||'perfis';if(ABA_IDS.has(etapa)&&etapa!==aba)setAba(etapa)},[searchParams,aba])
  useEffect(()=>{if(!searchParams.get('etapa')&&orcamentoId)router.replace(`/orcamento/${orcamentoId}/precificacao?etapa=perfis`,{scroll:false})},[orcamentoId,router,searchParams])
  async function carregar(gerarSeVazio=false){
    setCarregando(true);setErro('')
    let d=await carregarPrecificacaoOrcamento(orcamentoId)
    if(d&&!d.pacote&&gerarSeVazio){const g=await gerarBasePrecificacao(orcamentoId,{perdaCorteMm:0,minimoSobraReaproveitavelMm:300});if(!g.ok)setErro(g.error);d=await carregarPrecificacaoOrcamento(orcamentoId)}
    // Preço novo na tabela entra sozinho no orçamento em montagem; no enviado, só avisa.
    if(d&&gerarSeVazio){const s=await sincronizarPrecosDaTabela(d);if(s.atualizados){setMensagem(`${s.atualizados} preço(s) atualizado(s) pela tabela.`);d=await carregarPrecificacaoOrcamento(orcamentoId)}else if(s.diferentes)setMensagem(`${s.diferentes} preço(s) mudaram na tabela depois deste orçamento. Use Recalcular composição para trazer.`)}
    setDados(d)
    if(d){setMargemGeral(String(d.orcamento.margem_padrao_pct??40));setSobraGeral(Boolean(d.orcamento.cobrar_sobra_padrao));setPerdaCorte(String(d.pacote?.perda_corte_mm??0));setSobraMinima(String(d.pacote?.minimo_sobra_reaproveitavel_mm??300))}
    setCarregando(false)
  }
  async function recalcular(){setOcupado(true);setErro('');setMensagem('');const r=await gerarBasePrecificacao(orcamentoId,{perdaCorteMm:Number(perdaCorte.replace(',','.'))||0,minimoSobraReaproveitavelMm:Number(sobraMinima.replace(',','.'))||0});setOcupado(false);if(!r.ok){setErro(r.error);return}setMensagem('Otimização e precificação recalculadas.');await carregar()}
  async function salvarGeral(){setOcupado(true);const r=await salvarPoliticaGeral(orcamentoId,Number(margemGeral.replace(',','.'))||0,sobraGeral);setOcupado(false);if(!r.ok){setErro(r.error);return}setMensagem('Política geral atualizada.');await carregar()}

  const itens=Array.isArray(dados?.orcamento?.itens)?dados!.orcamento.itens:[]
  const politicas=useMemo(()=>new Map((dados?.politicas||[]).map(p=>[p.item_ref,p])),[dados?.politicas])
  const componentesAba=useMemo(()=>{const cfg=ABAS.find(a=>a.id===aba);return (dados?.componentes||[]).filter(c=>cfg?.cats.includes(c.categoria)).filter(c=>!itemRefFiltro||String(c.item_ref||'')===itemRefFiltro)},[dados?.componentes,aba,itemRefFiltro])
  const extrasPermitidos=useMemo(()=>EXTRA_CATS.filter(x=>aba==='servicos'?['mao_obra','instalacao','pintura','terceiro'].includes(x.value):aba==='despesas'?['deslocamento','frete','consumivel','outro'].includes(x.value):false),[aba])
  const produtosTroca=useMemo(()=>{if(!troca||!dados)return[];const cat=troca.componente.categoria==='perfil'?'perfil':'acessorio';return dados.produtos.filter(p=>p.categoria===cat)},[troca,dados])
  const totalCusto=(dados?.politicas||[]).reduce((s,p)=>s+Number(p.custo_total||0),0)+(dados?.componentes||[]).filter(c=>!c.item_ref).reduce((s,c)=>s+Number(c.custo_total||0),0)
  const totalVenda=Number(dados?.orcamento?.valor_estimado||0)
  const margemReal=totalVenda>0?(1-totalCusto/totalVenda)*100:0
  // Perfil com custo certo não precisa mostrar valor: o preço é o do quilo da cor.
  const esconder=(c:ComponentePrecificacao)=>aba==='perfis'&&!verValores&&!c.custo_pendente&&Number(c.custo_unitario||0)>0
  const abaIndex=Math.max(0,ABAS.findIndex(a=>a.id===aba))
  const abaAnterior=ABAS[abaIndex-1]
  const proximaAba=ABAS[abaIndex+1]
  const temPendencias=Boolean(dados?.pendencias?.length)
  useEffect(()=>{if((aba==='servicos'||aba==='despesas')&&extrasPermitidos.length&&!extrasPermitidos.some(x=>x.value===extra.categoria))setExtra(prev=>({...prev,categoria:extrasPermitidos[0].value}))},[aba,extrasPermitidos,extra.categoria])
  function trocarAba(id:string){if(!ABA_IDS.has(id))return;setAba(id);const filtro=itemRefFiltro?`&itemRef=${encodeURIComponent(itemRefFiltro)}`:'';router.push(`/orcamento/${orcamentoId}/precificacao?etapa=${id}${filtro}`,{scroll:false});window.setTimeout(()=>document.getElementById('fluxo-precificacao')?.scrollIntoView({behavior:'smooth',block:'start'}),0)}
  function quantidadeDaAba(id:string){const cfg=ABAS.find(a=>a.id===id);if(!cfg||id==='resumo')return null;return (dados?.componentes||[]).filter(c=>cfg.cats.includes(c.categoria)).length}
  function custoDaAba(id:string){const cfg=ABAS.find(a=>a.id===id);if(!cfg||id==='resumo')return 0;return (dados?.componentes||[]).filter(c=>cfg.cats.includes(c.categoria)).reduce((s,c)=>s+Number(c.custo_total||0),0)}

  async function mudarPoliticaItem(ref:string,patch:any){setOcupado(true);const r=await salvarPoliticaItem(orcamentoId,ref,patch);setOcupado(false);if(!r.ok)setErro(r.error);else await carregar()}
  const produtosPorId=useMemo(()=>new Map((dados?.produtos||[]).map(p=>[String(p.id),p])),[dados?.produtos])
  const tabelaDe=useCallback((c:ComponentePrecificacao)=>precoDaTabela(c,c.produto_id?produtosPorId.get(String(c.produto_id)):null,dados?.vidros||[]),[produtosPorId,dados?.vidros])
  const coresUsadas=useMemo(()=>Array.from(new Set(itens.map((i:any)=>i?.variaveis?.wvetro_cor_aluminio?corDoPerfil(i):null).filter(Boolean) as string[])).map(nome=>({nome,cor:acharCor(cores,nome)})),[itens,cores])
  function nomeItem(ref?:string|null){const i=itens.findIndex((x:any,n:number)=>itemRef(x,n)===ref);return i>=0?itemLabel(itens[i],i):'Geral'}
  async function salvarPrecos(precos:Array<{componente:ComponentePrecificacao;custo:number}>,definitivo:boolean){setOcupado(true);setErro('');setMensagem('');const r=await(definitivo?validarPrecos:salvarPrecosProvisorios)(orcamentoId,precos);setOcupado(false);if(!r.ok){setErro(r.error);window.scrollTo({top:0,behavior:'smooth'});return false}setMensagem(definitivo?'Preço validado e tabela atualizada.':'Preço provisório salvo. O orçamento pode seguir; valide antes de confirmar a venda.');await carregar();return true}
  async function editarCusto(c:ComponentePrecificacao){const atual=String(c.custo_unitario||0).replace('.',',');const valor=window.prompt(`Custo unitário de ${c.codigo||c.descricao}:`,atual);if(valor==null)return;const n=Number(valor.replace(',','.'));if(!Number.isFinite(n)||n<0)return;const salvar=podeValidar&&c.categoria!=='perfil'&&window.confirm('Salvar este custo no catálogo para os próximos orçamentos?');setOcupado(true);const r=await salvarCustoComponente(c,n,salvar);setOcupado(false);if(!r.ok)setErro(r.error);else{setMensagem(salvar?'Custo atualizado e salvo no catálogo.':'Custo alterado somente neste orçamento.');await carregar()}}
  async function remover(c:ComponentePrecificacao){if(c.incluido_manual){if(!window.confirm(`Remover ${c.descricao} deste orçamento?`))return;setOcupado(true);const r=await excluirComponentePrecificacao(c.id,orcamentoId);setOcupado(false);if(!r.ok)setErro(r.error);else await carregar();return}
    const motivo=window.prompt(`Motivo para retirar ${c.codigo||c.descricao} deste orçamento:`,'')||'';if(motivo.trim().length<3)return
    const item=itens.find((x:any,i:number)=>itemRef(x,i)===c.item_ref);const tipo=c.categoria==='perfil'?'perfil':c.categoria==='acessorio'?'acessorio':c.categoria==='vidro'?'vidro':'outro'
    setOcupado(true);const r=await removerComponenteOrcamento({orcamentoId,itemRef:c.item_ref||'',tipologiaId:item?.tipologia_id||item?.tipologiaId||null,formulaId:item?.tipologia_id?dados?.formulas[item.tipologia_id]?.id:null,componenteTipo:tipo,codigoOrigem:c.codigo||null,produtoOrigemId:c.produto_id||null,justificativa:motivo});setOcupado(false);if(!r.ok)setErro(r.error);else{setMensagem('Componente retirado somente deste orçamento, com histórico.');await carregar()}}
  async function confirmarTroca(){if(!troca||!dados)return;const destino=dados.produtos.find(p=>p.id===troca.produtoId);if(!destino){setErro('Escolha o novo componente.');return}if(troca.justificativa.trim().length<3){setErro('Informe o motivo da troca.');return}
    const item=itens.find((x:any,i:number)=>itemRef(x,i)===troca.componente.item_ref);const tipologiaId=item?.tipologia_id||item?.tipologiaId||null;const formulaId=tipologiaId?dados.formulas[tipologiaId]?.id:null
    setOcupado(true);const r=await trocarComponenteOrcamento({orcamentoId,itemRef:troca.componente.item_ref||'',tipologiaId,formulaId,componenteTipo:troca.componente.categoria==='perfil'?'perfil':'acessorio',codigoOrigem:troca.componente.codigo||'',produtoOrigemId:troca.componente.produto_id||null,produtoDestino:destino,justificativa:troca.justificativa,escopo:troca.escopo});setOcupado(false);if(!r.ok){setErro(r.error);return}setTroca(null);setMensagem(troca.escopo==='tipologia_definitiva'?'Tipologia atualizada em nova versão. Histórico preservado.':'Troca aplicada apenas neste orçamento.');await carregar()}
  async function confirmarAdicao(){if(!adicao||!dados)return;const prod=adicao.produtoId?dados.produtos.find(p=>p.id===adicao.produtoId):null;if(adicao.justificativa.trim().length<3){setErro('Informe o motivo da inclusão.');return}const item=itens.find((x:any,i:number)=>itemRef(x,i)===adicao.item_ref);const tipologiaId=item?.tipologia_id||item?.tipologiaId||null
    setOcupado(true);const r=await adicionarComponenteOrcamento({orcamentoId,itemRef:adicao.item_ref,tipologiaId,formulaId:tipologiaId?dados.formulas[tipologiaId]?.id:null,componenteTipo:adicao.tipo,produto:prod||null,descricao:adicao.descricao,quantidade:Number(adicao.quantidade.replace(',','.'))||1,comprimentoMm:adicao.comprimento?Number(adicao.comprimento.replace(',','.')):null,justificativa:adicao.justificativa});setOcupado(false);if(!r.ok){setErro(r.error);return}setAdicao(null);setMensagem('Componente adicional incluído neste orçamento com histórico.');await carregar()}
  async function adicionarExtra(){if(!extra.descricao.trim())return;setOcupado(true);const r=await adicionarCustoExtra({orcamentoId,itemRef:extra.item_ref||null,categoria:extra.categoria,descricao:extra.descricao,quantidade:Number(extra.quantidade.replace(',','.'))||1,custoUnitario:Number(extra.custo.replace(',','.'))||0});setOcupado(false);if(!r.ok){setErro(r.error);return}setExtra({categoria:'mao_obra',item_ref:'',descricao:'',quantidade:'1',custo:'0'});await carregar()}

  if(carregando)return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500"><Loader2 className="animate-spin"/></div>
  if(!dados)return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">Orçamento não encontrado.</div>

  return <main className="min-h-screen bg-slate-50 p-4 md:p-7"><div className="mx-auto max-w-7xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><Link href={`/orcamento/${orcamentoId}/composicao`} className="mb-2 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Voltar à composição</Link><div className="flex items-center gap-3"><Calculator className="text-emerald-600"/><div><h1 className="text-2xl font-bold text-slate-900">Conferência de Custos</h1><p className="text-sm text-slate-500">Orçamento #{dados.orcamento.numero||'—'} · {dados.orcamento.clientes?.nome||dados.orcamento.cliente_nome||'Cliente'} · valide todos os custos reais antes de margem e sobra.</p></div></div></div><div className="flex flex-wrap gap-2"><Link href={`/orcamento/${orcamentoId}/materiais`} className="inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm font-semibold"><FileText size={15}/> Lista de materiais</Link><Link href="/engenharia/historico-tipologias" className="rounded-xl border bg-white px-3 py-2 text-sm font-semibold">Histórico técnico</Link><button disabled={ocupado} onClick={()=>void recalcular()} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{ocupado?<Loader2 size={15} className="animate-spin"/>:<RefreshCw size={15}/>} Recalcular composição</button></div></header>
    {erro&&<div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</div>}{mensagem&&<div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{mensagem}</div>}{itemRefFiltro&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><span><b>Filtro ativo:</b> mostrando somente a tipologia selecionada.</span><Link href={`/orcamento/${orcamentoId}/precificacao?etapa=${aba}`} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold">Ver orçamento inteiro</Link></div>}
    {dados.orcamento.status==='rascunho'&&dados.orcamento.wvetro_fluxo?.origem!=='wvetro_api'&&materiaisDesatualizados(itens,(dados.pacote as any)?.snapshot_itens)&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span className="min-w-0 flex-1 basis-52">As esquadrias mudaram depois do último cálculo. Os materiais abaixo ainda são os de antes.</span><button onClick={()=>void recalcular()} disabled={ocupado} className="min-h-11 rounded-xl bg-amber-900 px-4 font-semibold text-white disabled:opacity-50">{ocupado?'Calculando…':'Calcular de novo'}</button></div>}
    <FluxoPrecificacaoEtapas orcamentoId={orcamentoId} atual="custos" bloqueado={temPendencias}/>



    {dados.pendencias.length>0&&<section className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><div className="flex items-center gap-2 font-bold text-amber-800"><TriangleAlert size={17}/> Pendências antes de fechar o preço</div><div className="mt-2 grid gap-1 text-xs text-amber-800">{dados.pendencias.slice(0,12).map((p,i)=><p key={i}>• {p}</p>)}</div></section>}


    <section id="fluxo-precificacao" className="rounded-2xl border bg-white p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="font-bold text-slate-900">Sequência da precificação</h2><p className="text-xs text-slate-500">Cada bloco abaixo é uma tela do fluxo. Avance na ordem e volte sem perder o ponto em que estava.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Tela {abaIndex+1} de {ABAS.length}</span></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">{ABAS.map((etapa,i)=>{const qtd=quantidadeDaAba(etapa.id);const ativa=etapa.id===aba;const concluida=i<abaIndex;return <button key={etapa.id} type="button" onClick={()=>trocarAba(etapa.id)} className={`rounded-xl border px-3 py-2 text-left text-xs transition ${ativa?'border-emerald-500 bg-emerald-50 text-emerald-800':concluida?'border-slate-300 bg-slate-50 text-slate-700':'bg-white text-slate-500'}`}><span className="block font-bold">{concluida?'✓ ':''}{i+1}. {etapa.label}</span>{qtd!==null&&<span className="mt-0.5 block text-[10px] opacity-70">{qtd} componente(s)</span>}</button>})}</div></section>

    {aba==='perfis'&&<section className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="space-y-1 text-sm"><h2 className="font-bold text-slate-900">Alumínio por quilo</h2>{precoKg<=0&&<p className="text-red-800">Falta cadastrar o preço do quilo em Cadastro, Materiais.</p>}{coresUsadas.map(({nome,cor})=><p key={nome} className={cor?'text-slate-700':'text-amber-800'}>{cor?<>{cor.nome}: <b>{money(precoKg+Number(cor.adicional_kg||0))}</b> por quilo</>:`${nome}: cor fora do cadastro. Escolha a cor certa nas variáveis.`}</p>)}</div><label className="flex min-h-10 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={verValores} onChange={e=>setVerValores(e.target.checked)} className="h-4 w-4"/> Mostrar valor de cada perfil</label></div></section>}

    {(aba==='acessorios'||aba==='vidros')&&<><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-lg font-bold">{ABAS.find(a=>a.id===aba)?.label}</h2><button onClick={()=>setAdicao({item_ref:itemRef(itens[0],0),tipo:aba==='acessorios'?'acessorio':'vidro',produtoId:'',descricao:'',quantidade:'1',comprimento:'',justificativa:''})} className="inline-flex min-h-11 items-center gap-1 rounded-xl border bg-white px-3 text-sm font-semibold"><Plus size={14}/> Adicionar componente</button></div><PrecosConferencia tipo={aba==='vidros'?'vidro':'acessorio'} componentes={componentesAba} tabelaDe={tabelaDe} nomeItem={nomeItem} podeValidar={podeValidar} diasAlerta={aba==='vidros'?prazos.vidro:prazos.acessorio} ocupado={ocupado} onSalvar={salvarPrecos} onTrocar={c=>setTroca({componente:c,produtoId:'',escopo:'orcamento',justificativa:''})} onRemover={c=>void remover(c)}/></>}

    {aba!=='resumo'&&aba!=='acessorios'&&aba!=='vidros'&&<section className="rounded-2xl border bg-white overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"><div><h2 className="font-bold">{ABAS.find(a=>a.id===aba)?.label}</h2><p className="text-xs text-slate-500">O custo adotado é o valor oficial do Atlas. Referências externas ficam separadas e nunca substituem o custo automaticamente.</p></div>{aba!=='servicos'&&aba!=='despesas'&&<button onClick={()=>setAdicao({item_ref:itemRef(itens[0],0),tipo:aba==='perfis'?'perfil':'outro',produtoId:'',descricao:'',quantidade:'1',comprimento:'',justificativa:''})} className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-semibold"><Plus size={14}/> Adicionar componente</button>}</div><div className="overflow-x-auto"><table className="min-w-[1180px] w-full text-sm"><thead className="bg-slate-50 text-left text-xs uppercase text-slate-400"><tr><th className="px-4 py-3">Status</th><th className="px-4 py-3">Item</th><th className="px-4 py-3">Código / descrição</th><th className="px-4 py-3">Categoria</th><th className="px-4 py-3">Qtd.</th><th className="px-4 py-3">Custo adotado</th><th className="px-4 py-3">Custo total</th><th className="px-4 py-3">Referência</th><th className="px-4 py-3">Origem</th><th className="px-4 py-3">Atualizado</th><th className="px-4 py-3"></th></tr></thead><tbody className="divide-y">{componentesAba.map(c=>{const st=statusCusto(c);return <tr key={c.id} className={c.custo_pendente||Number(c.custo_unitario||0)<=0?'bg-amber-50/60':''}><td className="px-4 py-3"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-bold ${st.cls}`}>{st.label}</span></td><td className="px-4 py-3 text-xs">{c.item_ref?(()=>{const idx=itens.findIndex((x:any,i:number)=>itemRef(x,i)===c.item_ref);return idx>=0?itemLabel(itens[idx],idx):c.item_ref})():'Geral'}</td><td className="px-4 py-3"><b>{c.codigo||'—'}</b><div className="max-w-[280px] text-xs text-slate-500">{c.descricao}</div></td><td className="px-4 py-3 text-xs font-semibold capitalize">{String(c.categoria).replaceAll('_',' ')}</td><td className="px-4 py-3 whitespace-nowrap">{c.quantidade} {c.unidade}</td><td className="px-4 py-3"><button onClick={()=>esconder(c)?setVerValores(true):void editarCusto(c)} className="whitespace-nowrap rounded-lg border px-2 py-1 font-semibold hover:bg-white">{esconder(c)?'Ver':money(c.custo_unitario)}</button></td><td className="px-4 py-3 whitespace-nowrap font-semibold">{esconder(c)?'Pelo quilo':money(c.custo_total)}</td><td className="px-4 py-3 text-xs">{c.referencia_custo_valor!=null?<><b className="whitespace-nowrap">{money(c.referencia_custo_valor)}</b><div className="mt-0.5 text-[10px] text-slate-400">{c.referencia_custo_origem?String(c.referencia_custo_origem).toUpperCase():'Referência externa'}</div></>:<span className="text-slate-400">—</span>}</td><td className="px-4 py-3 text-xs"><b>{origemCusto(c)}</b><div className="mt-0.5 text-[10px] text-slate-400">{c.origem_custo_oficial==='atlas'?'Oficial Atlas':c.origem_custo_oficial==='manual'?'Confirmado pelo usuário':'Aguardando validação'}</div></td><td className="px-4 py-3 whitespace-nowrap text-xs text-slate-500">{dataHoraCurta(c.updated_at||c.created_at)}</td><td className="px-4 py-3"><div className="flex gap-1">{(c.categoria==='perfil'||c.categoria==='acessorio')&&c.codigo&&c.item_ref&&<button onClick={()=>setTroca({componente:c,produtoId:'',escopo:'orcamento',justificativa:''})} title="Trocar" className="rounded-lg border p-2"><Shuffle size={14}/></button>}<button onClick={()=>void remover(c)} title="Remover" className="rounded-lg border p-2 text-red-600"><Trash2 size={14}/></button></div></td></tr>})}{componentesAba.length===0&&<tr><td colSpan={11} className="px-5 py-8 text-center text-slate-400">Nenhum componente nesta etapa.</td></tr>}</tbody></table></div></section>}

    {(aba==='servicos'||aba==='despesas')&&<section className="rounded-2xl border bg-white p-5"><h3 className="font-bold">{aba==='servicos'?'Adicionar serviço':'Adicionar despesa'}</h3><p className="mt-1 text-xs text-slate-500">{aba==='servicos'?'Mão de obra, instalação e serviços de terceiros ficam separados dos gastos do orçamento.':'Frete, deslocamento, consumíveis e outros gastos entram aqui.'}</p><div className="mt-3 grid gap-3 md:grid-cols-5"><select value={extra.categoria} onChange={e=>setExtra({...extra,categoria:e.target.value as CategoriaPrecificacao})} className="rounded-xl border px-3 py-2 text-sm">{extrasPermitidos.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select><select value={extra.item_ref} onChange={e=>setExtra({...extra,item_ref:e.target.value})} className="rounded-xl border px-3 py-2 text-sm"><option value="">Geral do orçamento</option>{itens.map((it:any,i:number)=><option key={itemRef(it,i)} value={itemRef(it,i)}>{itemLabel(it,i)}</option>)}</select><input placeholder="Descrição" value={extra.descricao} onChange={e=>setExtra({...extra,descricao:e.target.value})} className="rounded-xl border px-3 py-2 text-sm"/><input placeholder="Qtd." value={extra.quantidade} onChange={e=>setExtra({...extra,quantidade:e.target.value})} className="rounded-xl border px-3 py-2 text-sm"/><div className="flex gap-2"><input placeholder="Custo" value={extra.custo} onChange={e=>setExtra({...extra,custo:e.target.value})} className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm"/><button onClick={()=>void adicionarExtra()} className="rounded-xl bg-slate-900 px-3 text-white"><Plus size={16}/></button></div></div></section>}


    <section className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white/95 p-3 shadow-lg backdrop-blur"><button type="button" disabled={!abaAnterior} onClick={()=>abaAnterior&&trocarAba(abaAnterior.id)} className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft size={16}/> Voltar</button><div className="text-center"><p className="text-xs font-bold text-slate-700">{ABAS[abaIndex].label}</p><p className="text-[10px] text-slate-400">{temPendencias?`${dados.pendencias.length} pendência(s) de custo impedem margem e sobra`:'Custos conferidos; margem e sobra estão liberadas'}</p></div>{proximaAba?<button type="button" onClick={()=>trocarAba(proximaAba.id)} className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Continuar: {proximaAba.label}<ChevronRight size={16}/></button>:temPendencias?<button type="button" disabled className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-bold text-amber-800">Resolva os custos para continuar</button>:<Link href={`/orcamento/${orcamentoId}/margem-sobra`} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white">Continuar: Margem e Sobra<ChevronRight size={16}/></Link>}</section>
  </div>

  {troca&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl"><h2 className="font-bold">Trocar {troca.componente.categoria==='perfil'?'perfil':'acessório'}</h2><p className="mt-1 text-sm text-slate-500">Atual: {troca.componente.codigo} · {troca.componente.descricao}</p><label className="mt-4 block text-xs font-semibold">Novo componente<select value={troca.produtoId} onChange={e=>setTroca({...troca,produtoId:e.target.value})} className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"><option value="">Selecione...</option>{produtosTroca.map(p=><option key={p.id} value={p.id}>{p.codigo} · {p.nome}</option>)}</select></label><div className="mt-4 grid gap-2 sm:grid-cols-2"><label className={`rounded-xl border p-3 text-sm ${troca.escopo==='orcamento'?'border-emerald-500 bg-emerald-50':''}`}><input type="radio" checked={troca.escopo==='orcamento'} onChange={()=>setTroca({...troca,escopo:'orcamento'})}/> <b>Só neste orçamento</b><span className="mt-1 block text-xs text-slate-500">A tipologia original não muda.</span></label><label className={`rounded-xl border p-3 text-sm ${troca.escopo==='tipologia_definitiva'?'border-violet-500 bg-violet-50':''}`}><input type="radio" checked={troca.escopo==='tipologia_definitiva'} onChange={()=>setTroca({...troca,escopo:'tipologia_definitiva'})}/> <b>Alterar tipologia definitivamente</b><span className="mt-1 block text-xs text-slate-500">Cria nova versão e mantém histórico/rollback.</span></label></div><textarea value={troca.justificativa} onChange={e=>setTroca({...troca,justificativa:e.target.value})} placeholder="Motivo obrigatório da troca" rows={3} className="mt-4 w-full rounded-xl border px-3 py-2 text-sm"/><div className="mt-4 flex justify-end gap-2"><button onClick={()=>setTroca(null)} className="rounded-xl border px-4 py-2 text-sm">Cancelar</button><button disabled={ocupado} onClick={()=>void confirmarTroca()} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Confirmar troca</button></div></div></div>}

  {adicao&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4"><div className="w-full max-w-xl rounded-2xl bg-white p-5"><h2 className="font-bold">Adicionar componente neste orçamento</h2><div className="mt-4 grid gap-3"><select value={adicao.item_ref} onChange={e=>setAdicao({...adicao,item_ref:e.target.value})} className="rounded-xl border px-3 py-2 text-sm">{itens.map((it:any,i:number)=><option key={itemRef(it,i)} value={itemRef(it,i)}>{itemLabel(it,i)}</option>)}</select>{(adicao.tipo==='perfil'||adicao.tipo==='acessorio')&&<select value={adicao.produtoId} onChange={e=>setAdicao({...adicao,produtoId:e.target.value})} className="rounded-xl border px-3 py-2 text-sm"><option value="">Escolha do catálogo ou descreva manualmente</option>{dados.produtos.filter(p=>p.categoria===adicao.tipo).map(p=><option key={p.id} value={p.id}>{p.codigo} · {p.nome}</option>)}</select>}<input value={adicao.descricao} onChange={e=>setAdicao({...adicao,descricao:e.target.value})} placeholder="Descrição se não escolher do catálogo" className="rounded-xl border px-3 py-2 text-sm"/><div className="grid grid-cols-2 gap-3"><input value={adicao.quantidade} onChange={e=>setAdicao({...adicao,quantidade:e.target.value})} placeholder="Quantidade" className="rounded-xl border px-3 py-2 text-sm"/><input value={adicao.comprimento} onChange={e=>setAdicao({...adicao,comprimento:e.target.value})} placeholder="Comprimento mm (se aplicável)" className="rounded-xl border px-3 py-2 text-sm"/></div><textarea value={adicao.justificativa} onChange={e=>setAdicao({...adicao,justificativa:e.target.value})} placeholder="Motivo da inclusão" rows={3} className="rounded-xl border px-3 py-2 text-sm"/></div><div className="mt-4 flex justify-end gap-2"><button onClick={()=>setAdicao(null)} className="rounded-xl border px-4 py-2 text-sm">Cancelar</button><button onClick={()=>void confirmarAdicao()} disabled={ocupado} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white"><Check size={14} className="mr-1 inline"/>Adicionar</button></div></div></div>}
  </main>
}