'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Calculator, Check, ChevronLeft, ChevronRight, FileText, Loader2, Plus, RefreshCw, Shuffle, Trash2, TriangleAlert } from 'lucide-react'
import BarrasOrcamento from '@/components/orcamento/BarrasOrcamento'
import DesenhoPerfil from '@/components/DesenhoPerfil'
import { usuarioAtual } from '@/lib/auth'
import VersoesOrcamento from '@/components/orcamento/VersoesOrcamento'
import { orcamentoTravado } from '@/lib/orcamentoProposta'
import { montarRegras } from '@/lib/orcamentoSobra'
import { ajustarPesoDoPerfil, listarExtrasUsados, salvarRegrasSobra, validarSobraDoPerfil } from '@/lib/orcamentoPrecificacao'
import FluxoPrecificacaoEtapas from '@/components/orcamento/FluxoPrecificacaoEtapas'
import AjusteMaterial, { type PedidoAjuste, type RespostaAjuste } from '@/components/orcamento/AjusteMaterial'
import QuiloPorCor, { type LinhaCor } from '@/components/orcamento/QuiloPorCor'
import PrecosConferencia from '@/components/orcamento/PrecosConferencia'
import { materiaisDesatualizados } from '@/lib/orcamentoPacoteAtual'
import { supabase } from '@/lib/supabase'
import { chaveDoAjuste } from '@/lib/orcamentoAjustes'
import { opcoesDeVidro, rotuloVidro, type VidrosOrcamento } from '@/lib/orcamentoVidro'
import { chaveVidro, nomeDoVidro, precoDaTabela } from '@/lib/orcamentoPrecoAcessorio'
import { acharCor, chaveCor, corDoPerfil, quiloAjustado, quiloDaCor } from '@/lib/orcamentoCor'
import { listarCores } from '@/lib/cores'
import { lerPrecoKgAluminio } from '@/lib/configuracoesPrecificacao'
import { lerPrazosPreco, type PrazosPreco } from '@/lib/precoAlerta'
import type { Cor } from '@/lib/tipos'
import {
  ajustarMaterial,
  ajustarQuiloDaCor,
  adicionarCustoExtra,
  carregarPrecificacaoOrcamento,
  excluirComponentePrecificacao,
  gerarBasePrecificacao,
  podeValidarPreco,
  desfazerAjuste,
  desligarPadrao,
  listarMudancasMaterial,
  salvarCustoComponente,
  salvarPoliticaGeral,
  salvarPoliticaItem,
  salvarPrecosProvisorios,
  sincronizarPrecosDaTabela,
  trocarVidroDasEsquadrias,
  validarPrecos,
  type CategoriaPrecificacao,
  type ComponentePrecificacao,
  type PrecificacaoOrcamento,
  type MudancasMaterial,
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

function textoMudanca(a:{acao:string;componente_tipo:string;codigo_origem?:string|null;codigo_destino?:string|null;descricao_destino?:string|null;quantidade_override?:number|null;dados?:any}){
  const d=a.dados||{},medida=d.largura_mm?`${d.pecas||1} peça(s) de ${d.largura_mm} × ${d.altura_mm} mm`:''
  if(a.componente_tipo==='vidro')return a.acao==='remover'?'Tirou um vidro':a.acao==='adicionar'?`Incluiu vidro ${rotuloVidro(d.vidro||'')}, ${medida}`:medida?`Mudou o vidro para ${medida}`:`Trocou o vidro por ${rotuloVidro(d.vidro||'')}`
  const destino=[a.codigo_destino,a.descricao_destino].filter(Boolean).join(' ')
  return a.acao==='remover'?`Tirou ${a.codigo_origem||'um item'}`:a.acao==='adicionar'?`Incluiu ${Number(a.quantidade_override||1).toLocaleString('pt-BR')} de ${destino}`:`Trocou ${a.codigo_origem} por ${destino}`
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
  const [listaVidros,setListaVidros]=useState<{vidros:{nome:string;sugerido:number}[];liberados:VidrosOrcamento['liberados']}|null>(null)
  const [pedido,setPedido]=useState<PedidoAjuste|null>(null),[mudancas,setMudancas]=useState<MudancasMaterial>({ajustes:[],padroes:[]})
  const [podeValidar,setPodeValidar]=useState(false),[prazos,setPrazos]=useState<PrazosPreco>({perfil:90,acessorio:90,vidro:90}),[precoKg,setPrecoKg]=useState(0),[cores,setCores]=useState<Cor[]>([]),[verValores,setVerValores]=useState(false)
  const [master,setMaster]=useState(false),[usados,setUsados]=useState<{categoria:string;descricao:string;custo:number}[]>([])
  useEffect(()=>{void usuarioAtual().then(u=>setMaster(u?.role==='master'));void listarExtrasUsados().then(setUsados).catch(()=>{});void podeValidarPreco().then(v=>{setPodeValidar(v);setVerValores(v)});void lerPrazosPreco().then(setPrazos);void lerPrecoKgAluminio().then(setPrecoKg);void listarCores().then(setCores)},[])
  useEffect(()=>{if(orcamentoId)void carregar(true)},[orcamentoId])
  useEffect(()=>{const etapa=searchParams.get('etapa')||'perfis';if(ABA_IDS.has(etapa)&&etapa!==aba)setAba(etapa)},[searchParams,aba])
  useEffect(()=>{if(!searchParams.get('etapa')&&orcamentoId)router.replace(`/orcamento/${orcamentoId}/precificacao?etapa=perfis`,{scroll:false})},[orcamentoId,router,searchParams])
  async function carregar(gerarSeVazio=false){
    // Depois de um ajuste a tela continua onde estava; o carregando de tela cheia é só na abertura.
    setCarregando(gerarSeVazio||!dados);setErro('')
    let d=await carregarPrecificacaoOrcamento(orcamentoId)
    if(d&&!d.pacote&&gerarSeVazio){const g=await gerarBasePrecificacao(orcamentoId,{perdaCorteMm:0,minimoSobraReaproveitavelMm:300});if(!g.ok)setErro(g.error);d=await carregarPrecificacaoOrcamento(orcamentoId)}
    // Preço novo na tabela entra sozinho no orçamento em montagem; no enviado, só avisa.
    if(d&&gerarSeVazio){const s=await sincronizarPrecosDaTabela(d);if(s.atualizados){setMensagem(`${s.atualizados} preço(s) atualizado(s) pela tabela.`);d=await carregarPrecificacaoOrcamento(orcamentoId)}else if(s.diferentes)setMensagem(`${s.diferentes} preço(s) mudaram na tabela depois deste orçamento. Use Recalcular composição para trazer.`)}
    setDados(d)
    if(d)setMudancas(await listarMudancasMaterial(orcamentoId,[...new Set((Array.isArray(d.orcamento.itens)?d.orcamento.itens:[]).map((i:any)=>i?.tipologia_id).filter(Boolean))] as string[]).catch(()=>({ajustes:[],padroes:[]})))
    if(d){setMargemGeral(String(d.orcamento.margem_padrao_pct??40));setSobraGeral(Boolean(d.orcamento.cobrar_sobra_padrao));setPerdaCorte(String(d.pacote?.perda_corte_mm??0));setSobraMinima(String(d.pacote?.minimo_sobra_reaproveitavel_mm??300))}
    setCarregando(false)
  }
  async function agirSobra(f:()=>Promise<{ok:boolean;error?:string}>,texto:string){setOcupado(true);setErro('');setMensagem('');const r=await f().catch(()=>({ok:false,error:'Não foi possível concluir.'}));setOcupado(false);if(!r.ok){setErro((r as any).error||'Não foi possível concluir.');window.scrollTo({top:0,behavior:'smooth'});return}await carregar();setMensagem(texto)}
  async function recalcular(){setOcupado(true);setErro('');setMensagem('');const r=await gerarBasePrecificacao(orcamentoId,{perdaCorteMm:Number(perdaCorte.replace(',','.'))||0,minimoSobraReaproveitavelMm:Number(sobraMinima.replace(',','.'))||0});setOcupado(false);if(!r.ok){setErro(r.error);return}setMensagem('Otimização e precificação recalculadas.');await carregar()}
  async function salvarGeral(){setOcupado(true);const r=await salvarPoliticaGeral(orcamentoId,Number(margemGeral.replace(',','.'))||0,sobraGeral);setOcupado(false);if(!r.ok){setErro(r.error);return}setMensagem('Política geral atualizada.');await carregar()}

  const itens=Array.isArray(dados?.orcamento?.itens)?dados!.orcamento.itens:[]
  const wv=dados?.orcamento?.wvetro_fluxo?.origem==='wvetro_api',esquadrias=useMemo(()=>itens.map((x:any,i:number)=>({ref:itemRef(x,i),nome:`${i+1}. ${itemLabel(x,i)}`,tipologiaId:x?.tipologia_id||null})),[itens])
  // Só aparece vidro com preço por m²: da tabela da empresa ou da última compra conhecida.
  useEffect(()=>{if(pedido?.tipo!=='vidro'||listaVidros)return;void supabase.auth.getSession().then(({data:{session}})=>fetch('/api/orcamento/wvetro-referencias?so=vidros',{cache:'no-store',headers:{Authorization:`Bearer ${session?.access_token||''}`}})).then(r=>r.ok?r.json():null).then(j=>setListaVidros(j?.vidros?{vidros:j.vidros,liberados:j.liberados||[]}:null)).catch(()=>{})},[pedido,listaVidros])
  const nomesVidros=useMemo(()=>{
    const naTabela=new Set((dados?.vidros||[]).filter(v=>Number(v.custo_unitario)>0).map(v=>chaveVidro(v.chave))),comPreco=(listaVidros?.vidros||[]).filter(v=>v.sugerido>0||naTabela.has(chaveVidro(v.nome))).map(v=>v.nome).sort()
    const it=pedido?.modo==='trocar'?itens.find((x:any,i:number)=>itemRef(x,i)===pedido.componente?.item_ref):null
    return it?opcoesDeVidro({liberados:listaVidros?.liberados||[],comPreco},it.linha_id,it.tipologia_id).map(o=>o.chave):comPreco
  },[dados?.vidros,listaVidros,pedido,itens])
  // O que tem livre no estoque de cada perfil das barras.
  const [estoque,setEstoque]=useState<Map<string,{barras:number;retalhos:number}>|null>(null),chavesBarras=useMemo(()=>[...new Set((dados?.barras||[]).map((b:any)=>`${b.produto_id}|${chaveCor(b.cor_ref)}`))].sort().join(','),[dados?.barras])
  useEffect(()=>{if(!chavesBarras){setEstoque(null);return}let vivo=true;const chaves=chavesBarras.split(','),ids=[...new Set(chaves.map(c=>c.split('|')[0]))]
    void Promise.all([supabase.from('estoque_saldos').select('produto_id,quantidade,quantidade_reservada').in('produto_id',ids),supabase.from('estoque_sobras_perfis').select('produto_id,cor_ref').eq('status','disponivel').in('produto_id',ids)]).then(([s,r])=>{if(!vivo||s.error||r.error)return
      setEstoque(new Map(chaves.map(c=>{const [id,cor]=c.split('|');return [c,{barras:Math.max(0,(s.data||[]).filter(x=>x.produto_id===id).reduce((t,x)=>t+Number(x.quantidade||0)-Number(x.quantidade_reservada||0),0)),retalhos:(r.data||[]).filter(x=>x.produto_id===id&&chaveCor(x.cor_ref)===cor).length}]})))});return()=>{vivo=false}},[chavesBarras])
  const politicas=useMemo(()=>new Map((dados?.politicas||[]).map(p=>[p.item_ref,p])),[dados?.politicas])
  const componentesAba=useMemo(()=>{const cfg=ABAS.find(a=>a.id===aba);return (dados?.componentes||[]).filter(c=>cfg?.cats.includes(c.categoria)).filter(c=>!itemRefFiltro||String(c.item_ref||'')===itemRefFiltro)},[dados?.componentes,aba,itemRefFiltro])
  const extrasPermitidos=useMemo(()=>EXTRA_CATS.filter(x=>aba==='servicos'?['mao_obra','instalacao','pintura','terceiro'].includes(x.value):aba==='despesas'?['deslocamento','frete','consumivel','outro'].includes(x.value):false),[aba])
  const totalCusto=(dados?.politicas||[]).reduce((s,p)=>s+Number(p.custo_total||0),0)+(dados?.componentes||[]).filter(c=>!c.item_ref).reduce((s,c)=>s+Number(c.custo_total||0),0)
  const totalVenda=Number(dados?.orcamento?.valor_estimado||0)
  const margemReal=totalVenda>0?(1-totalCusto/totalVenda)*100:0
  // Perfil com custo certo não precisa mostrar valor: o preço é o do quilo da cor.
  const motivoManual=(c:ComponentePrecificacao)=>c.origem_custo==='manual'?String((c as any).referencia_custo_dados?.motivo_manual||''):''
  const esconder=(c:ComponentePrecificacao)=>aba==='perfis'&&!(verValores&&podeValidar)&&!c.custo_pendente&&Number(c.custo_unitario||0)>0
  const abaIndex=Math.max(0,ABAS.findIndex(a=>a.id===aba))
  const abaAnterior=ABAS[abaIndex-1]
  const proximaAba=ABAS[abaIndex+1]
  const vendido=orcamentoTravado(dados?.orcamento)
  const temPendencias=Boolean(dados?.pendencias?.length)
  useEffect(()=>{if((aba==='servicos'||aba==='despesas')&&extrasPermitidos.length&&!extrasPermitidos.some(x=>x.value===extra.categoria))setExtra(prev=>({...prev,categoria:extrasPermitidos[0].value}))},[aba,extrasPermitidos,extra.categoria])
  function trocarAba(id:string){if(!ABA_IDS.has(id))return;setAba(id);const filtro=itemRefFiltro?`&itemRef=${encodeURIComponent(itemRefFiltro)}`:'';router.push(`/orcamento/${orcamentoId}/precificacao?etapa=${id}${filtro}`,{scroll:false});window.setTimeout(()=>document.getElementById('fluxo-precificacao')?.scrollIntoView({behavior:'smooth',block:'start'}),0)}
  function quantidadeDaAba(id:string){const cfg=ABAS.find(a=>a.id===id);if(!cfg||id==='resumo')return null;return (dados?.componentes||[]).filter(c=>cfg.cats.includes(c.categoria)).length}
  function custoDaAba(id:string){const cfg=ABAS.find(a=>a.id===id);if(!cfg||id==='resumo')return 0;return (dados?.componentes||[]).filter(c=>cfg.cats.includes(c.categoria)).reduce((s,c)=>s+Number(c.custo_total||0),0)}

  async function mudarPoliticaItem(ref:string,patch:any){setOcupado(true);const r=await salvarPoliticaItem(orcamentoId,ref,patch);setOcupado(false);if(!r.ok)setErro(r.error);else await carregar()}
  const produtosPorId=useMemo(()=>new Map((dados?.produtos||[]).map(p=>[String(p.id),p])),[dados?.produtos])
  const tabelaDe=useCallback((c:ComponentePrecificacao)=>precoDaTabela(c,c.produto_id?produtosPorId.get(String(c.produto_id)):null,dados?.vidros||[]),[produtosPorId,dados?.vidros])
  const coresUsadas=useMemo(()=>Array.from(new Set(itens.map((i:any)=>i?.variaveis?.wvetro_cor_aluminio?corDoPerfil(i):null).filter(Boolean) as string[])).map(nome=>({nome,cor:acharCor(cores,nome)})),[itens,cores])
  // Peso e custo de cada cor somam os perfis das esquadrias dela. Contramarco é natural e fica fora do peso da cor.
  const linhasCor:LinhaCor[]=coresUsadas.map(({nome,cor})=>{
    const precos=dados?.orcamento?.precos_kg,refs=new Set(itens.map((i:any,n:number)=>i?.variaveis?.wvetro_cor_aluminio&&chaveCor(corDoPerfil(i))===chaveCor(nome)?itemRef(i,n):'').filter(Boolean))
    let kg=0,custo=0,sobraKg=0,barras=0
    for(const b of (dados?.barras||[]) as any[]){if(b.fonte_tipo!=='barra_nova'||chaveCor(b.cor_ref)!==chaveCor(nome))continue;const peso=Number(produtosPorId.get(String(b.produto_id))?.peso_kg_m||0);barras+=1;if(peso>0&&peso<50)sobraKg+=peso*Number(b.sobra_final_mm||0)/1000}
    for(const c of dados?.componentes||[]){const m=dados?.materiais.find(x=>x.id===c.material_id) as any,peso=Number(produtosPorId.get(String(c.produto_id))?.peso_kg_m||0);if(c.categoria!=='perfil'||m?.categoria==='contramarco'||!refs.has(String(c.item_ref))||c.custo_pendente||!(peso>0&&peso<50))continue;kg+=peso*Number(m?.comprimento_corte_mm||0)/1000*Number(c.quantidade||0);custo+=Number(c.custo_total||0)}
    return {chave:chaveCor(nome),nome:cor?.nome||nome,corId:cor?.id||null,tabela:quiloDaCor(cores,nome,precoKg),valor:quiloDaCor(cores,nome,precoKg,precos),ajustado:quiloAjustado(precos,nome)!==null,por:precos?.[chaveCor(nome)]?.por||null,kg,custo,sobraKg,barras}
  })
  async function salvarQuilo(l:LinhaCor,valor:number|null,sempre:boolean){setOcupado(true);setErro('');setMensagem('');const r=await ajustarQuiloDaCor(orcamentoId,{nome:l.chave,id:l.corId},valor,sempre).catch(()=>({ok:false as const,error:'Não foi possível salvar o valor do quilo.'}));if(r.ok&&sempre)setCores(await listarCores());setOcupado(false);if(!r.ok){setErro(r.error);window.scrollTo({top:0,behavior:'smooth'});return false}await carregar();setMensagem(sempre?'Quilo atualizado aqui e para os próximos orçamentos.':valor===null?'Voltou o valor da tabela.':'Quilo ajustado neste orçamento.');return true}
  function nomeItem(ref?:string|null){const i=itens.findIndex((x:any,n:number)=>itemRef(x,n)===ref);return i>=0?itemLabel(itens[i],i):'Geral'}
  async function salvarPrecos(precos:Array<{componente:ComponentePrecificacao;custo:number}>,definitivo:boolean){setOcupado(true);setErro('');setMensagem('');const r=await(definitivo?validarPrecos:salvarPrecosProvisorios)(orcamentoId,precos);setOcupado(false);if(!r.ok){setErro(r.error);window.scrollTo({top:0,behavior:'smooth'});return false}setMensagem(definitivo?'Preço validado e tabela atualizada.':'Preço provisório salvo. O orçamento pode seguir; valide antes de confirmar a venda.');await carregar();return true}
  async function editarCusto(c:ComponentePrecificacao){const atual=String(c.custo_unitario||0).replace('.',',');const valor=window.prompt(`Custo unitário de ${c.codigo||c.descricao}:`,atual);if(valor==null)return;const n=Number(valor.replace(',','.'));if(!Number.isFinite(n)||n<0)return;const motivo=window.prompt('Qual o motivo deste valor na mão?','');if(motivo==null)return;if(motivo.trim().length<3){setErro('Escreva o motivo para guardar o valor na mão.');return}const salvar=podeValidar&&c.categoria!=='perfil'&&window.confirm('Salvar este custo no catálogo para os próximos orçamentos?');setOcupado(true);const r=await salvarCustoComponente(c,n,salvar,motivo);setOcupado(false);if(!r.ok)setErro(r.error);else{setMensagem(salvar?'Custo atualizado e salvo no catálogo.':'Custo alterado somente neste orçamento.');await carregar()}}
  // Custo digitado à mão (serviço, frete) sai direto. Material passa pela janela, que pergunta onde vale.
  async function remover(c:ComponentePrecificacao){if(!c.incluido_manual&&c.item_ref){setPedido({modo:'tirar',tipo:tipoDe(c),componente:c});setErro('');return}
    if(!window.confirm(`Tirar ${c.descricao} deste orçamento?`))return;setOcupado(true);const r=await excluirComponentePrecificacao(c.id,orcamentoId);setOcupado(false);if(!r.ok)setErro(r.error);else await carregar()}
  const tipoDe=(c:ComponentePrecificacao):PedidoAjuste['tipo']=>c.categoria==='perfil'||c.categoria==='acessorio'||c.categoria==='vidro'?c.categoria:'outro'
  const corteDe=(c:ComponentePrecificacao)=>Number((dados?.materiais.find(x=>x.id===c.material_id) as any)?.comprimento_corte_mm||0)
  const desenhoDe=(c:ComponentePrecificacao)=>c.categoria==='perfil'?<DesenhoPerfil url={(produtosPorId.get(String(c.produto_id)) as any)?.foto_url} nome={[c.codigo,c.descricao].filter(Boolean).join(' · ')}/>:null
  const qtdDe=(c:ComponentePrecificacao)=>{const texto=`${Number(c.quantidade||0).toLocaleString('pt-BR',{maximumFractionDigits:3})} ${c.unidade}`;return (c.categoria==='perfil'||c.categoria==='acessorio')&&c.item_ref&&c.codigo&&c.produto_id&&!vendido?<button type="button" title="Mudar a quantidade" onClick={()=>{setErro('');setPedido({modo:'quantidade',tipo:tipoDe(c),componente:c})}} className="min-h-9 rounded-lg border px-2 font-semibold">{texto}</button>:texto}
  const alvoDe=(c:ComponentePrecificacao)=>{const m=dados?.materiais.find(x=>x.id===c.material_id) as any;return m?.wvetro_dados?.ajuste?String(m.wvetro_dados.ajuste):null}
  // O mesmo item em outras esquadrias: mesmo código, ou o mesmo vidro. O que foi incluído à mão só casa com ele mesmo.
  const iguais=(c:ComponentePrecificacao)=>alvoDe(c)?[c]:(dados?.componentes||[]).filter(x=>x.item_ref&&x.categoria===c.categoria&&!alvoDe(x)&&(c.categoria==='vidro'?nomeDoVidro(x)===nomeDoVidro(c):!!c.codigo&&x.codigo===c.codigo))
  async function confirmarAjuste(p:PedidoAjuste,r:RespostaAjuste){
    if(!dados)return
    const c=p.componente,todosRefs=itens.map((x:any,i:number)=>itemRef(x,i)),refs:string[]=p.modo==='incluir'?(r.escopo==='todas'?todosRefs:[r.ref]):r.escopo==='todas'&&c?[...new Set(iguais(c).map(x=>String(x.item_ref)))]:[r.ref]
    const alvo=c?alvoDe(c):null,paraItem=(ref:string)=>{const it=itens.find((x:any,i:number)=>itemRef(x,i)===ref);return {ref,tipologiaId:it?.tipologia_id||null,formulaId:it?.tipologia_id?dados.formulas[it.tipologia_id]?.id||null:null,alvo}}
    setOcupado(true);setErro('')
    try{
      const vidroDaEsquadria=p.tipo==='vidro'&&p.modo==='trocar'&&!alvo&&!wv,medida={largura_mm:r.largura,altura_mm:r.altura,pecas:r.pecas}
      const x=vidroDaEsquadria?await trocarVidroDasEsquadrias(orcamentoId,refs,r.vidro):await ajustarMaterial({
        orcamentoId,escopo:r.escopo==='padrao'?'padrao':'esquadrias',itens:refs.map(paraItem),tipo:p.tipo,acao:p.modo==='incluir'?'adicionar':p.modo==='tirar'?'remover':'substituir',codigoOrigem:c?.codigo||null,
        // Vidro da receita não tem código próprio: numa esquadria com mais de um, a medida diz qual é.
        alvoDescricao:c&&(p.tipo==='outro'||!c.codigo||p.tipo==='vidro'&&refs.length===1)?c.descricao:null,destino:p.modo==='quantidade'&&c?.produto_id?produtosPorId.get(String(c.produto_id))||null:r.destino,quantidade:p.modo==='quantidade'||p.modo==='incluir'&&p.tipo!=='vidro'?r.quantidade:null,comprimentoMm:p.modo==='incluir'?r.comprimento:null,
        dados:p.modo==='quantidade'?(c&&corteDe(c)>0?{alvo_corte_mm:corteDe(c)}:{}):p.tipo!=='vidro'||p.modo==='tirar'?{}:p.modo==='trocar'?{vidro:r.vidro}:p.modo==='incluir'?{vidro:r.vidro,...medida}:medida,motivo:r.motivo})
      if(!x.ok){setErro(x.error);return}
      setPedido(null);await carregar();setMensagem(r.escopo==='padrao'?'Pronto. Mudou aqui e virou padrão desta tipologia para os próximos orçamentos.':'Pronto. Materiais e preço calculados de novo.')
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível concluir.')}finally{setOcupado(false)}
  }
  async function desfazer(f:()=>Promise<{ok:boolean;error?:string}>,texto:string){setOcupado(true);setErro('');setMensagem('');const r=await f().catch(()=>({ok:false,error:'Não foi possível concluir.'}));setOcupado(false);if(!r.ok){setErro((r as any).error||'Não foi possível concluir.');return}await carregar();setMensagem(texto)}
  async function adicionarExtra(){if(!extra.descricao.trim())return;setOcupado(true);const r=await adicionarCustoExtra({orcamentoId,itemRef:extra.item_ref||null,categoria:extra.categoria,descricao:extra.descricao,quantidade:Number(extra.quantidade.replace(',','.'))||1,custoUnitario:Number(extra.custo.replace(',','.'))||0});setOcupado(false);if(!r.ok){setErro(r.error);return}void listarExtrasUsados().then(setUsados).catch(()=>{});setExtra({categoria:'mao_obra',item_ref:'',descricao:'',quantidade:'1',custo:'0'});await carregar()}

  if(carregando)return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500"><Loader2 className="animate-spin"/></div>
  if(!dados)return <div className="grid min-h-screen place-items-center bg-slate-50 text-slate-500">Orçamento não encontrado.</div>

  return <main className="min-h-screen bg-slate-50 p-4 md:p-7"><div className="mx-auto max-w-7xl space-y-5">
    <header className="flex flex-wrap items-start justify-between gap-4"><div><Link href={`/orcamento/${orcamentoId}/composicao`} className="mb-2 inline-flex items-center gap-2 text-sm text-slate-500"><ArrowLeft size={16}/> Voltar à composição</Link><div className="flex items-center gap-3"><Calculator className="text-emerald-600"/><div><h1 className="text-2xl font-bold text-slate-900">Conferência de Custos</h1><p className="text-sm text-slate-500">Orçamento #{dados.orcamento.numero||'—'} · {dados.orcamento.clientes?.nome||dados.orcamento.cliente_nome||'Cliente'} · valide todos os custos reais antes de margem e sobra.</p></div></div></div><div className="flex flex-wrap gap-2"><Link href={`/orcamento/${orcamentoId}/materiais`} className="inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm font-semibold"><FileText size={15}/> Lista de materiais</Link><Link href="/engenharia/historico-tipologias" className="rounded-xl border bg-white px-3 py-2 text-sm font-semibold">Histórico técnico</Link><button disabled={ocupado} onClick={()=>void recalcular()} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{ocupado?<Loader2 size={15} className="animate-spin"/>:<RefreshCw size={15}/>} Recalcular composição</button></div></header>
    {erro&&<div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</div>}{mensagem&&<div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{mensagem}</div>}
    <VersoesOrcamento orcamento={dados.orcamento} verCusto={podeValidar}/>
    {!vendido&&dados.orcamento.status==='rascunho'&&dados.orcamento.wvetro_fluxo?.origem!=='wvetro_api'&&materiaisDesatualizados(itens,(dados.pacote as any)?.snapshot_itens)&&<div className="flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span className="min-w-0 flex-1 basis-52">As esquadrias mudaram depois do último cálculo. Os materiais abaixo ainda são os de antes.</span><button onClick={()=>void recalcular()} disabled={ocupado} className="min-h-11 rounded-xl bg-amber-900 px-4 font-semibold text-white disabled:opacity-50">{ocupado?'Calculando…':'Calcular de novo'}</button></div>}
    <FluxoPrecificacaoEtapas orcamentoId={orcamentoId} atual="custos" pendencias={dados.pendencias}/>





    <section id="fluxo-precificacao" className="rounded-2xl border bg-white p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="font-bold text-slate-900">Sequência da precificação</h2><p className="text-xs text-slate-500">Cada bloco abaixo é uma tela do fluxo. Avance na ordem e volte sem perder o ponto em que estava.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Tela {abaIndex+1} de {ABAS.length}</span></div><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-6">{ABAS.map((etapa,i)=>{const qtd=quantidadeDaAba(etapa.id);const ativa=etapa.id===aba;const concluida=i<abaIndex;return <button key={etapa.id} type="button" onClick={()=>trocarAba(etapa.id)} className={`rounded-xl border px-3 py-2 text-left text-xs transition ${ativa?'border-emerald-500 bg-emerald-50 text-emerald-800':concluida?'border-slate-300 bg-slate-50 text-slate-700':'bg-white text-slate-500'}`}><span className="block font-bold">{concluida?'✓ ':''}{i+1}. {etapa.label}</span>{qtd!==null&&<span className="mt-0.5 block text-[10px] opacity-70">{qtd} componente(s)</span>}</button>})}</div></section>

    {aba!=='servicos'&&aba!=='despesas'&&<section className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4"><label className="min-w-0 flex-1 basis-56 text-sm font-semibold text-slate-900">Mostrar<select value={itemRefFiltro} onChange={e=>router.push(`/orcamento/${orcamentoId}/precificacao?etapa=${aba}${e.target.value?`&itemRef=${encodeURIComponent(e.target.value)}`:''}`,{scroll:false})} className="mt-1 block min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"><option value="">Todas as esquadrias do orçamento</option>{esquadrias.map((e:{ref:string;nome:string})=><option key={e.ref} value={e.ref}>{e.nome}</option>)}</select></label><Link href={`/orcamento/${orcamentoId}/materiais?modo=somado&filtro=${aba}`} className="inline-flex min-h-11 items-center rounded-xl border px-4 text-sm font-semibold">Ver somado</Link><button type="button" disabled={ocupado||!itens.length} onClick={()=>{setErro('');setPedido({modo:'incluir',tipo:aba==='perfis'?'perfil':aba==='vidros'?'vidro':'acessorio',ref:itemRefFiltro||undefined})}} className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-blue-900 px-4 text-sm font-bold text-white disabled:opacity-50"><Plus size={16}/> Incluir {aba==='perfis'?'perfil':aba==='vidros'?'vidro':'acessório'}</button></section>}

    {(mudancas.ajustes.length>0||mudancas.padroes.length>0)&&aba!=='servicos'&&aba!=='despesas'&&<details className="rounded-2xl border bg-white p-4 text-sm"><summary className="min-h-9 cursor-pointer font-bold text-slate-900">O que foi mudado ({mudancas.ajustes.length+mudancas.padroes.length})</summary><ul className="mt-2 divide-y">
      {mudancas.ajustes.map(a=><li key={chaveDoAjuste(a)} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1 basis-52 break-words">{textoMudanca(a)}<span className="block text-xs text-slate-600">{nomeItem(a.item_ref)}{a.criado_por_nome?` · ${a.criado_por_nome}`:''}</span></span><button disabled={ocupado} onClick={()=>void desfazer(()=>desfazerAjuste(orcamentoId,a),'Mudança desfeita.')} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50">Desfazer</button></li>)}
      {!wv&&mudancas.padroes.map(a=><li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span className="min-w-0 flex-1 basis-52 break-words">Padrão da empresa: {textoMudanca(a)}<span className="block text-xs text-slate-600">{itens.find((x:any)=>x?.tipologia_id===a.tipologia_id)?.configuracao_nome||'Tipologia'}{a.criado_por_nome?` · ${a.criado_por_nome}`:''}</span></span>{podeValidar&&<button disabled={ocupado} onClick={()=>{if(window.confirm('Tirar do padrão? Os próximos orçamentos voltam a usar a receita original.'))void desfazer(()=>desligarPadrao(orcamentoId,a.id),'Saiu do padrão.')}} className="min-h-11 rounded-lg border px-3 font-semibold disabled:opacity-50">Tirar do padrão</button>}</li>)}</ul></details>}

    {aba==='perfis'&&(podeValidar||linhasCor.some(l=>l.valor===null))&&<section className="rounded-2xl border bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="space-y-1 text-sm"><h2 className="font-bold text-slate-900">Alumínio por quilo</h2>{precoKg<=0&&<p className="text-red-800">Falta cadastrar o preço do quilo em Cadastro, Materiais.</p>}</div><label className="flex min-h-10 items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={verValores} onChange={e=>setVerValores(e.target.checked)} className="h-4 w-4"/> Mostrar valor de cada perfil</label></div><QuiloPorCor linhas={linhasCor} podeTabela={podeValidar} ocupado={ocupado} onSalvar={salvarQuilo} onVoltar={l=>void salvarQuilo(l,null,false)}/></section>}

    {(aba==='acessorios'||aba==='vidros')&&<><h2 className="text-lg font-bold">{ABAS.find(a=>a.id===aba)?.label}</h2><PrecosConferencia tipo={aba==='vidros'?'vidro':'acessorio'} componentes={componentesAba} tabelaDe={tabelaDe} nomeItem={nomeItem} podeValidar={podeValidar} diasAlerta={aba==='vidros'?prazos.vidro:prazos.acessorio} ocupado={ocupado} onSalvar={salvarPrecos} onTrocar={c=>{setErro('');setPedido({modo:'trocar',tipo:tipoDe(c),componente:c})}} onTamanho={c=>{setErro('');setPedido({modo:'tamanho',tipo:'vidro',componente:c})}} onRemover={c=>void remover(c)}/></>}

    {aba!=='resumo'&&aba!=='acessorios'&&aba!=='vidros'&&<section className="rounded-2xl border bg-white overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-4"><div><h2 className="font-bold">{ABAS.find(a=>a.id===aba)?.label}</h2><p className="text-xs text-slate-500">O custo adotado é o valor oficial do Atlas. Referências externas ficam separadas e nunca substituem o custo automaticamente.</p></div></div>{/* No celular e no tablet, um cartão por item. */}
      <ul className="divide-y lg:hidden">{componentesAba.map(c=>{const st=statusCusto(c);return <li key={c.id} className="flex items-start gap-3 px-4 py-3 text-sm">{desenhoDe(c)}<div className="min-w-0 flex-1"><p className="break-words font-bold text-slate-900">{[c.codigo,c.descricao].filter(Boolean).join(' · ')}</p><p className="break-words text-slate-700">{nomeItem(c.item_ref)}</p><p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-700"><span>{qtdDe(c)}{corteDe(c)>0?` de ${Math.round(corteDe(c))} mm`:''}</span><button type="button" onClick={()=>esconder(c)?podeValidar&&setVerValores(true):void editarCusto(c)} className="min-h-9 rounded-lg border px-2 font-semibold">{esconder(c)?'Pelo quilo':`${money(c.custo_unitario)} · total ${money(c.custo_total)}`}</button>{motivoManual(c)&&<span className="rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-900">Na mão: {motivoManual(c)}</span>}{(c.custo_pendente||Number(c.custo_unitario||0)<=0)&&<span className={`rounded-full px-2 py-0.5 text-xs font-bold ${st.cls}`}>{st.label}</span>}</p></div><div className="flex shrink-0 gap-1">{tipoDe(c)!=='outro'&&c.codigo&&c.item_ref&&<button type="button" onClick={()=>{setErro('');setPedido({modo:'trocar',tipo:tipoDe(c),componente:c})}} title="Trocar" aria-label={`Trocar ${c.codigo}`} className="grid h-12 w-12 place-items-center rounded-lg border text-[10px]"><Shuffle size={15}/>Trocar</button>}<button type="button" onClick={()=>void remover(c)} title="Tirar" aria-label={`Tirar ${c.codigo||c.descricao}`} className="grid h-12 w-12 place-items-center rounded-lg border text-[10px] text-red-700"><Trash2 size={15}/>Tirar</button></div></li>})}{componentesAba.length===0&&<li className="px-5 py-8 text-center text-slate-600">Nenhum componente nesta etapa.</li>}</ul>
      <div className="hidden overflow-x-auto lg:block"><table className={`w-full text-sm ${aba==='perfis'?'':'min-w-[1060px]'}`}><thead className="bg-slate-50 text-left text-xs uppercase text-slate-400"><tr><th className="px-2.5 py-3">Status</th><th className="px-2.5 py-3">Item</th><th className="px-2.5 py-3">Código / descrição</th>{aba!=='perfis'&&<th className="px-2.5 py-3">Categoria</th>}<th className="px-2.5 py-3">Qtd.</th><th className="px-2.5 py-3">Custo adotado</th><th className="px-2.5 py-3">Custo total</th>{aba!=='perfis'&&<th className="px-2.5 py-3">Referência</th>}{aba!=='perfis'&&<th className="px-2.5 py-3">Origem</th>}{aba!=='perfis'&&<th className="px-2.5 py-3">Atualizado</th>}<th className="px-2.5 py-3"></th></tr></thead><tbody className="divide-y">{componentesAba.map(c=>{const st=statusCusto(c);return <tr key={c.id} className={c.custo_pendente||Number(c.custo_unitario||0)<=0?'bg-amber-500/10':''}><td className="px-2.5 py-3"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-[10px] font-bold ${st.cls}`}>{st.label}</span></td><td className="px-2.5 py-3 text-xs">{c.item_ref?(()=>{const idx=itens.findIndex((x:any,i:number)=>itemRef(x,i)===c.item_ref);return idx>=0?itemLabel(itens[idx],idx):c.item_ref})():'Geral'}</td><td className="px-2.5 py-3"><div className="flex items-center gap-2">{desenhoDe(c)}<div><b>{c.codigo||'—'}</b><div className="max-w-[280px] text-xs text-slate-500">{c.descricao}</div></div></div></td>{aba!=='perfis'&&<td className="px-2.5 py-3 text-xs font-semibold capitalize">{String(c.categoria).replaceAll('_',' ')}</td>}<td className="px-2.5 py-3 whitespace-nowrap">{qtdDe(c)}{corteDe(c)>0&&<div className="text-xs text-slate-600">{Math.round(corteDe(c))} mm</div>}</td><td className="px-2.5 py-3"><button onClick={()=>esconder(c)?podeValidar&&setVerValores(true):void editarCusto(c)} className="whitespace-nowrap rounded-lg border px-2 py-1 font-semibold hover:bg-white">{esconder(c)?(podeValidar?'Ver':'—'):money(c.custo_unitario)}</button>{motivoManual(c)&&<details className="mt-1 max-w-[180px] text-xs text-blue-900"><summary className="cursor-pointer font-bold">ⓘ Na mão</summary>{motivoManual(c)}{(c as any).referencia_custo_dados?.valor_sistema!=null&&` · sistema: ${money((c as any).referencia_custo_dados.valor_sistema)}`}</details>}</td><td className="px-2.5 py-3 whitespace-nowrap font-semibold">{esconder(c)?'Pelo quilo':money(c.custo_total)}</td>{aba!=='perfis'&&<><td className="px-2.5 py-3 text-xs">{c.referencia_custo_valor!=null?<><b className="whitespace-nowrap">{money(c.referencia_custo_valor)}</b><div className="mt-0.5 text-[10px] text-slate-400">{c.referencia_custo_origem?String(c.referencia_custo_origem).toUpperCase():'Referência externa'}</div></>:<span className="text-slate-400">—</span>}</td><td className="px-2.5 py-3 text-xs"><b>{origemCusto(c)}</b><div className="mt-0.5 text-[10px] text-slate-400">{c.origem_custo_oficial==='atlas'?'Oficial Atlas':c.origem_custo_oficial==='manual'?'Confirmado pelo usuário':'Aguardando validação'}</div></td><td className="px-2.5 py-3 whitespace-nowrap text-xs text-slate-500">{dataHoraCurta(c.updated_at||c.created_at)}</td></>}<td className="px-2.5 py-3"><div className="flex gap-1">{(c.categoria==='perfil'||c.categoria==='acessorio')&&c.codigo&&c.item_ref&&<button onClick={()=>{setErro('');setPedido({modo:'trocar',tipo:tipoDe(c),componente:c})}} title="Trocar" aria-label={`Trocar ${c.codigo}`} className="grid h-11 w-11 place-items-center rounded-lg border bg-white"><Shuffle size={14}/></button>}<button onClick={()=>void remover(c)} title="Tirar" aria-label={`Tirar ${c.codigo||c.descricao}`} className="grid h-11 w-11 place-items-center rounded-lg border bg-white text-red-700"><Trash2 size={14}/></button></div></td></tr>})}{componentesAba.length===0&&<tr><td colSpan={11} className="px-5 py-8 text-center text-slate-400">Nenhum componente nesta etapa.</td></tr>}</tbody></table></div></section>}

    {aba==='perfis'&&<BarrasOrcamento key={dados.pacote?.id||''} barras={dados.barras} cortes={dados.cortes} perfis={produtosPorId as any} regras={(dados.pacote as any)?.regras_sobra?montarRegras((dados.pacote as any).regras_sobra):null} verCusto={podeValidar} master={master} ocupado={ocupado} vendido={vendido} nomeItem={nomeItem} hrefPlano={`/orcamento/${orcamentoId}/plano-corte`} quiloDe={cor=>precoKg>0?quiloDaCor(cores,cor,precoKg,dados.orcamento.precos_kg):null} estoque={estoque} onPeso={(id,kg,geral)=>void agirSobra(()=>ajustarPesoDoPerfil(orcamentoId,id,kg,geral),kg===null?'Voltou o peso do cadastro.':geral?'Peso corrigido no cadastro e neste orçamento.':'Peso corrigido só neste orçamento.')} onRegras={(p,padrao)=>void agirSobra(()=>salvarRegrasSobra(orcamentoId,p,padrao),'Regras salvas e barras recalculadas.')} onMinimo={(id,v)=>void agirSobra(()=>salvarRegrasSobra(orcamentoId,{minimos:{[id]:v}},false),'Menor pedaço mudado neste orçamento.')} onValidar={(id,v)=>void agirSobra(()=>validarSobraDoPerfil(orcamentoId,id,v),'Menor pedaço validado para os próximos orçamentos.')}/>}
    {(aba==='servicos'||aba==='despesas')&&<section className="rounded-2xl border bg-white p-5"><h3 className="font-bold">{aba==='servicos'?'Adicionar serviço':'Adicionar despesa'}</h3><p className="mt-1 text-xs text-slate-500">{aba==='servicos'?'Mão de obra, instalação e serviços de terceiros ficam separados dos gastos do orçamento.':'Frete, deslocamento, consumíveis e outros gastos entram aqui.'}</p><div className="mt-3 grid gap-3 md:grid-cols-5"><select value={extra.categoria} onChange={e=>setExtra({...extra,categoria:e.target.value as CategoriaPrecificacao})} className="rounded-xl border px-3 py-2 text-sm">{extrasPermitidos.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select><select value={extra.item_ref} onChange={e=>setExtra({...extra,item_ref:e.target.value})} className="rounded-xl border px-3 py-2 text-sm"><option value="">Geral do orçamento</option>{itens.map((it:any,i:number)=><option key={itemRef(it,i)} value={itemRef(it,i)}>{itemLabel(it,i)}</option>)}</select><input list="extras-usados" aria-label="Descrição" placeholder="Descrição" value={extra.descricao} onChange={e=>{const u=usados.find(x=>x.descricao===e.target.value&&extrasPermitidos.some(k=>k.value===x.categoria));setExtra({...extra,descricao:e.target.value,...(u?{categoria:u.categoria as CategoriaPrecificacao,custo:String(u.custo).replace('.',',')}:{})})}} className="rounded-xl border px-3 py-2 text-sm"/><input placeholder="Qtd." value={extra.quantidade} onChange={e=>setExtra({...extra,quantidade:e.target.value})} className="rounded-xl border px-3 py-2 text-sm"/><div className="flex gap-2"><input placeholder="Custo" value={extra.custo} onChange={e=>setExtra({...extra,custo:e.target.value})} className="min-w-0 flex-1 rounded-xl border px-3 py-2 text-sm"/><button onClick={()=>void adicionarExtra()} className="rounded-xl bg-slate-900 px-3 text-white"><Plus size={16}/></button></div></div><datalist id="extras-usados">{usados.filter(u=>extrasPermitidos.some(k=>k.value===u.categoria)).map(u=><option key={u.categoria+u.descricao} value={u.descricao}/>)}</datalist><p className="mt-2 text-xs text-slate-600">O que você lança aqui fica guardado: na próxima vez, comece a escrever e escolha na lista, já com o último valor.</p></section>}


    <section className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-3 shadow-lg lg:pr-20"><button type="button" disabled={!abaAnterior} onClick={()=>abaAnterior&&trocarAba(abaAnterior.id)} className="inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft size={16}/> Voltar</button><div className="text-center"><p className="text-xs font-bold text-slate-700">{ABAS[abaIndex].label}</p><p className="text-[10px] text-slate-400">{temPendencias?`${dados.pendencias.length} pendência(s) de custo travam a precificação final`:'Custos conferidos'}</p></div>{proximaAba?<button type="button" onClick={()=>trocarAba(proximaAba.id)} className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white">Continuar: {proximaAba.label}<ChevronRight size={16}/></button>:temPendencias?<button type="button" disabled className="rounded-xl bg-amber-100 px-4 py-2 text-sm font-bold text-amber-800">Resolva os custos para continuar</button>:<Link href={`/orcamento/${orcamentoId}/precificacao-final`} className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white">Continuar: Precificação final<ChevronRight size={16}/></Link>}</section>
  </div>

  {pedido&&<AjusteMaterial key={pedido.modo+(pedido.componente?.id||'')} pedido={pedido} esquadrias={esquadrias} comEste={pedido.componente?[...new Set(iguais(pedido.componente).map(x=>String(x.item_ref)))]:[]} produtos={dados.produtos} vidros={nomesVidros} vidroAtual={pedido.componente?nomeDoVidro(pedido.componente):String(itens.find((x:any,i:number)=>itemRef(x,i)===(pedido.ref||itemRef(itens[0],0)))?.variaveis?.vidro||'')} podePadrao={podeValidar&&!wv&&!(pedido.componente&&alvoDe(pedido.componente))} ocupado={ocupado} erro={erro} fechar={()=>{setPedido(null);setErro('')}} confirmar={r=>void confirmarAjuste(pedido,r)}/>}
  </main>
}