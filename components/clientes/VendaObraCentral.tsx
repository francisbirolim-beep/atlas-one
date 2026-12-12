'use client'

import VendaBarrasWVetro from '@/components/clientes/VendaBarrasWVetro'
import ObraEntradasManuais from '@/components/clientes/ObraEntradasManuais'
import VendaListaCompraWVetro from '@/components/clientes/VendaListaCompraWVetro'
import VendaPreparacaoCompra from '@/components/clientes/VendaPreparacaoCompra'
import VendaListaCorteWVetro from '@/components/clientes/VendaListaCorteWVetro'
import VendaCotacoesIA from '@/components/clientes/VendaCotacoesIA'
import VendaCotacaoItensModal from '@/components/clientes/VendaCotacaoItensModal'
import VendaTipologiasMateriais from '@/components/clientes/VendaTipologiasMateriais'
import VendaMateriaisTipologiasResumo from '@/components/clientes/VendaMateriaisTipologiasResumo'
import VendaConferenciaDocumentalWVetro from '@/components/clientes/VendaConferenciaDocumentalWVetro'
import VendaMedidaFinal from '@/components/clientes/VendaMedidaFinal'
import VendaMedidaStatus from '@/components/clientes/VendaMedidaStatus'
import {gruposItensEmEtapa, urlPdfCardCotacao, progressoLotesCotacao, ETAPAS_COTACAO, type EtapaCotacao} from '@/lib/cotacaoEtapas'
import { confirmarMovimentoKanban } from '@/lib/kanbanConfirmacao'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowLeft, Building2, CheckCircle2, ChevronRight, CircleDollarSign, ClipboardList, Factory,
  ArrowRight, Boxes, FileDown, FileText, GripVertical, ImageIcon, Loader2, PackageCheck, Pencil, Plus, Receipt, RefreshCw, Replace, RotateCcw, ShoppingCart, Trash2, Wallet, Wrench, X
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { registrarRecebimentoVendaComDesconto } from '@/lib/cliente360Recebimentos'
import { FORMAS_RECEBIMENTO, rotuloFormaRecebimento, type DetalheFormaRecebimento } from '@/lib/recebimentoFormas'
import { adicionarDocumentoCliente } from '@/lib/cliente360'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { lerAcessoUsuarioConfig } from '@/lib/acessoUsuario'
import { adicionarMaterialManual, ajustarMaterial, excluirMaterialDoPacote, gerarPacoteTecnico, recalcularAproveitamentoPacote } from '@/lib/materialPlanejamento'
import VendaProducaoDetalhada from '@/components/clientes/VendaProducaoDetalhada'
import VendaProducaoKanbanPreview from '@/components/clientes/VendaProducaoKanbanPreview'
import VendaLiberacaoOrdens from '@/components/clientes/VendaLiberacaoOrdens'
import VendaVincularObra from '@/components/clientes/VendaVincularObra'
import VendaKanbanObra from '@/components/clientes/VendaKanbanObra'
import VendaInstalacaoDetalhada from '@/components/clientes/VendaInstalacaoDetalhada'
import VendaFinanceiroHaver from '@/components/clientes/VendaFinanceiroHaver'
import VendaNotasRecibos from '@/components/clientes/VendaNotasRecibos'
import VendaCmvPainel from '@/components/clientes/VendaCmvPainel'
import { avaliarFluxoVenda, type InstalacaoResumo } from '@/lib/vendaFluxoResumo'
import { refItemProducaoInstalacao } from '@/lib/vendaInstalacaoProducao'
import { custoRealCompraConfirmada } from '@/lib/vendaCmvRegras'
import { custoRevisado } from '@/lib/vendaCmvRevisao'
import { ABAS_OBRA_PADRAO, ORDEM_ABAS_OBRA_PADRAO, lerOrdemAbasObra, salvarOrdemAbasObra, normalizarOrdemAbasObra, moverAbaObra, type AbaObraId } from '@/lib/ordemAbasObra'

type Venda = {
  id:string
  numero?:number|null
  orcamento_id:string
  cliente_id:string
  obra_id?:string|null
  valor_venda?:number|null
  custo_previsto?:number|null
  status?:string|null
  confirmado_em?:string|null
  confirmado_por_nome?:string|null
  itens_snapshot?:any[]|null
  config_snapshot?:{wvetro_historico?:{numero?:string;historico_id?:string;valor_historico?:number;tipo?:string}}|null
}
type Cliente = { id:string; nome:string; cidade?:string|null }
type Obra = { id:string; numero?:number|null; nome:string; status?:string|null; previsao_entrega?:string|null }
type Orcamento = {
  id:string; numero?:number|null; valor_estimado?:number|null; custo_estimado?:number|null;
  status?:string|null; itens?:any[]|null; wvetro_fluxo?:{numero?:string|null;origem?:string|null}|null
}
type Conta = { id:string; venda_obra_id?:string|null; valor?:number|null; valor_pago?:number|null; valor_desconto?:number|null; status?:string|null; vencimento?:string|null; documento?:string|null; parcela?:number|null; total_parcelas?:number|null }
type Compra = { id:string; produto_id?:string|null; descricao?:string|null; categoria?:string|null; quantidade?:number|null; unidade?:string|null; status?:string|null; recebido_em?:string|null; observacoes?:string|null; created_at:string }
type ProdutoCompra = { id:string; codigo?:string|null; nome?:string|null; foto_url?:string|null; categoria?:string|null }
type CotacaoCompra = { id:string; necessidade_id:string; fornecedor_id?:string|null; preco_unitario?:number|null; frete?:number|null; prazo_dias?:number|null; previsao_entrega?:string|null; selecionada?:boolean|null }
type FornecedorCompra = { id:string; nome:string }
type Ordem = { id:string; numero?:number|null; titulo?:string|null; item_ref?:string|null; quantidade?:number|null; status?:string|null; created_at:string; tipo_producao?:string|null; item_snapshot?:Record<string,any>|null; largura_mm?:number|null; altura_mm?:number|null; bloqueada?:boolean|null; bloqueio_motivo?:string|null }
type SetorItem = { id:string; coluna_id:string; titulo?:string|null; atualizado_em?:string|null }
type SetorColuna = { id:string; setor_id:string; nome:string; ordem:number }
type Documento = { id:string; obra_id?:string|null; titulo:string; nome_arquivo?:string|null; url:string; created_at:string; tipo?:string|null }
type AjusteRecebimento = { id:string; recebimento_original_id:string; recebimento_substituto_id?:string|null; acao:'cancelar'|'alterar'; motivo:string; usuario_nome:string; created_at:string; antes?:{alocacoes?:Array<{tipo:string;valor:number}>} }
type RevisaoDesconto = { id:string; antes?:{valor_venda?:number}; depois?:{valor_venda?:number}; justificativa?:string; criado_por_nome?:string; created_at?:string }
type EdicaoRecebimento = { id:string; valorEsperado:number; acao:'alterar'|'cancelar'; pagamentos:Array<{forma:string;valor:string;parcelas:string}>; desconto:string; data:string; referencia:string; observacoes:string; motivo:string }
type RecebimentoVenda = { id:string; data_recebimento?:string|null; valor?:number|null; valor_desconto?:number|null; desconto?:number|null; forma?:string|null; formas?:DetalheFormaRecebimento[]; cartao_parcelas?:number|null; referencia?:string|null; observacoes?:string|null; status?:string|null; criado_por_nome?:string|null; created_at?:string|null }
type MaterialTecnico = { id:string; produto_id?:string|null; categoria:string; codigo?:string|null; descricao:string; unidade:string; quantidade_tecnica?:number|null; quantidade_ajustada?:number|null; comprimento_corte_mm?:number|null; comprimento_barra_mm?:number|null; cor_ref?:string|null; item_ref?:string|null; origem_calculo?:string|null; status_calculo?:string|null; status_compra?:string|null; status_compra_atualizado_em?:string|null; incluido_manual?:boolean|null; justificativa_ajuste?:string|null; custo_wvetro?:number|null; venda_wvetro?:number|null; wvetro_dados?:Record<string,any>|null }
type SeparacaoMaterial = { id:string; material_id?:string|null; produto_id?:string|null; tipo_origem?:string|null; quantidade?:number|null; comprimento_disponivel_mm?:number|null; comprimento_utilizado_mm?:number|null; status?:string|null; observacoes?:string|null }
type ProdutoMaterial = { id:string; codigo?:string|null; nome?:string|null; unidade?:string|null; tamanho_barra_mm?:number|null; foto_url?:string|null; categoria?:string|null }
type ItemPdfCompra = { material_id:string; necessidade_id:string; codigo?:string; descricao:string; quantidade_necessaria?:number; quantidade_documento?:number|null; unidade?:string; unidade_documento?:string; valor_unitario?:number|null; confianca:number; observacao?:string; origem?:string; validacao:'sugerido_comprado'|'pendente_validacao' }
type DadosPedidoCompra = { numero?:string|null; valor_total?:number|null; prazo_entrega?:string|null; previsao_entrega?:string|null; observacoes?:string|null }
type AnalisePdfCompra = {
  arquivo:{nome:string;tamanho:number;paginas?:number|null}
  fornecedor?:{id?:string|null;nome:string;cnpj?:string|null;origem?:string}|null
  pedido?:DadosPedidoCompra|null
  itens:ItemPdfCompra[]
  sugeridos:ItemPdfCompra[]
  pendencias:Array<{texto?:string;motivo?:string}>
  faltando:Array<{material_id:string;necessidade_id:string;codigo?:string;descricao:string;quantidade_necessaria?:number;unidade?:string}>
  resumo:{materiaisCategoria:number;identificados:number;sugeridosComprados:number;pendentesValidacao:number;aindaNaoIdentificados:number}
  ia?:{utilizada:boolean;erro?:string|null}
  documentoUrl?:string|null
  documentoId?:string|null
}

type LoteCotacao = {
  id:string;venda_obra_id:string;pacote_id:string;categoria:'perfil'|'acessorios'|'vidro'|'outros'
  status:string;quantidade_itens:number;versao:number;itens:Array<{material_id:string;codigo:string|null;descricao:string;unidade:string;quantidade_cotar:number;cor?:string|null;comprimento_corte_mm?:number|null;status_etapa?:string|null;grupo_card_id?:string|null}>
  gerado_por_nome?:string|null;created_at:string;updated_at:string
}
type Aba=AbaObraId
interface Props{clienteId:string;vendaId:string}

function moeda(v?:number|null){return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function numeroEntrada(v:string){
  let s=String(v||'').trim().replace(/[^0-9,.-]/g,'')
  if(!s)return 0
  if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'')
  else if(s.includes(','))s=s.replace(/\./g,'').replace(',','.')
  const n=Number(s)
  return Number.isFinite(n)?n:0
}
function dataBR(v?:string|null){if(!v)return '—';const d=new Date(v.length===10?`${v}T12:00:00`:v);return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('pt-BR')}
function dataHoraBR(v?:string|null){if(!v)return '—';const d=new Date(v);return Number.isNaN(d.getTime())?'—':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'})}
function dataInputLocal(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function status(v?:string|null){return v?v.replace(/_/g,' ').replace(/^./,s=>s.toUpperCase()):'—'}
function pct(parte:number,total:number){return total>0?Math.min(100,Math.max(0,(parte/total)*100)):0}
function numeroOrcamento(o?:Orcamento|null){return o?.wvetro_fluxo?.numero||o?.numero||'—'}
function numeroFonteWVetro(v?:Venda|null,o?:Orcamento|null){return String(v?.config_snapshot?.wvetro_historico?.numero||o?.wvetro_fluxo?.numero||'').trim()}
function finalizada(v?:string|null){return ['concluido','concluida','concluído','concluída','finalizado','finalizada','produzido','pronto','recebido'].includes(String(v||'').toLowerCase())}
function compraEfetivada(v?:string|null){return ['aprovado','pedido_emitido','aguardando_entrega','recebido'].includes(String(v||'').toLowerCase())}
function categoriaMaterial(v?:string|null):'perfil'|'vidro'|'acessorios'|'outros'{
  const s=String(v||'').toLocaleLowerCase('pt-BR')
  if(s.includes('perfil'))return 'perfil'
  if(s.includes('vidro'))return 'vidro'
  if(s.includes('acess'))return 'acessorios'
  return 'outros'
}
function progressoItens(lista:Compra[], predicado:(item:Compra)=>boolean){
  return lista.length ? (lista.filter(predicado).length/lista.length)*100 : 0
}
function rotuloCategoria(cat:'perfil'|'vidro'|'acessorios'|'outros'){
  return cat==='perfil'?'Perfil':cat==='vidro'?'Vidro':cat==='acessorios'?'Acessórios':'Outros'
}
function categoriaMaterialTecnico(v?:string|null):'perfil'|'vidro'|'acessorios'|'outros'{
  const s=String(v||'').toLowerCase()
  if(s==='perfil'||s==='contramarco')return 'perfil'
  if(s==='acessorio')return 'acessorios'
  if(s==='vidro')return 'vidro'
  return 'outros'
}
function temaCategoria(cat:'perfil'|'vidro'|'acessorios'|'outros'){
  if(cat==='perfil')return {borda:'border-blue-300',fundo:'bg-blue-50/50',texto:'text-blue-700',barra:'bg-blue-600'}
  if(cat==='acessorios')return {borda:'border-violet-300',fundo:'bg-violet-50/50',texto:'text-violet-700',barra:'bg-violet-600'}
  if(cat==='vidro')return {borda:'border-cyan-300',fundo:'bg-cyan-50/50',texto:'text-cyan-700',barra:'bg-cyan-600'}
  return {borda:'border-amber-300',fundo:'bg-amber-50/50',texto:'text-amber-700',barra:'bg-amber-500'}
}
function imagemWvetroMaterial(material?:MaterialTecnico|null){
  const d=material?.wvetro_dados||{}
  const candidatos=[d.imagem_atlas_url,d.imagemAtlasUrl,d.imagem_url,d.image_url,d.foto_url,d.fotoUrl]
  return candidatos.find((v:any)=>typeof v==='string'&&v.trim())||null
}
function dadosCompra(item:Compra){
  const obs=String(item.observacoes||'')
  const pegar=(rotulo:string)=>{
    const re=new RegExp(rotulo+'\\s*:\\s*([^\\n]+)','gi')
    const matches=[...obs.matchAll(re)]
    return matches.length?matches[matches.length-1][1].trim():null
  }
  const valorTexto=pegar('Valor(?: total)?')
  return {
    fornecedor:pegar('Fornecedor'),
    pedido:pegar('Pedido|N(?:ú|u)mero do pedido|Pedido fornecedor'),
    prazo:pegar('Prazo|Prazo de entrega'),
    documento:pegar('Documento'),
    documentoUrl:pegar('Documento URL'),
    valor:valorTexto?numeroEntrada(valorTexto):null,
    previsaoEntrega:pegar('Previsão|Previsao'),
  }
}

function ItemCompraVisual({codigo,descricao,imagem,imagemObrigatoria}:{codigo?:string|null;descricao:string;imagem?:string|null;imagemObrigatoria:boolean}){
  return <div className="flex min-w-[250px] items-center gap-3">
    <div className={`grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border bg-white ${!imagem&&imagemObrigatoria?'border-amber-300':'border-slate-200'}`}>
      {imagem?<img src={imagem} alt={descricao} className="h-full w-full object-contain p-1"/>:<ImageIcon size={18} className={imagemObrigatoria?'text-amber-400':'text-slate-300'}/>}
    </div>
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-600">{codigo||'Sem código'}</span>
        {!imagem&&imagemObrigatoria&&<span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">Imagem pendente</span>}
      </div>
      <b className="mt-1 block text-sm text-slate-800">{descricao}</b>
      {!imagem&&imagemObrigatoria&&<p className="mt-0.5 text-[10px] text-amber-700">Cadastrar imagem no produto técnico.</p>}
    </div>
  </div>
}

function Kpi({titulo,valor,detalhe,destaque,acao}:{titulo:string;valor:string;detalhe?:string;destaque?:boolean;acao?:ReactNode}){
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{titulo}</p>
    <p className={`mt-1 text-xl font-bold ${destaque?'text-brand-teal':'text-slate-900'}`}>{valor}</p>
    {detalhe&&<p className="mt-1 text-xs text-slate-500">{detalhe}</p>}
    {acao&&<div className="mt-2">{acao}</div>}
  </div>
}
function Progresso({titulo,valor,detalhe,ativo,onClick}:{titulo:string;valor:number;detalhe:string;ativo?:boolean;onClick:()=>void}){
  return <button type="button" onClick={onClick} className={`rounded-xl border bg-white p-3 text-left transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-sm ${ativo?'border-blue-500 ring-2 ring-blue-100':'border-slate-200'}`}>
    <div className="flex items-center justify-between gap-2"><b className="text-sm text-slate-800">{titulo}</b><span className="flex items-center gap-1 text-xs font-bold text-slate-500">{Math.round(valor)}% <ChevronRight size={13}/></span></div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-brand-teal" style={{width:`${valor}%`}}/></div>
    <p className="mt-2 text-[11px] text-slate-500">{detalhe}</p>
  </button>
}
function Box({titulo,children}:{titulo:string;children:React.ReactNode}){
  return <section className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-slate-800">{titulo}</h2></div><div className="p-5">{children}</div></section>
}

export default function VendaObraCentral({clienteId,vendaId}:Props){
  const [venda,setVenda]=useState<Venda|null>(null)
  const [cliente,setCliente]=useState<Cliente|null>(null)
  const [obra,setObra]=useState<Obra|null>(null)
  const [orcamento,setOrcamento]=useState<Orcamento|null>(null)
  const [contas,setContas]=useState<Conta[]>([])
  const [realizadoCmvManual,setRealizadoCmvManual]=useState(0)
  const [previsaoCmvRevisada,setPrevisaoCmvRevisada]=useState<{vendaId:string;valor:number|null}|null>(null)
  const [compras,setCompras]=useState<Compra[]>([])
  const [lotesCotacao,setLotesCotacao]=useState<LoteCotacao[]>([])
  const [movendoLoteId,setMovendoLoteId]=useState<string|null>(null)
  const [cardCotacaoAberto,setCardCotacaoAberto]=useState<{loteId:string;etapa:EtapaCotacao;grupoId:string}|null>(null)
  const [emitindoCotacao,setEmitindoCotacao]=useState(false)
  const [produtosCompras,setProdutosCompras]=useState<Record<string,ProdutoCompra>>({})
  const [cotacoesCompras,setCotacoesCompras]=useState<CotacaoCompra[]>([])
  const [fornecedoresCompras,setFornecedoresCompras]=useState<Record<string,FornecedorCompra>>({})
  const [ordens,setOrdens]=useState<Ordem[]>([])
  const [instalacoes,setInstalacoes]=useState<InstalacaoResumo[]>([])
  const [setorItens,setSetorItens]=useState<SetorItem[]>([])
  const [setorColunas,setSetorColunas]=useState<Record<string,SetorColuna>>({})
  const [documentos,setDocumentos]=useState<Documento[]>([])
  const [recebimentosVenda,setRecebimentosVenda]=useState<RecebimentoVenda[]>([])
  const [idsReciboSelecionados,setIdsReciboSelecionados]=useState<string[]>([])
  const [ultimoReciboIdVenda,setUltimoReciboIdVenda]=useState<string|null>(null)
  useEffect(()=>{setIdsReciboSelecionados([]);setUltimoReciboIdVenda(null)},[vendaId])
  const [ajustesRecebimentos,setAjustesRecebimentos]=useState<AjusteRecebimento[]>([])
  const [revisoesDesconto,setRevisoesDesconto]=useState<RevisaoDesconto[]>([])
  const [edicaoRecebimento,setEdicaoRecebimento]=useState<EdicaoRecebimento|null>(null)
  const [salvandoAjuste,setSalvandoAjuste]=useState(false)
  const [ehMaster,setEhMaster]=useState(false)
  const [podeCancelarRecebimento,setPodeCancelarRecebimento]=useState(false)
  const [podeDescontoGeral,setPodeDescontoGeral]=useState(false)
  const [descontoGeral,setDescontoGeral]=useState('')
  const [motivoDesconto,setMotivoDesconto]=useState('')
  const [salvandoDesconto,setSalvandoDesconto]=useState(false)
  const [mensagemFinanceira,setMensagemFinanceira]=useState('')

  const [materiaisTecnicos,setMateriaisTecnicos]=useState<MaterialTecnico[]>([])
  const [sincronizacaoListaCompraKey,setSincronizacaoListaCompraKey]=useState(0)
  const [separacoesMateriais,setSeparacoesMateriais]=useState<SeparacaoMaterial[]>([])
  const [produtosMateriais,setProdutosMateriais]=useState<Record<string,ProdutoMaterial>>({})
  const [categoriaMaterialAberta,setCategoriaMaterialAberta]=useState<'perfil'|'acessorios'|'vidro'|'outros'>('perfil')
  const [ocupadoMateriais,setOcupadoMateriais]=useState(false)
  const [pacoteTecnicoId,setPacoteTecnicoId]=useState<string|null>(null)
  const [sincronizandoMateriais,setSincronizandoMateriais]=useState(false)
  const [mensagemMateriais,setMensagemMateriais]=useState('')
  const [selecionadosMateriais,setSelecionadosMateriais]=useState<string[]>([])
  const [materialArrastandoId,setMaterialArrastandoId]=useState<string|null>(null)
  const [colunaArrasteSobre,setColunaArrasteSobre]=useState<'faltas'|'cotacao'|'comprado'|'entrega'|'recebido'|null>(null)
  const [filtroSituacaoMaterial,setFiltroSituacaoMaterial]=useState<'todos'|'faltas'|'cotacao'|'comprado'|'entrega'|'recebido'>('todos')
  const [analisandoPdfCompra,setAnalisandoPdfCompra]=useState(false)
  const [analisePdfCompra,setAnalisePdfCompra]=useState<AnalisePdfCompra|null>(null)
  const [selecionadosPdfCompra,setSelecionadosPdfCompra]=useState<string[]>([])
  const inputPdfCompraRef=useRef<HTMLInputElement>(null)
  const listaMateriaisRef=useRef<HTMLDivElement>(null)
  const tentouMaterializarVenda=useRef<string|null>(null)
  const [aba,setAba]=useState<Aba>('visao')
  const [ordemAbas,setOrdemAbas]=useState<Aba[]>([...ORDEM_ABAS_OBRA_PADRAO])
  const [organizandoAbas,setOrganizandoAbas]=useState(false)
  const [abaArrastando,setAbaArrastando]=useState<Aba|null>(null)
  const [abaDestino,setAbaDestino]=useState<Aba|null>(null)
  const [usuarioOrdemAbasId,setUsuarioOrdemAbasId]=useState<string|null>(null)
  const [erroSalvarAbas,setErroSalvarAbas]=useState(false)
  const [abrirEdicaoValorVenda,setAbrirEdicaoValorVenda]=useState(false)
  useEffect(()=>{
    if(new URLSearchParams(window.location.search).get('aba')==='medida-final')setAba('medida-final')
  },[vendaId])
  const [editorCortesAberto,setEditorCortesAberto]=useState(false)
  const [painelEtapa,setPainelEtapa]=useState<'financeiro'|'compras'|'mercadoria'|'producao'|'instalacao'|'venda'|null>(null)
  const [categoriaAberta,setCategoriaAberta]=useState<'perfil'|'vidro'|'acessorios'|'outros'>('perfil')
  const [comprasColunasExpandidas,setComprasColunasExpandidas]=useState<string[]>([])
  const [carregando,setCarregando]=useState(true)
  const [erro,setErro]=useState('')
  const [modalRecebimento,setModalRecebimento]=useState(false)
  const [salvando,setSalvando]=useState(false)
  const salvandoRecebimentoRef=useRef(false)
  const [preparandoFluxo,setPreparandoFluxo]=useState(false)
  const [mensagemFluxo,setMensagemFluxo]=useState('')
  const [recebimento,setRecebimento]=useState({pagamentos:[{forma:'pix',valor:'',parcelas:''}],desconto:'',data:dataInputLocal(new Date()),referencia:'',observacoes:''})

  useEffect(()=>{
    let ativo=true
    void (async()=>{
      try{
        const u=await usuarioAtual()
        if(!ativo)return
        const master=u?.role==='master'
        setEhMaster(master)
        setPodeCancelarRecebimento(master)
        setPodeDescontoGeral(master)
        if(master||!u)return
        const acesso=await lerAcessoUsuarioConfig(u)
        if(ativo)setPodeCancelarRecebimento(acesso.acoes?.['financeiro.recebimento.cancelar']==='edicao')
        const token=await tokenAtual()
        if(!token||!ativo)return
        const resposta=await fetch('/api/vendas/financeiro/permissao-desconto-geral',{
          headers:{Authorization:`Bearer ${token}`},cache:'no-store',
        })
        if(!resposta.ok||!ativo)return
        const dados=await resposta.json()
        if(ativo)setPodeDescontoGeral(dados.permitido===true)
      }catch{if(ativo)setPodeDescontoGeral(false)}
    })()
    return()=>{ativo=false}
  },[])

  useEffect(()=>{
    let ativo=true
    void usuarioAtual().then(u=>{if(ativo){
      setUsuarioOrdemAbasId(u?.id||null)
      setOrdemAbas(u?.id?lerOrdemAbasObra(u.id):[...ORDEM_ABAS_OBRA_PADRAO])
    }})
    return()=>{ativo=false}
  },[])

  useEffect(()=>{
    tentouMaterializarVenda.current=null
    void carregar()
  },[vendaId,clienteId])

  useEffect(()=>{
    let ativo=true
    setRealizadoCmvManual(0)
    void (async()=>{
      try{
        const token=await tokenAtual()
        if(!token)return
        const resposta=await fetch('/api/vendas/cmv?vendaId='+encodeURIComponent(vendaId),{headers:{Authorization:'Bearer '+token},cache:'no-store'})
        if(!resposta.ok)return
        const dados=await resposta.json()
        if(ativo){
          setRealizadoCmvManual(((dados.lancamentos||[]) as {valor:number;etapa_cmv?:string}[])
            .filter(l=>l.etapa_cmv!=='recebido').reduce((s,l)=>s+Number(l.valor||0),0))
          // Uma única fonte para o cartão superior e a aba Custos: aplica as correções humanas auditadas.
          setPrevisaoCmvRevisada({vendaId,valor:dados.previsto?custoRevisado(dados.previsto,dados.revisoes||{},'total'):null})
        }
      }catch{}
    })()
    return ()=>{ativo=false}
  },[vendaId])

  useEffect(()=>{
    if(carregando||!venda||pacoteTecnicoId||sincronizandoMateriais)return
    if(tentouMaterializarVenda.current===venda.id)return
    tentouMaterializarVenda.current=venda.id
    void sincronizarMateriaisWVetro(true)
  },[carregando,venda?.id,pacoteTecnicoId])

  // A aba de materiais usa a mesma composição das tipologias. Recarregue ao
  // entrar na aba ou voltar para a janela, sem materializar ou sobrescrever dados.
  useEffect(()=>{
    if(aba!=='materiais'||!pacoteTecnicoId)return
    let ativo=true
    const recarregar=()=>{
      if(!ativo)return
      void atualizarComposicaoTipologia().catch((e:unknown)=>{
        if(ativo)setMensagemMateriais(e instanceof Error?e.message:'Falha ao recarregar materiais.')
      })
    }
    recarregar()
    const aoFoco=()=>recarregar()
    const aoVisivel=()=>{if(document.visibilityState==='visible')recarregar()}
    window.addEventListener('focus',aoFoco)
    document.addEventListener('visibilitychange',aoVisivel)
    return()=>{ativo=false;window.removeEventListener('focus',aoFoco);document.removeEventListener('visibilitychange',aoVisivel)}
  },[aba,pacoteTecnicoId])

  async function atualizarComposicaoTipologia(){
    if(!pacoteTecnicoId)return
    const mt=await supabase.from('pacote_tecnico_materiais')
      .select('id,produto_id,categoria,codigo,descricao,unidade,quantidade_tecnica,quantidade_ajustada,comprimento_corte_mm,comprimento_barra_mm,cor_ref,item_ref,origem_calculo,status_calculo,status_compra,status_compra_atualizado_em,incluido_manual,justificativa_ajuste,custo_wvetro,venda_wvetro,wvetro_dados')
      .eq('pacote_id',pacoteTecnicoId).eq('excluido',false).order('categoria').order('ordem')
    if(mt.error)throw Error('Não foi possível atualizar os materiais: '+mt.error.message)
    const atuais=(mt.data||[]) as MaterialTecnico[]
    const ids=[...new Set(atuais.map(m=>m.produto_id).filter(Boolean))] as string[]
    if(ids.length){
      const pr=await supabase.from('produtos').select('id,codigo,nome,unidade,tamanho_barra_mm,foto_url,categoria').in('id',ids)
      if(pr.error)throw Error('Não foi possível atualizar as imagens: '+pr.error.message)
      setProdutosMateriais(Object.fromEntries(((pr.data||[]) as ProdutoMaterial[]).map(x=>[x.id,x])))
    }else setProdutosMateriais({})
    setMateriaisTecnicos(atuais)
  }

  async function carregar(){
    setCarregando(true);setErro('')
    const vr=await supabase.from('vendas_obras').select('id,numero,orcamento_id,cliente_id,obra_id,valor_venda,custo_previsto,status,confirmado_em,confirmado_por_nome,itens_snapshot,config_snapshot').eq('id',vendaId).eq('cliente_id',clienteId).is('excluida_em',null).maybeSingle()
    if(vr.error||!vr.data){setErro('Venda não encontrada para este cliente.');setCarregando(false);return}
    const v=vr.data as Venda; setVenda(v)
    // Cada lote é uma solicitação de cotação por categoria, independente de compra aprovada.
    try{
      const token=await tokenAtual()
      if(token){
        const resp=await fetch('/api/vendas/cotacoes-lotes?vendaId='+encodeURIComponent(v.id),
          {headers:{Authorization:'Bearer '+token},cache:'no-store'})
        if(resp.ok){
          const json=await resp.json()
          setLotesCotacao((json.lotes||[]) as LoteCotacao[])
        }
      }
    }catch{/* Mantém a venda acessível quando a consulta de cotação estiver indisponível. */}

    const [cr,or,co,op,si,ii]=await Promise.all([
      supabase.from('clientes').select('id,nome,cidade').eq('id',v.cliente_id).maybeSingle(),
      supabase.from('orcamentos').select('id,numero,valor_estimado,custo_estimado,status,itens,wvetro_fluxo').eq('id',v.orcamento_id).maybeSingle(),
      supabase.from('financeiro_contas_receber').select('id,venda_obra_id,valor,valor_pago,valor_desconto,status,vencimento,documento,parcela,total_parcelas').eq('venda_obra_id',v.id).order('vencimento',{ascending:true}),
      supabase.from('ordens_producao').select('id,numero,titulo,item_ref,quantidade,quantidade_produzida,status,created_at,tipo_producao,item_snapshot,largura_mm,altura_mm,bloqueada,bloqueio_motivo').eq('venda_obra_id',v.id).order('created_at',{ascending:true}),
      supabase.from('setor_kanban_itens').select('id,coluna_id,titulo,atualizado_em').eq('orcamento_id',v.orcamento_id),
      supabase.from('venda_instalacao_itens').select('id,item_ref,status,quantidade,quantidade_instalada,pendencia,checklist').eq('venda_obra_id',v.id),
    ])

    if(cr.data)setCliente(cr.data as Cliente)
    if(or.data)setOrcamento(or.data as Orcamento)
    setContas((co.data||[]) as Conta[])
    setOrdens((op.data||[]) as Ordem[])
    setInstalacoes((ii.data||[]) as InstalacaoResumo[])
    setSetorItens((si.data||[]) as SetorItem[])

    const pacoteResp=await supabase.from('pacotes_tecnicos').select('id').eq('orcamento_id',v.orcamento_id).neq('status','substituido').order('created_at',{ascending:false}).limit(1).maybeSingle()
    if(pacoteResp.data?.id){
      setPacoteTecnicoId(pacoteResp.data.id)
      const [mt,sep]=await Promise.all([
        supabase.from('pacote_tecnico_materiais').select('id,produto_id,categoria,codigo,descricao,unidade,quantidade_tecnica,quantidade_ajustada,comprimento_corte_mm,comprimento_barra_mm,cor_ref,item_ref,origem_calculo,status_calculo,status_compra,status_compra_atualizado_em,incluido_manual,justificativa_ajuste,custo_wvetro,venda_wvetro,wvetro_dados').eq('pacote_id',pacoteResp.data.id).eq('excluido',false).order('categoria').order('ordem'),
        supabase.from('pacote_tecnico_separacoes').select('id,material_id,produto_id,tipo_origem,quantidade,comprimento_disponivel_mm,comprimento_utilizado_mm,status,observacoes').eq('pacote_id',pacoteResp.data.id).neq('status','cancelado'),
      ])
      const materiais=(mt.data||[]) as MaterialTecnico[]
      setMateriaisTecnicos(materiais)
      setSeparacoesMateriais((sep.data||[]) as SeparacaoMaterial[])
      const materialProdutoIds=[...new Set(materiais.map(m=>m.produto_id).filter(Boolean))] as string[]
      if(materialProdutoIds.length){
        const pr=await supabase.from('produtos').select('id,codigo,nome,unidade,tamanho_barra_mm,foto_url,categoria').in('id',materialProdutoIds)
        setProdutosMateriais(Object.fromEntries(((pr.data||[]) as ProdutoMaterial[]).map(p=>[p.id,p])))
      }else setProdutosMateriais({})
    }else{
      setPacoteTecnicoId(null)
      setMateriaisTecnicos([])
      setSeparacoesMateriais([])
      setProdutosMateriais({})
    }

    const contasBase=((co.data||[]) as Conta[])
    const contaIds=contasBase.map(x=>x.id)
    const aloc=contaIds.length
      ?await supabase.from('financeiro_recebimento_alocacoes').select('recebimento_id,conta_receber_id,tipo,valor').in('conta_receber_id',contaIds)
      :{data:[] as any[],error:null}
    const alocacoes=(aloc.data||[]) as Array<{recebimento_id:string;conta_receber_id:string;tipo:string;valor:number}>
    const descontosConta:Record<string,number>={}
    alocacoes.filter(x=>x.tipo==='desconto'&&x.conta_receber_id).forEach(x=>{
      descontosConta[x.conta_receber_id]=(descontosConta[x.conta_receber_id]||0)+Number(x.valor||0)
    })
    setContas(contasBase.map(c=>({...c,valor_desconto:Math.max(Number(c.valor_desconto||0),descontosConta[c.id]||0)})))
    const idsAlocacao=[...new Set(alocacoes.map(x=>x.recebimento_id).filter(Boolean))]
    const campos='id,data_recebimento,valor,valor_desconto,forma,cartao_parcelas,referencia,observacoes,status,criado_por_nome,created_at'
    const [rrLegado,rrNovo,ajustes,revisoes]=await Promise.all([
      idsAlocacao.length?supabase.from('financeiro_recebimentos').select(campos).in('id',idsAlocacao):Promise.resolve({data:[],error:null} as any),
      supabase.from('financeiro_recebimentos').select(campos).eq('venda_obra_id',v.id).limit(200),
      supabase.from('financeiro_recebimento_ajustes').select('id,recebimento_original_id,recebimento_substituto_id,acao,motivo,usuario_nome,created_at,antes').eq('venda_obra_id',v.id).order('created_at',{ascending:false}).limit(100),
      supabase.from('venda_obra_revisoes').select('id,antes,depois,justificativa,criado_por_nome,created_at').eq('venda_obra_id',v.id).order('created_at',{ascending:false}).limit(80),
    ])
    const recebimentos:RecebimentoVenda[]=[...new Map([...(rrLegado.data||[]),...(rrNovo.data||[])].map((r:any)=>[r.id,r])).values()] as RecebimentoVenda[]
    const detalhes=recebimentos.length
      ?await supabase.from('financeiro_recebimento_formas').select('recebimento_id,forma,valor,ordem,parcelas').in('recebimento_id',recebimentos.map(r=>r.id)).order('ordem')
      :{data:[] as any[],error:null}
    const formasPorId:Record<string,DetalheFormaRecebimento[]>={}
    if(!detalhes.error)(detalhes.data||[]).forEach((f:any)=>{
      (formasPorId[f.recebimento_id] ||= []).push({forma:f.forma,valor:Number(f.valor),parcelas:f.parcelas??null})
    })
    const descontos:Record<string,number>={}
    alocacoes.filter(x=>x.tipo==='desconto').forEach(x=>{
      descontos[x.recebimento_id]=(descontos[x.recebimento_id]||0)+Number(x.valor||0)
    })
    const descontosCancelados:Record<string,number>={}
    ;((ajustes.data||[]) as AjusteRecebimento[]).forEach(a=>{
      const valor=(a.antes?.alocacoes||[]).filter(x=>x.tipo==='desconto').reduce((total,x)=>total+Number(x.valor||0),0)
      descontosCancelados[a.recebimento_original_id]=Math.max(descontosCancelados[a.recebimento_original_id]||0,valor)
    })
    setRecebimentosVenda(recebimentos.map(r=>({...r,
      formas:formasPorId[r.id]||[],
      desconto:Math.max(Number(r.valor_desconto||0),descontos[r.id]||0,descontosCancelados[r.id]||0),
    })).sort((a,b)=>String(b.data_recebimento||'').localeCompare(String(a.data_recebimento||''))||
      String(b.created_at||'').localeCompare(String(a.created_at||''))))
    setAjustesRecebimentos((ajustes.data||[]) as AjusteRecebimento[])
    setRevisoesDesconto(((revisoes.data||[]) as RevisaoDesconto[]).filter(r=>String(r.justificativa||'').includes('Desconto comercial geral')))

    if(v.obra_id){
      const [ob,cp,dc]=await Promise.all([
        supabase.from('obras').select('id,numero,nome,status,previsao_entrega').eq('id',v.obra_id).maybeSingle(),
        supabase.from('compras_necessidades').select('id,produto_id,descricao,categoria,quantidade,unidade,status,recebido_em,observacoes,created_at').eq('obra_id',v.obra_id).order('created_at',{ascending:true}),
        supabase.from('cliente_documentos').select('id,obra_id,titulo,nome_arquivo,url,created_at,tipo').eq('cliente_id',v.cliente_id).eq('obra_id',v.obra_id).order('created_at',{ascending:false}),
      ])
      if(ob.data)setObra(ob.data as Obra)
      const comprasObra=(cp.data||[]) as Compra[]
      setCompras(comprasObra)
      setDocumentos((dc.data||[]) as Documento[])

      const produtoIds=[...new Set(comprasObra.map(item=>item.produto_id).filter(Boolean))] as string[]
      if(produtoIds.length){
        const produtos=await supabase.from('produtos').select('id,codigo,nome,foto_url,categoria').in('id',produtoIds)
        setProdutosCompras(Object.fromEntries(((produtos.data||[]) as ProdutoCompra[]).map(item=>[item.id,item])))
      }else setProdutosCompras({})

      const necessidadeIds=comprasObra.map(item=>item.id)
      if(necessidadeIds.length){
        const cot=await supabase.from('compras_cotacoes').select('id,necessidade_id,fornecedor_id,preco_unitario,frete,prazo_dias,previsao_entrega,selecionada').in('necessidade_id',necessidadeIds).eq('selecionada',true)
        const cotacoes=(cot.data||[]) as CotacaoCompra[]
        setCotacoesCompras(cotacoes)
        const fornecedorIds=[...new Set(cotacoes.map(item=>item.fornecedor_id).filter(Boolean))] as string[]
        if(fornecedorIds.length){
          const fr=await supabase.from('fornecedores').select('id,nome').in('id',fornecedorIds)
          setFornecedoresCompras(Object.fromEntries(((fr.data||[]) as FornecedorCompra[]).map(item=>[item.id,item])))
        }else setFornecedoresCompras({})
      }else{
        setCotacoesCompras([])
        setFornecedoresCompras({})
      }
    }else{
      setObra(null)
      setCompras([])
      setProdutosCompras({})
      setCotacoesCompras([])
      setFornecedoresCompras({})
      setDocumentos([])
    }

    const colunaIds=[...new Set(((si.data||[]) as SetorItem[]).map(x=>x.coluna_id).filter(Boolean))]
    if(colunaIds.length){
      const cols=await supabase.from('setor_kanban_colunas').select('id,setor_id,nome,ordem').in('id',colunaIds)
      setSetorColunas(Object.fromEntries(((cols.data||[]) as SetorColuna[]).map(c=>[c.id,c])))
    }else setSetorColunas({})

    const falha=cr.error||or.error||co.error||op.error||si.error||ii.error
    if(falha)setErro(falha.message)
    setCarregando(false)
  }

  async function atualizarStatusInstalacao(){
    if(!vendaId)return
    const rr=await supabase.from('venda_instalacao_itens')
      .select('id,item_ref,status,quantidade,quantidade_instalada,pendencia,checklist')
      .eq('venda_obra_id',vendaId)
    if(rr.error){setErro('Não foi possível atualizar a instalação: '+rr.error.message);return}
    setInstalacoes((rr.data||[]) as InstalacaoResumo[])
  }

  async function sincronizarMateriaisWVetro(silencioso=false){
    if(!venda||sincronizandoMateriais)return
    setSincronizandoMateriais(true)
    if(!silencioso)setMensagemMateriais('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const resp=await fetch('/api/integracoes/wvetro/vendas/materializar',{
        method:'POST',
        headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
        body:JSON.stringify({vendaId:venda.id,numeroWvetro:numeroFonteWVetro(venda,orcamento)||undefined}),
      })
      const json=await resp.json().catch(()=>({}))
      if(!resp.ok){
        const mensagem=json?.error||'Não foi possível carregar os materiais do W.Vetro.'
        if(!silencioso||resp.status!==409)setMensagemMateriais(mensagem)
        return
      }
      setMensagemMateriais(json?.mensagem||`Materiais W.Vetro #${json?.numeroWvetro||''} carregados.`)
      await carregar()
    }catch(e){
      const mensagem=e instanceof Error?e.message:'Falha ao sincronizar materiais do W.Vetro.'
      if(!silencioso)setMensagemMateriais(mensagem)
    }finally{
      setSincronizandoMateriais(false)
    }
  }

  const valorVenda=Number(venda?.valor_venda||orcamento?.valor_estimado||0)
  const descontosComValor=revisoesDesconto.filter(r=>Number.isFinite(Number(r.antes?.valor_venda))&&Number.isFinite(Number(r.depois?.valor_venda))&&Number(r.antes?.valor_venda)>Number(r.depois?.valor_venda))
  const valorOriginalNegociacao=descontosComValor.length?Number(descontosComValor[descontosComValor.length-1].antes?.valor_venda||0):valorVenda
  const descontoComercialAcumulado=Math.max(0,Math.round((valorOriginalNegociacao-valorVenda)*100)/100)

  const custoWvetro=(orcamento?.wvetro_fluxo||{}) as Record<string,unknown>
  const resumoWVetro=[Number(custoWvetro.custo_sem_sobra||0),Number(custoWvetro.custo_com_sobra||0)].filter(v=>Number.isFinite(v)&&v>0)
  const custoPrevisto=resumoWVetro.length?Math.max(...resumoWVetro):Number(venda?.custo_previsto||orcamento?.custo_estimado||0)
  const cotacaoPorNecessidade=useMemo(()=>Object.fromEntries(cotacoesCompras.map(item=>[item.necessidade_id,item])),[cotacoesCompras])
  function custoCompraReal(item:Compra){
    // Uma cotação, por si só, não é custo realizado; valor confirmado é obrigatório.
    return custoRealCompraConfirmada(item.status,dadosCompra(item).valor)
  }
  const custosPorCategoria=useMemo(()=>{
    const base:{perfil:{previsto:number;realizado:number;itens:number};vidro:{previsto:number;realizado:number;itens:number};acessorios:{previsto:number;realizado:number;itens:number};outros:{previsto:number;realizado:number;itens:number}}={
      perfil:{previsto:0,realizado:0,itens:0},vidro:{previsto:0,realizado:0,itens:0},acessorios:{previsto:0,realizado:0,itens:0},outros:{previsto:0,realizado:0,itens:0}
    }
    materiaisTecnicos.forEach(m=>{
      const cat=categoriaMaterialTecnico(m.categoria)
      const qtd=Number(m.quantidade_ajustada??m.quantidade_tecnica??0)
      base[cat].previsto+=Number(m.custo_wvetro||0)*Math.max(qtd,1)
      base[cat].itens+=1
    })
    compras.forEach(item=>{
      const cat=categoriaMaterial(item.categoria)
      const valor=custoCompraReal(item)
      if(valor>0&&compraEfetivada(item.status))base[cat].realizado+=valor
    })
    return base
  },[materiaisTecnicos,compras,cotacoesCompras])
  const custoPrevistoTecnico=Object.values(custosPorCategoria).reduce((s,c)=>s+c.previsto,0)
  const custoPrevistoBase=previsaoCmvRevisada?.vendaId===vendaId&&previsaoCmvRevisada.valor!==null
    ?previsaoCmvRevisada.valor:(custoPrevisto>0?custoPrevisto:custoPrevistoTecnico)
  const custoRealizado=Object.values(custosPorCategoria).reduce((s,c)=>s+c.realizado,0)+realizadoCmvManual
  const margemReal=valorVenda>0&&custoRealizado>0?((valorVenda-custoRealizado)/valorVenda)*100:0
  const cmvReal=valorVenda>0&&custoRealizado>0?(custoRealizado/valorVenda)*100:0
  const recebido=contas.filter(c=>c.status!=='cancelado').reduce((s,c)=>s+Number(c.valor_pago||0),0)
  const saldoContas=contas.filter(c=>c.status!=='cancelado').reduce((s,c)=>s+Math.max(0,Number(c.valor||0)-Number(c.valor_pago||0)-Number(c.valor_desconto||0)),0)
  const aReceber=contas.length?saldoContas:Math.max(0,valorVenda-recebido)
  const totalTitulosAtivos=contas.filter(c=>c.status!=='cancelado').reduce((s,c)=>s+Number(c.valor||0),0)
  const valorVendaDifereFinanceiro=contas.some(c=>c.status!=='cancelado')&&Math.abs(totalTitulosAtivos-valorVenda)>0.01
  const margemPrevista=valorVenda>0&&custoPrevistoBase>0?((valorVenda-custoPrevistoBase)/valorVenda)*100:0
  const markup=valorVenda>0&&custoPrevistoBase>0?(valorVenda/custoPrevistoBase):0

  // Etapas por material do card; não são entrada física nem baixa fiscal.
  const cotacoesAtuais=lotesCotacao.filter(l=>l.pacote_id===pacoteTecnicoId&&l.status!=='cancelado')
  const resumoCotacoes=progressoLotesCotacao(cotacoesAtuais)
  const totalAcompanhar=resumoCotacoes.total||compras.length
  const comprasEfetivadas=resumoCotacoes.total?resumoCotacoes.comprados:compras.filter(c=>compraEfetivada(c.status)).length
  const comprasRecebidas=resumoCotacoes.total?resumoCotacoes.recebidos:compras.filter(c=>c.recebido_em||String(c.status||'').toLowerCase()==='recebido').length
  const progressoCompras=pct(comprasEfetivadas,totalAcompanhar)
  const progressoMercadoria=pct(comprasRecebidas,totalAcompanhar)
  const ordensConcluidas=ordens.filter(o=>finalizada(o.status)).length
  const progressoProducao=pct(ordensConcluidas,ordens.length)

  const comprasPorCategoria=useMemo(()=>{
    const base:{perfil:Compra[];vidro:Compra[];acessorios:Compra[];outros:Compra[]}={perfil:[],vidro:[],acessorios:[],outros:[]}
    compras.forEach(item=>base[categoriaMaterial(item.categoria)].push(item))
    return base
  },[compras])
  const listaCategoria=comprasPorCategoria[categoriaAberta]
  const loteCategoria=lotesCotacao.find(l=>l.categoria===categoriaAberta&&l.pacote_id===pacoteTecnicoId)
  const gruposLoteNaEtapa=(id:string)=>loteCategoria?gruposItensEmEtapa(loteCategoria,id==='faltas'?'necessidade':id as EtapaCotacao):[]
  const lotesAtivos=lotesCotacao.filter(l=>l.pacote_id===pacoteTecnicoId&&l.status!=='cancelado')
  const materiaisPorProduto=useMemo(()=>{
    const mapa:Record<string,MaterialTecnico>={}
    materiaisTecnicos.forEach(item=>{if(item.produto_id&&!mapa[item.produto_id])mapa[item.produto_id]=item})
    return mapa
  },[materiaisTecnicos])
  const materiaisPorDescricao=useMemo(()=>{
    const mapa:Record<string,MaterialTecnico>={}
    materiaisTecnicos.forEach(item=>{const chave=String(item.descricao||'').trim().toLocaleLowerCase('pt-BR');if(chave&&!mapa[chave])mapa[chave]=item})
    return mapa
  },[materiaisTecnicos])
  function visualCompra(item:Compra){
    const produto=item.produto_id?produtosCompras[item.produto_id]:undefined
    const chave=String(item.descricao||'').trim().toLocaleLowerCase('pt-BR')
    const material=(item.produto_id?materiaisPorProduto[item.produto_id]:undefined)||materiaisPorDescricao[chave]
    const categoria=categoriaMaterial(item.categoria||produto?.categoria||material?.categoria)
    return {
      categoria,
      codigo:produto?.codigo||material?.codigo||null,
      descricao:item.descricao||produto?.nome||material?.descricao||rotuloCategoria(categoria),
      imagem:produto?.foto_url||imagemWvetroMaterial(material),
      imagemObrigatoria:categoria==='perfil'||categoria==='acessorios',
    }
  }
  const comprasKanban=useMemo(()=>{
    const base:{faltas:Compra[];cotacao:Compra[];comprado:Compra[];entrega:Compra[];recebido:Compra[]}={faltas:[],cotacao:[],comprado:[],entrega:[],recebido:[]}
    listaCategoria.forEach(item=>{
      const st=String(item.status||'').toLowerCase()
      if(item.recebido_em||st==='recebido')base.recebido.push(item)
      else if(st==='aguardando_entrega')base.entrega.push(item)
      else if(st==='aprovado'||st==='pedido_emitido')base.comprado.push(item)
      else if(st==='cotacao')base.cotacao.push(item)
      else base.faltas.push(item)
    })
    return base
  },[listaCategoria])
  const totalImagensPendentes=useMemo(()=>compras.filter(item=>{
    const produto=item.produto_id?produtosCompras[item.produto_id]:undefined
    const chave=String(item.descricao||'').trim().toLocaleLowerCase('pt-BR')
    const material=(item.produto_id?materiaisPorProduto[item.produto_id]:undefined)||materiaisPorDescricao[chave]
    const categoria=categoriaMaterial(item.categoria||produto?.categoria||material?.categoria)
    const imagem=produto?.foto_url||imagemWvetroMaterial(material)
    return (categoria==='perfil'||categoria==='acessorios')&&!imagem
  }).length,[compras,produtosCompras,materiaisPorProduto,materiaisPorDescricao])

  const materiaisPorCategoria=useMemo(()=>{
    const base:{perfil:MaterialTecnico[];acessorios:MaterialTecnico[];vidro:MaterialTecnico[];outros:MaterialTecnico[]}={perfil:[],acessorios:[],vidro:[],outros:[]}
    materiaisTecnicos.forEach(m=>base[categoriaMaterialTecnico(m.categoria)].push(m))
    return base
  },[materiaisTecnicos])
  const materiaisCategoria=materiaisPorCategoria[categoriaMaterialAberta]
  const separacoesPorMaterial=useMemo(()=>{
    const mapa:Record<string,SeparacaoMaterial[]>={}
    separacoesMateriais.forEach(s=>{if(s.material_id)(mapa[s.material_id] ||= []).push(s)})
    return mapa
  },[separacoesMateriais])
  function quantidadeSobraMaterial(m:MaterialTecnico){
    return (separacoesPorMaterial[m.id]||[]).filter(s=>s.tipo_origem==='sobra_estoque').reduce((s,x)=>s+Number(x.quantidade||0),0)
  }
  function quantidadeComprarMaterial(m:MaterialTecnico){
    const qtd=Number(m.quantidade_ajustada??m.quantidade_tecnica??0)
    return Math.max(0,qtd-quantidadeSobraMaterial(m))
  }
  const totalSobraCategoria=useMemo(()=>materiaisCategoria.reduce((s,m)=>s+quantidadeSobraMaterial(m),0),[materiaisCategoria,separacoesPorMaterial])
  const totalComprarCategoria=useMemo(()=>materiaisCategoria.reduce((s,m)=>s+quantidadeComprarMaterial(m),0),[materiaisCategoria,separacoesPorMaterial])
  function compraRelacionadaMaterial(m:MaterialTecnico){
    const descricao=String(m.descricao||'').trim().toLocaleLowerCase('pt-BR')
    return compras.find(c=>
      (m.produto_id&&c.produto_id===m.produto_id)||
      (descricao&&String(c.descricao||'').trim().toLocaleLowerCase('pt-BR')===descricao)
    )||null
  }
  function colunaMaterial(m:MaterialTecnico):'faltas'|'cotacao'|'comprado'|'entrega'|'recebido'{
    const c=compraRelacionadaMaterial(m)
    const st=String(c?.status||m.status_compra||'necessidade').toLowerCase()
    if(c?.recebido_em||st==='recebido')return 'recebido'
    if(st==='aguardando_entrega')return 'entrega'
    if(st==='aprovado'||st==='pedido_emitido')return 'comprado'
    if(st==='cotacao')return 'cotacao'
    return 'faltas'
  }
  const kanbanMateriais=useMemo(()=>{
    const base:{faltas:MaterialTecnico[];cotacao:MaterialTecnico[];comprado:MaterialTecnico[];entrega:MaterialTecnico[];recebido:MaterialTecnico[]}={faltas:[],cotacao:[],comprado:[],entrega:[],recebido:[]}
    materiaisCategoria.forEach(m=>base[colunaMaterial(m)].push(m))
    return base
  },[materiaisCategoria,compras])
  function imagemMaterial(m:MaterialTecnico){return (m.produto_id?produtosMateriais[m.produto_id]?.foto_url:null)||imagemWvetroMaterial(m)}
  function fornecedorCompraMaterial(m:MaterialTecnico){
    const compra=compraRelacionadaMaterial(m)
    if(!compra)return '—'
    const cot=cotacaoPorNecessidade[compra.id]
    if(cot?.fornecedor_id&&fornecedoresCompras[cot.fornecedor_id]?.nome)return fornecedoresCompras[cot.fornecedor_id].nome
    const obs=String(compra.observacoes||'')
    const matches=[...obs.matchAll(/Fornecedor:\s*([^\n]+)/gi)]
    return matches.length?matches[matches.length-1][1].trim():'—'
  }
  // Kanban de acompanhamento técnico: não calcula nem importa barras comerciais WVetro.
  const materiaisTabela=aba==='materiais'&&filtroSituacaoMaterial!=='todos'?materiaisCategoria.filter(m=>colunaMaterial(m)===filtroSituacaoMaterial):materiaisCategoria
  const idsMateriaisTabela=materiaisTabela.map(m=>m.id)
  const todosMateriaisTabelaSelecionados=idsMateriaisTabela.length>0&&idsMateriaisTabela.every(id=>selecionadosMateriais.includes(id))

  const setorPorNome=useMemo(()=>{
    const r:Record<string,SetorColuna>={}
    setorItens.forEach(i=>{const c=setorColunas[i.coluna_id];if(c)r[c.setor_id]=c})
    return r
  },[setorItens,setorColunas])

  const colunaInstalacao=setorPorNome.instalacao
  const itens=(Array.isArray(orcamento?.itens)?orcamento?.itens:Array.isArray(venda?.itens_snapshot)?venda?.itens_snapshot:[])||[]
  // A Produção usa a coleção mais completa; em empate, o snapshot vendido prevalece.
  // As fontes dos módulos já aprovados continuam inalteradas.
  const itensVendidos=Array.isArray(venda?.itens_snapshot)?venda.itens_snapshot:[]
  const itensKanban=itensVendidos.length>=itens.length?itensVendidos:itens
  // Instalação deve seguir a fotografia do orçamento efetivamente VENDIDO.
  const itensInstalacao=(Array.isArray(venda?.itens_snapshot)&&venda.itens_snapshot.length?venda.itens_snapshot:itens)||[]
  const fluxoVenda=avaliarFluxoVenda({
    valorVenda,contas,compras,ordens,instalacoes,
    materiaisPlanejados:materiaisTecnicos.length,
    materiaisInteiramenteAtendidosEstoque:materiaisTecnicos.length>0
      &&materiaisTecnicos.every(m=>Number(m.quantidade_ajustada??m.quantidade_tecnica??0)>0
        &&quantidadeComprarMaterial(m)<=0.001),
  })
  const progressoInstalacao=fluxoVenda.progressoInstalacao

  useEffect(()=>{
    setSelecionadosMateriais([])
    setFiltroSituacaoMaterial('todos')
    setAnalisePdfCompra(null)
    setSelecionadosPdfCompra([])
  },[categoriaMaterialAberta])

  async function moverItensCotacao(lote:LoteCotacao,origem:EtapaCotacao,destino:EtapaCotacao,materialIds:string[]):Promise<boolean>{
    if(!venda||movendoLoteId||!materialIds.length||origem===destino)return false
    const nomes:Record<EtapaCotacao,string>={necessidade:'Falta comprar',cotacao:'Em cotação',comprado:'Comprado',entrega:'Aguardando chegar',recebido:'Recebido'}
    const retrocesso=ETAPAS_COTACAO.indexOf(destino)<ETAPAS_COTACAO.indexOf(origem)
    if(!confirmarMovimentoKanban({
      card:materialIds.length+' item(ns) · '+rotuloCategoria(lote.categoria),
      origem:nomes[origem],destino:nomes[destino],retrocesso,
      aviso:'Etapa administrativa por item. A ação não emite pedido, NF, pagamento ou entrada física em estoque.',
    }))return false
    const motivo=retrocesso?window.prompt('Motivo da volta de etapa para o histórico:','Correção da etapa anterior'):null
    if(retrocesso&&(!motivo||!motivo.trim()))return false
    setMovendoLoteId(lote.id);setErro('')
    try{
      const token=await tokenAtual()
      if(!token)throw Error('Sessão expirada.')
      const resp=await fetch('/api/vendas/cotacoes-lotes/mover',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({vendaId:venda.id,loteId:lote.id,versao:lote.versao,origem,destino,materialIds,motivo}),
      })
      const dados=await resp.json().catch(()=>({}))
      if(!resp.ok)throw Error(dados.error||'Movimentação não concluída.')
      if(!dados.lote?.itens)throw Error('O servidor não confirmou as novas etapas. Atualize para conferir.')
      setLotesCotacao(atual=>atual.map(l=>l.id===lote.id?{
        ...l,status:dados.lote.status,versao:dados.lote.versao,itens:dados.lote.itens,updated_at:new Date().toISOString(),
      }:l))
      setMensagemMateriais(materialIds.length+' item(ns) movido(s) para '+nomes[destino]+'. Os demais permaneceram na etapa anterior.')
      return true
    }catch(err){
      setErro(err instanceof Error?err.message:'Não foi possível mover itens.')
      await carregar()
      return false
    }finally{setMovendoLoteId(null)}
  }

  async function moverLoteCotacao(e:React.DragEvent<HTMLDivElement>,destinoId:string){
    e.preventDefault()
    const dados=e.dataTransfer.getData('application/x-atlas-cotacao')
    const [id,origemTexto,grupoId]=dados.split('|')
    const lote=lotesCotacao.find(l=>l.id===id)
    const destino=(destinoId==='faltas'?'necessidade':destinoId) as EtapaCotacao
    if(!lote||!ETAPAS_COTACAO.includes(destino)||!ETAPAS_COTACAO.includes(origemTexto as EtapaCotacao))return
    const origem=origemTexto as EtapaCotacao
    // Arrastar um card movimenta só o grupo de compra, jamais os demais da coluna.
    const grupo=gruposItensEmEtapa(lote,origem).find(g=>g.id===grupoId)
    if(!grupo)return
    await moverItensCotacao(lote,origem,destino,grupo.itens.map(item=>item.material_id))
  }

  async function receberArrastoCompra(e:React.DragEvent<HTMLDivElement>,destinoId:string){
    e.preventDefault()
    const compraId=e.dataTransfer.getData('application/x-atlas-compra-item')
    if(!compraId){
      await moverLoteCotacao(e,destinoId)
      return
    }
    const item=compras.find(c=>c.id===compraId)
    if(!item || ocupadoMateriais || !venda?.obra_id)return
    const nomes:Record<string,string>={faltas:'Falta comprar',cotacao:'Em cotação',comprado:'Comprado',entrega:'Aguardando chegar',recebido:'Recebido'}
    const statusOrigem=item.recebido_em||item.status==='recebido'?'recebido':
      item.status==='aguardando_entrega'?'entrega':
      item.status==='aprovado'||item.status==='pedido_emitido'?'comprado':
      item.status==='cotacao'?'cotacao':'faltas'
    if(statusOrigem===destinoId)return
    const ordem=['faltas','cotacao','comprado','entrega','recebido']
    const volta=ordem.indexOf(destinoId)<ordem.indexOf(statusOrigem)
    if(!confirmarMovimentoKanban({
      card:item.descricao||'Material comprado',origem:nomes[statusOrigem],
      destino:nomes[destinoId],retrocesso:volta,
      aviso:'Confira o pedido e documentos anexados. Se houver NF, pagamento ou estoque movimentado, faça o estorno específico antes de considerar a reversão operacional concluída.',
    }))return
    const destino:Record<string,'necessidade'|'cotacao'|'comprado'|'entrega'|'recebido'>={
      faltas:'necessidade',cotacao:'cotacao',comprado:'comprado',entrega:'entrega',recebido:'recebido',
    }
    setOcupadoMateriais(true);setErro('')
    try{await atualizarStatusNecessidades([item.id],destino[destinoId],{origem:'arrasto_compras_confirmado'})}
    finally{setOcupadoMateriais(false)}
  }

  async function emitirCotacaoCategoria(){
    if(!venda||!pacoteTecnicoId)return
    if(!selecionadosMateriais.some(id=>materiaisCategoria.some(m=>m.id===id))){
      setMensagemMateriais('Selecione os materiais individualmente ou use Selecionar todos antes de validar e enviar para Compras.')
      return
    }
    const categoria=categoriaMaterialAberta
    if(categoria==='perfil'&&orcamento?.wvetro_fluxo?.numero){
      setMensagemMateriais('Perfis cortados pertencem à Produção. Gere a cotação de compra a partir das barras comerciais do relatório Barras Utilizadas na aba Compras.')
      return
    }
    const existentes=lotesAtivos.find(l=>l.categoria===categoria)
    if(existentes&&!window.confirm('Já existe uma lista de cotação de '+rotuloCategoria(categoria).toLowerCase()+'. Gerar nova versão preservando a anterior no histórico?'))return
    if(!existentes&&!window.confirm('Validou os materiais de '+rotuloCategoria(categoria).toLowerCase()+'? A lista será enviada para a coluna Em cotação de Compras, sem confirmar pedido ou recebimento.'))return
    setEmitindoCotacao(true);setErro('');setMensagemMateriais('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente.')
      const res=await fetch('/api/vendas/cotacoes-lotes',{
        method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({
          vendaId:venda.id,categoria,
          materialIds:selecionadosMateriais.filter(id=>materiaisCategoria.some(m=>m.id===id)),
          reemitir:Boolean(existentes),
        }),
      })
      const json=await res.json().catch(()=>({}))
      if(!res.ok)throw new Error(json.error||'Não foi possível emitir a lista de cotação.')
      await carregar()
      setCategoriaAberta(categoria)
      setAba('compras')
      setMensagemMateriais('Lista de '+rotuloCategoria(categoria).toLowerCase()+' gerada. Abra o card em Compras para imprimir ou salvar PDF.')
      setSelecionadosMateriais([])
    }catch(e){setErro(e instanceof Error?e.message:'Falha ao emitir cotação.')}
    finally{setEmitindoCotacao(false)}
  }

  async function atualizarStatusNecessidades(necessidadeIds:string[],statusDestino:'necessidade'|'cotacao'|'comprado'|'entrega'|'recebido',extras?:{fornecedorNome?:string;documentoNome?:string;documentoUrl?:string;origem?:string;pedidoNumero?:string;valorTotal?:number|null;prazoEntrega?:string;previsaoEntrega?:string;observacoesPedido?:string},materialIds:string[]=[]){
    if(!venda||(!necessidadeIds.length&&!materialIds.length))return false
    const token=await tokenAtual()
    if(!token){setErro('Sessão expirada. Entre novamente no Atlas.');return false}
    const resp=await fetch('/api/vendas/materiais/status-lote',{
      method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      body:JSON.stringify({vendaId:venda.id,necessidadeIds,materialIds,status:statusDestino,...extras}),
    })
    const json=await resp.json().catch(()=>({}))
    if(!resp.ok){setErro(json?.error||'Não foi possível atualizar os materiais.');return false}
    const rotulo=statusDestino==='necessidade'?'Falta comprar':statusDestino==='cotacao'?'Em cotação':statusDestino==='comprado'?'Comprado':statusDestino==='entrega'?'Aguardando chegar':'Recebido'
    setMensagemMateriais(`${json.atualizadosMateriais||json.atualizados||materialIds.length||necessidadeIds.length} item(ns) movido(s) para ${rotulo}.`)
    await carregar()
    return true
  }

  async function editarCompraCentral(item:Compra){
    const dados=dadosCompra(item)
    const statusAtual=String(item.status||'necessidade').toLowerCase()
    const statusInicial=statusAtual==='aprovado'||statusAtual==='pedido_emitido'?'comprado':statusAtual==='aguardando_entrega'?'entrega':statusAtual==='recebido'?'recebido':statusAtual==='cotacao'?'cotacao':'necessidade'
    const statusDigitado=window.prompt('Status da compra: necessidade, cotacao, comprado, entrega ou recebido',statusInicial)?.trim().toLowerCase()
    if(!statusDigitado)return
    const mapaStatus:Record<string,'necessidade'|'cotacao'|'comprado'|'entrega'|'recebido'>={necessidade:'necessidade',falta:'necessidade',cotacao:'cotacao','em cotacao':'cotacao',comprado:'comprado',aprovado:'comprado',pedido:'comprado',entrega:'entrega','aguardando entrega':'entrega',recebido:'recebido'}
    const statusDestino=mapaStatus[statusDigitado]
    if(!statusDestino){setErro('Status inválido. Use necessidade, cotacao, comprado, entrega ou recebido.');return}
    const fornecedor=window.prompt('Fornecedor:',dados.fornecedor||'')
    if(fornecedor==null)return
    const pedido=window.prompt('Número do pedido:',dados.pedido||'')
    if(pedido==null)return
    const valor=window.prompt('Valor total deste item/pedido:',dados.valor?String(dados.valor).replace('.',','):'')
    if(valor==null)return
    const prazo=window.prompt('Prazo de entrega:',dados.prazo||'')
    if(prazo==null)return
    const previsao=window.prompt('Previsão de entrega (AAAA-MM-DD, opcional):',dados.previsaoEntrega||'')
    if(previsao==null)return
    const obs=window.prompt('Observação da compra:', '')
    if(obs==null)return
    setOcupadoMateriais(true);setErro('')
    const ok=await atualizarStatusNecessidades([item.id],statusDestino,{
      fornecedorNome:fornecedor.trim(),
      pedidoNumero:pedido.trim(),
      valorTotal:valor.trim()?numeroEntrada(valor):null,
      prazoEntrega:prazo.trim(),
      previsaoEntrega:previsao.trim(),
      observacoesPedido:obs.trim(),
      origem:'edicao_manual_compra',
    })
    setOcupadoMateriais(false)
    if(ok)setMensagemMateriais('Compra atualizada manualmente. Custos e CMV recalculados com os novos dados.')
  }

  async function moverMateriaisEmLote(statusDestino:'necessidade'|'cotacao'|'comprado'|'entrega'|'recebido',materialIds=selecionadosMateriais){
    if(!materialIds.length)return
    const necessidades=[...new Set(materialIds.map(id=>materiaisTecnicos.find(m=>m.id===id)).filter(Boolean).map(m=>compraRelacionadaMaterial(m as MaterialTecnico)?.id).filter(Boolean))] as string[]
    setOcupadoMateriais(true);setErro('')
    const ok=await atualizarStatusNecessidades(necessidades,statusDestino,undefined,materialIds)
    setOcupadoMateriais(false)
    if(ok)setSelecionadosMateriais([])
  }

  async function confirmarCompradoMaterial(m:MaterialTecnico){
    const compra=compraRelacionadaMaterial(m)
    if(!window.confirm(`Confirmar ${m.codigo||m.descricao} como comprado?`))return
    setOcupadoMateriais(true);setErro('')
    const ok=await atualizarStatusNecessidades(compra?[compra.id]:[],'comprado',undefined,[m.id])
    setOcupadoMateriais(false)
    if(ok)setSelecionadosMateriais(ids=>ids.filter(id=>id!==m.id))
  }

  async function soltarMaterialNoKanban(destino:'faltas'|'cotacao'|'comprado'|'entrega'|'recebido'){
    const id=materialArrastandoId
    setColunaArrasteSobre(null);setMaterialArrastandoId(null)
    if(!id||ocupadoMateriais)return
    const atual=materiaisTecnicos.find(m=>m.id===id)
    if(!atual||colunaMaterial(atual)===destino)return
    const mapa:{[K in typeof destino]:'necessidade'|'cotacao'|'comprado'|'entrega'|'recebido'}={faltas:'necessidade',cotacao:'cotacao',comprado:'comprado',entrega:'entrega',recebido:'recebido'}
    await moverMateriaisEmLote(mapa[destino],[id])
  }

  function alternarSelecaoMaterial(id:string){setSelecionadosMateriais(atual=>atual.includes(id)?atual.filter(x=>x!==id):[...atual,id])}
  function alternarSelecionarTodos(){setSelecionadosMateriais(atual=>todosMateriaisTabelaSelecionados?atual.filter(id=>!idsMateriaisTabela.includes(id)):[...new Set([...atual,...idsMateriaisTabela])])}
  function abrirListaSituacao(id:'faltas'|'cotacao'|'comprado'|'entrega'|'recebido'){
    setFiltroSituacaoMaterial(id);setSelecionadosMateriais([])
    window.setTimeout(()=>listaMateriaisRef.current?.scrollIntoView({behavior:'smooth',block:'start'}),50)
  }

  async function analisarPdfCompra(file:File|null){
    if(!file||!venda||!obra)return
    if(file.size>15*1024*1024){setErro('O PDF de compra deve ter no máximo 15 MB.');return}
    setAnalisandoPdfCompra(true);setErro('');setMensagemMateriais('');setAnalisePdfCompra(null);setSelecionadosPdfCompra([])
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada.')
      const form=new FormData();form.append('arquivo',file);form.append('vendaId',venda.id);form.append('categoria',categoriaMaterialAberta)
      const resp=await fetch('/api/vendas/materiais/compra-pdf',{method:'POST',headers:{Authorization:`Bearer ${token}`},body:form})
      const json=await resp.json().catch(()=>({}))
      if(!resp.ok)throw new Error(json?.error||'Não foi possível analisar o PDF.')
      let documentoUrl:string|null=null;let documentoId:string|null=null
      const doc=await adicionarDocumentoCliente({clienteId:venda.cliente_id,obraId:obra.id,titulo:`Compra - ${file.name}`,arquivo:file,tipo:'compra_pdf',observacoes:`PDF de compra analisado na venda ${venda.numero||venda.id}. Categoria: ${rotuloCategoria(categoriaMaterialAberta)}.`})
      if(doc.ok&&doc.documento){documentoUrl=doc.documento.url;documentoId=doc.documento.id}
      const analise:AnalisePdfCompra={...json,documentoUrl,documentoId}
      setAnalisePdfCompra(analise)
      setSelecionadosPdfCompra((analise.sugeridos||[]).map(i=>i.necessidade_id))
      setMensagemMateriais(`PDF analisado: ${analise.resumo?.sugeridosComprados||0} item(ns) sugerido(s) como comprado(s) e ${analise.resumo?.pendentesValidacao||0} pendência(s) para validar.`)
      if(!doc.ok)setMensagemMateriais(m=>m+' A leitura foi concluída, mas o PDF não pôde ser anexado aos documentos da obra.')
    }catch(e:any){setErro(e?.message||'Erro ao analisar o PDF de compra.')}
    finally{setAnalisandoPdfCompra(false);if(inputPdfCompraRef.current)inputPdfCompraRef.current.value=''}
  }

  async function aplicarPdfCompra(){
    if(!analisePdfCompra||!selecionadosPdfCompra.length)return
    setOcupadoMateriais(true);setErro('')
    const ok=await atualizarStatusNecessidades(selecionadosPdfCompra,'comprado',{
      fornecedorNome:analisePdfCompra.fornecedor?.nome||'',
      documentoNome:analisePdfCompra.arquivo?.nome||'',
      documentoUrl:analisePdfCompra.documentoUrl||'',
      origem:'pdf_compra_validado',
      pedidoNumero:analisePdfCompra.pedido?.numero||'',
      valorTotal:analisePdfCompra.pedido?.valor_total??null,
      prazoEntrega:analisePdfCompra.pedido?.prazo_entrega||'',
      previsaoEntrega:analisePdfCompra.pedido?.previsao_entrega||'',
    })
    setOcupadoMateriais(false)
    if(ok){setAnalisePdfCompra(null);setSelecionadosPdfCompra([]);setMensagemMateriais('PDF validado. Os itens confirmados foram marcados como comprados; os demais continuam pendentes.')}
  }

  async function atualizarFluxoMateriais(mensagem:string){
    if(pacoteTecnicoId){
      const sep=await supabase.from('pacote_tecnico_separacoes').select('sobra_estoque_id,status').eq('pacote_id',pacoteTecnicoId).neq('status','cancelado')
      const sobraIds=[...new Set((sep.data||[]).map((x:any)=>x.sobra_estoque_id).filter(Boolean))] as string[]
      const recalc=await recalcularAproveitamentoPacote(pacoteTecnicoId,sobraIds)
      if(!recalc.ok)setMensagemMateriais(`${mensagem} A lista técnica foi salva, mas o recálculo de compra precisa de conferência: ${recalc.error||'erro no recálculo'}.`)
      else{
        // Alterar a lista técnica não emite uma compra. O usuário precisa
        // validar a categoria e gerar explicitamente sua lista de cotação.
        setMensagemMateriais(mensagem+(lotesCotacao.length?' Confira se precisa reemitir alguma cotação já gerada.':''))
      }
    }else setMensagemMateriais(mensagem)
    await carregar()
  }

  async function editarMaterialCentral(m:MaterialTecnico){
    const qtdAtual=Number(m.quantidade_ajustada??m.quantidade_tecnica??0)
    const quantidade=window.prompt(`Quantidade de ${m.codigo||m.descricao}:`,String(qtdAtual).replace('.',','))
    if(quantidade==null)return
    const descricao=window.prompt(categoriaMaterialTecnico(m.categoria)==='vidro'?'Descrição / medida do vidro:':'Descrição do material:',m.descricao)
    if(descricao==null||!descricao.trim())return
    let corte=m.comprimento_corte_mm??null
    if(categoriaMaterialTecnico(m.categoria)==='perfil'){
      const valorCorte=window.prompt('Medida / corte em mm (deixe vazio quando não se aplicar):',corte?String(corte):'')
      if(valorCorte==null)return
      corte=valorCorte.trim()?numeroEntrada(valorCorte):null
    }
    const motivo=window.prompt('Motivo da alteração:','Ajuste após conferência da obra')||''
    if(motivo.trim().length<3)return
    setOcupadoMateriais(true);setErro('')
    const r=await ajustarMaterial(m.id,{quantidade_ajustada:Math.max(0,numeroEntrada(quantidade)),descricao:descricao.trim(),comprimento_corte_mm:corte,justificativa_ajuste:motivo})
    setOcupadoMateriais(false)
    if(!r.ok){setErro(r.error||'Não foi possível alterar o material.');return}
    await atualizarFluxoMateriais(`${m.codigo||m.descricao} atualizado. Compras recalculadas com a nova necessidade.`)
  }

  async function substituirMaterialCentral(m:MaterialTecnico){
    const escopo=window.prompt('Substituição de perfil/acessório: digite OBRA para alterar somente esta venda ou GERAL para solicitar alteração da receita técnica de futuras obras.','OBRA')?.trim().toUpperCase()
    if(!escopo)return
    if(escopo==='GERAL'){
      setErro('Substituição geral não aplicada: é necessário identificar a receita técnica, linha e tipologia na Engenharia e aprovar uma nova versão. Nenhum material foi alterado.')
      return
    }
    if(escopo!=='OBRA'){setErro('Escolha OBRA ou GERAL. Nenhuma substituição foi feita.');return}
    const codigo=window.prompt(`Código do material que substituirá ${m.codigo||m.descricao} SOMENTE NESTA OBRA:`,'')?.trim()
    if(!codigo)return
    const pr=await supabase.from('produtos').select('id,codigo,nome,unidade,tamanho_barra_mm,foto_url,categoria').ilike('codigo',codigo).limit(5)
    const produto=((pr.data||[]) as ProdutoMaterial[]).find(p=>String(p.codigo||'').toLocaleLowerCase('pt-BR')===codigo.toLocaleLowerCase('pt-BR'))
    if(!produto){setErro(`Não encontrei o código ${codigo} no cadastro de produtos.`);return}
    const catNova=categoriaMaterial(produto.categoria)
    const catAtual=categoriaMaterialTecnico(m.categoria)
    if(catAtual!=='outros'&&catNova!==catAtual){setErro(`O código ${produto.codigo} pertence a outra categoria. Faça a troca dentro da categoria correta.`);return}
    const motivo=window.prompt('Motivo da substituição:','Substituição validada para esta obra')||''
    if(motivo.trim().length<3)return
    setOcupadoMateriais(true);setErro('')
    const r=await ajustarMaterial(m.id,{produto_id:produto.id,codigo:produto.codigo||null,descricao:produto.nome||produto.codigo||m.descricao,comprimento_barra_mm:produto.tamanho_barra_mm||m.comprimento_barra_mm||null,justificativa_ajuste:`Substituído ${m.codigo||m.descricao} por ${produto.codigo||produto.nome}. ${motivo}`})
    setOcupadoMateriais(false)
    if(!r.ok){setErro(r.error||'Não foi possível substituir o material.');return}
    await atualizarFluxoMateriais(`${m.codigo||m.descricao} substituído por ${produto.codigo||produto.nome}. Histórico preservado.`)
  }

  async function excluirMaterialCentral(m:MaterialTecnico){
    if(!window.confirm(`Excluir ${m.codigo||m.descricao} desta venda?`))return
    const motivo=window.prompt('Motivo da exclusão:','Material retirado após conferência')||''
    if(motivo.trim().length<3)return
    setOcupadoMateriais(true);setErro('')
    const r=await excluirMaterialDoPacote(m.id,motivo)
    setOcupadoMateriais(false)
    if(!r.ok){setErro(r.error||'Não foi possível excluir o material.');return}
    await atualizarFluxoMateriais(`${m.codigo||m.descricao} retirado desta venda e lista de compras recalculada.`)
  }

  async function adicionarMaterialCentral(){
    if(!pacoteTecnicoId){setErro('Esta venda ainda não possui pacote técnico.');return}
    const codigo=window.prompt('Código do material (opcional):','')?.trim()||''
    let produto:ProdutoMaterial|null=null
    if(codigo){
      const pr=await supabase.from('produtos').select('id,codigo,nome,unidade,tamanho_barra_mm,foto_url,categoria').ilike('codigo',codigo).limit(5)
      produto=(((pr.data||[]) as ProdutoMaterial[]).find(p=>String(p.codigo||'').toLocaleLowerCase('pt-BR')===codigo.toLocaleLowerCase('pt-BR')))||null
      if(!produto&&!window.confirm(`O código ${codigo} não está cadastrado. Deseja incluir este material manualmente nesta venda?`))return
    }
    const descricao=window.prompt(categoriaMaterialAberta==='vidro'?'Descrição e medida do vidro:':'Descrição do material:',produto?.nome||'')?.trim()
    if(!descricao)return
    const quantidade=window.prompt('Quantidade:','1')
    if(quantidade==null)return
    const cor=window.prompt('Cor / acabamento (opcional):','')?.trim()||null
    let corte:number|null=null
    if(categoriaMaterialAberta==='perfil'){
      const valor=window.prompt('Medida / corte em mm (opcional):','')
      if(valor==null)return
      corte=valor.trim()?numeroEntrada(valor):null
    }
    const motivo=window.prompt('Motivo da inclusão:','Material acrescentado após conferência')||''
    if(motivo.trim().length<3)return
    const categoriaBanco=categoriaMaterialAberta==='acessorios'?'acessorio':categoriaMaterialAberta==='outros'?'outro':categoriaMaterialAberta
    setOcupadoMateriais(true);setErro('')
    const r=await adicionarMaterialManual(pacoteTecnicoId,{categoria:categoriaBanco as any,produto_id:produto?.id||null,codigo:produto?.codigo||codigo||null,descricao,unidade:produto?.unidade||'UN',cor_ref:cor,quantidade:Math.max(0,numeroEntrada(quantidade)),comprimento_corte_mm:corte,comprimento_barra_mm:produto?.tamanho_barra_mm||null,justificativa:motivo})
    setOcupadoMateriais(false)
    if(!r.ok){setErro(r.error||'Não foi possível adicionar o material.');return}
    await atualizarFluxoMateriais(`${produto?.codigo||codigo||descricao} incluído nesta venda e conectado à lista de compras.`)
  }

  async function adicionarCustoExtra(){
    if(!venda)return
    const tipo=window.prompt('Tipo do custo: frete, instalação, mão de obra, nota fiscal ou outros','Frete')
    if(tipo==null||!tipo.trim())return
    const descricao=window.prompt('Descrição do custo:',tipo.trim())
    if(descricao==null||!descricao.trim())return
    const valor=window.prompt('Valor do custo:', '')
    if(valor==null)return
    const valorNum=numeroEntrada(valor)
    if(valorNum<=0){setErro('Informe um valor válido para o custo extra.');return}
    const fornecedor=window.prompt('Fornecedor / responsável (opcional):','')
    if(fornecedor==null)return
    const pedido=window.prompt('Pedido / documento (opcional):','')
    if(pedido==null)return
    const prazo=window.prompt('Prazo (opcional):','')
    if(prazo==null)return
    const previsao=window.prompt('Previsão de pagamento/entrega AAAA-MM-DD (opcional):','')
    if(previsao==null)return
    const observacoes=window.prompt('Observações (opcional):','')
    if(observacoes==null)return
    setOcupadoMateriais(true);setErro('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const resp=await fetch('/api/vendas/custos-extra',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({vendaId:venda.id,tipo,descricao,valor:valorNum,fornecedor,pedido,prazo,previsao,observacoes})})
      const json=await resp.json().catch(()=>({}))
      if(!resp.ok)throw new Error(json?.error||'Não foi possível lançar o custo extra.')
      setMensagemMateriais('Custo extra lançado. CMV e margem real recalculados.')
      await carregar()
      setAba('custos')
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível lançar o custo extra.')}
    finally{setOcupadoMateriais(false)}
  }

  const totalRecebimentoFormas=Math.round(recebimento.pagamentos.reduce((s,p)=>s+numeroEntrada(p.valor),0)*100)/100
  const formasInvalidas=recebimento.pagamentos.length===0||recebimento.pagamentos.length>30||recebimento.pagamentos.some(p=>{
    const v=numeroEntrada(p.valor)
    return !p.forma||!p.valor.trim()||v<=0||!Number.isFinite(v)||Math.abs(v*100-Math.round(v*100))>0.00001||(p.forma==='cartao_credito'&&(!Number.isInteger(Number(p.parcelas))||Number(p.parcelas)<1||Number(p.parcelas)>18))
  })
  const descontoRecebimento=numeroEntrada(recebimento.desconto)
  const baixaTotalRecebimento=totalRecebimentoFormas+descontoRecebimento
  const recebimentoInvalido=formasInvalidas||totalRecebimentoFormas<=0||descontoRecebimento<0||Math.abs(descontoRecebimento*100-Math.round(descontoRecebimento*100))>0.00001||baixaTotalRecebimento>aReceber+0.009

  async function registrarRecebimento(){
    if(salvandoRecebimentoRef.current||!venda||!cliente)return
    if(formasInvalidas){setErro('Informe um valor positivo, com até duas casas decimais, para cada forma de pagamento.');return}
    const valor=totalRecebimentoFormas
    const desconto=descontoRecebimento
    const totalBaixado=valor+desconto
    if(valor<=0){setErro('Informe um valor recebido válido.');return}
    if(desconto<0){setErro('O desconto não pode ser negativo.');return}
    if(totalBaixado>aReceber+0.009){setErro('O valor recebido mais o desconto não pode ultrapassar o saldo da venda.');return}
    salvandoRecebimentoRef.current=true
    setSalvando(true);setErro('')
    try{
      const r=await registrarRecebimentoVendaComDesconto({
        vendaObraId:venda.id,
        clienteId:venda.cliente_id,
        valorRecebido:valor,
        desconto,
        dataRecebimento:recebimento.data,
        forma:recebimento.pagamentos[0].forma,
        formas:recebimento.pagamentos.map(p=>({forma:p.forma,valor:numeroEntrada(p.valor),...(p.forma==='cartao_credito'?{parcelas:Number(p.parcelas)}:{})})),
        referencia:recebimento.referencia,
        observacoes:recebimento.observacoes,
      })
      if(!r.ok){setErro(r.error||'Não foi possível registrar o recebimento.');return}
      setModalRecebimento(false)
      setUltimoReciboIdVenda(r.recebimentoId||null)
      setRecebimento({pagamentos:[{forma:'pix',valor:'',parcelas:''}],desconto:'',data:dataInputLocal(new Date()),referencia:'',observacoes:''})
      await carregar()
    }catch(e){
      setErro(e instanceof Error?e.message:'Falha ao registrar recebimento. Confira o histórico antes de tentar novamente.')
    }finally{
      salvandoRecebimentoRef.current=false
      setSalvando(false)
    }
  }

  async function aplicarDescontoGeral(){
    if(salvandoDesconto||!venda||!podeDescontoGeral)return
    const desconto=numeroEntrada(descontoGeral)
    const novoTotal=Math.round((valorVenda-desconto)*100)/100
    if(desconto<=0||Math.abs(desconto*100-Math.round(desconto*100))>0.00001||novoTotal<=0){
      setErro('Informe um desconto comercial válido, inferior ao valor da venda.');return
    }
    if(novoTotal<recebido-0.009){
      setErro('O valor final da venda não pode ser menor que o valor já recebido.');return
    }
    if(valorVendaDifereFinanceiro){
      setErro('Há diferença entre o preço da venda e os títulos financeiros. Concilie antes de aplicar o desconto.');return
    }
    if(!window.confirm('Confirmar desconto comercial de '+moeda(desconto)+'? O novo valor da venda será '+moeda(novoTotal)+', e o saldo financeiro será recalculado.'))return
    setSalvandoDesconto(true);setErro('');setMensagemFinanceira('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const justificativa='Desconto comercial geral de '+moeda(desconto)+'. '+(motivoDesconto.trim()||'Negociação comercial com o cliente.')
      const resp=await fetch('/api/vendas/cmv/revisao-venda',{method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({
          vendaId:venda.id,acao:'corrigido',valor:novoTotal,valorAnterior:valorVenda,
          justificativa,ajustarParcela:true,
        }),
      })
      const json=await resp.json().catch(()=>({}))
      if(!resp.ok)throw new Error(json.error||'Não foi possível aplicar o desconto geral.')
      setDescontoGeral('');setMotivoDesconto('')
      await carregar()
      setMensagemFinanceira('Desconto geral aplicado e auditado. Valor final da venda: '+moeda(novoTotal)+'.')
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível aplicar o desconto geral.')}
    finally{setSalvandoDesconto(false)}
  }

  function abrirAjusteRecebimento(r:RecebimentoVenda,acao:'alterar'|'cancelar'){
    if(acao==='alterar'&&r.forma==='multiplo'&&!r.formas?.length){
      setErro('Não foi possível recuperar as formas originais deste pagamento. Consulte o financeiro antes de corrigir.');return
    }
    setErro('');setMensagemFinanceira('')
    setEdicaoRecebimento({
      id:r.id,valorEsperado:Number(r.valor||0),acao,
      pagamentos:(r.formas?.length?r.formas:[{forma:r.forma||'pix',valor:Number(r.valor||0),parcelas:r.cartao_parcelas}]).map(f=>({
        forma:f.forma,valor:Number(f.valor).toFixed(2).replace('.',','),parcelas:String(f.parcelas??''),
      })),
      desconto:Number(r.desconto||0)>0?Number(r.desconto||0).toFixed(2).replace('.',','):'',
      data:r.data_recebimento||dataInputLocal(new Date()),
      referencia:r.referencia||'',observacoes:r.observacoes||'',motivo:'',
    })
  }

  async function confirmarAjusteRecebimento(){
    if(!edicaoRecebimento||!venda||salvandoAjuste)return
    const ed=edicaoRecebimento
    if(ed.motivo.trim().length<8){setErro('Informe o motivo com pelo menos 8 caracteres.');return}
    const total=Math.round(ed.pagamentos.reduce((s,p)=>s+numeroEntrada(p.valor),0)*100)/100
    const desconto=numeroEntrada(ed.desconto)
    if(ed.acao==='alterar'&&(
      !ed.data||ed.pagamentos.some(p=>numeroEntrada(p.valor)<=0||
        Math.abs(numeroEntrada(p.valor)*100-Math.round(numeroEntrada(p.valor)*100))>0.00001||
        (p.forma==='cartao_credito'&&(!Number.isInteger(Number(p.parcelas))||Number(p.parcelas)<1||Number(p.parcelas)>18)))
      ||total<=0||desconto<0||total+desconto>aReceber+ed.valorEsperado+Number(recebimentosVenda.find(r=>r.id===ed.id)?.desconto||0)+0.009
    )){setErro('Confira as novas formas de pagamento e o saldo disponível.');return}
    if(ed.acao==='cancelar'&&!window.confirm('Cancelar este recebimento de '+moeda(ed.valorEsperado)+'? Esta ação estornará a baixa e ficará registrada no histórico.'))return
    if(ed.acao==='alterar'&&!window.confirm('Confirmar correção auditada? O pagamento anterior será cancelado e substituído por um novo recebimento.'))return
    setSalvandoAjuste(true);setErro('');setMensagemFinanceira('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const resposta=await fetch('/api/vendas/financeiro/ajustar-recebimento',{
        method:'POST',
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({
          vendaId:venda.id,recebimentoId:ed.id,acao:ed.acao,motivo:ed.motivo.trim(),
          valorEsperado:ed.valorEsperado,
          ...(ed.acao==='alterar'?{
            formas:ed.pagamentos.map(p=>({forma:p.forma,valor:numeroEntrada(p.valor).toFixed(2),...(p.forma==='cartao_credito'?{parcelas:Number(p.parcelas)}:{})})),
            desconto,dataRecebimento:ed.data,referencia:ed.referencia,observacoes:ed.observacoes,
          }:{}),
        }),
      })
      const json=await resposta.json().catch(()=>({}))
      if(!resposta.ok)throw new Error(json.error||'Não foi possível ajustar o recebimento.')
      setEdicaoRecebimento(null)
      await carregar()
      setMensagemFinanceira(ed.acao==='cancelar'
        ?'Recebimento cancelado, saldo revertido e motivo registrado no histórico.'
        :'Recebimento anterior cancelado e substituído, com histórico e novo recibo.')
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível concluir a operação.')}
    finally{setSalvandoAjuste(false)}
  }

  async function prepararFluxoCompleto(){
    if(!venda)return
    setPreparandoFluxo(true);setErro('');setMensagemFluxo('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const chamar=async(body:Record<string,unknown>)=>{
        const resp=await fetch('/api/vendas/reconstruir-fluxo',{
          method:'POST',
          headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
          body:JSON.stringify({vendaId:venda.id,...body}),
        })
        const json=await resp.json().catch(()=>({}))
        if(!resp.ok){
          if(json?.code==='wvetro_ambiguo'&&Array.isArray(json?.candidatos)){
            const numeros=json.candidatos.map((x:any)=>`#${x.wvetro_numero}`).join(', ')
            throw new Error(`${json.error} Candidatos: ${numeros}`)
          }
          throw new Error(json?.error||'Não foi possível preparar o fluxo da obra.')
        }
        return json
      }

      const preparado=await chamar({acao:'preparar'})
      const pacoteAtual=await supabase.from('pacotes_tecnicos').select('id,status').eq('orcamento_id',venda.orcamento_id).neq('status','substituido').order('created_at',{ascending:false}).limit(1).maybeSingle()
      let pacoteId=pacoteAtual.data?.id||null

      if(preparado.revisaoCriada||!pacoteId){
        const usuario=await usuarioAtual()
        const gerado=await gerarPacoteTecnico(venda.orcamento_id,'projeto_conferido',usuario,{perdaCorteMm:0,minimoSobraReaproveitavelMm:300})
        if(!gerado.ok)throw new Error(gerado.error||'Não foi possível gerar o pacote técnico da obra.')
        pacoteId=gerado.pacote.id
      }

      // A criação do pacote técnico não deve antecipar a compra:
      // o comprador receberá cards apenas após validar e emitir a cotação.
      setMensagemFluxo(
        `${preparado.mensagem} Pacote técnico ${pacoteId?'gerado/conferível':'preparado'}. Confira Materiais e clique em Validar e gerar cotação por categoria. As ordens de Produção permanecem sujeitas à Medição Final e à liberação técnica.`
      )
      await carregar()
    }catch(e){
      setErro(e instanceof Error?e.message:'Falha ao preparar o fluxo completo da obra.')
    }finally{
      setPreparandoFluxo(false)
    }
  }

  function atualizarOrdemVisualAbas(novaOrdem: readonly Aba[]){
    const normalizada=normalizarOrdemAbasObra(novaOrdem)
    setOrdemAbas(normalizada)
    setErroSalvarAbas(!usuarioOrdemAbasId||!salvarOrdemAbasObra(usuarioOrdemAbasId,normalizada))
  }

  function moverAbaUmaPosicao(id:Aba,direcao:-1|1){
    const posicao=ordemAbas.indexOf(id)
    const destino=posicao+direcao
    if(posicao<0||destino<0||destino>=ordemAbas.length)return
    const nova=[...ordemAbas]
    ;[nova[posicao],nova[destino]]=[nova[destino],nova[posicao]]
    atualizarOrdemVisualAbas(nova)
  }

  if(carregando)return <div className="min-h-screen bg-slate-50 p-8 text-center text-slate-400"><Loader2 className="mx-auto mb-2 animate-spin"/>Carregando central da venda...</div>
  if(!venda||!cliente)return <div className="min-h-screen bg-slate-50 p-8 text-red-600">{erro||'Venda não encontrada.'}</div>

  const abas=ordemAbas.map(id=>ABAS_OBRA_PADRAO.find(a=>a.id===id)).filter((a):a is typeof ABAS_OBRA_PADRAO[number]=>Boolean(a))

  return <div className="min-h-screen bg-slate-50">
    {aba==='tipologias'?<header className="border-b bg-white">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center justify-between gap-4 px-4 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link href={`/clientes/${clienteId}`} aria-label="Voltar ao cliente" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft size={19}/></Link>
          <div><p className="text-xs text-slate-400">Obras <span className="px-1">›</span> Obra #{obra?.numero||numeroOrcamento(orcamento)} – {cliente.nome}</p>
            <div className="mt-1 flex flex-wrap items-center gap-3"><h1 className="text-xl font-bold text-slate-900">Obra #{obra?.numero||numeroOrcamento(orcamento)} – {cliente.nome}</h1>
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">Vendido</span></div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
          <div className="border-l pl-4"><span className="block text-slate-500">Cliente</span><b>{cliente.nome}</b></div>
          <div className="border-l pl-4"><span className="block text-slate-500">Valor da venda</span><b className="text-base text-slate-900">{moeda(valorVenda)}</b></div>
          <div className="border-l pl-4"><span className="block text-slate-500">Setor em consulta</span><b className="rounded-full bg-blue-50 px-2 py-1 text-blue-700">Conferência técnica</b></div>
          <details className="relative"><summary className="cursor-pointer list-none rounded-lg border border-blue-200 px-4 py-2 text-xs font-bold text-blue-800">Ações ▾</summary>
            <div className="absolute right-0 z-30 mt-2 w-60 space-y-1 rounded-xl border bg-white p-2 shadow-xl">
              <button type="button" onClick={()=>setModalRecebimento(true)} className="block w-full rounded-lg p-2 text-left text-xs hover:bg-slate-100">Registrar recebimento</button>
              <button type="button" disabled={preparandoFluxo} onClick={()=>void prepararFluxoCompleto()} className="block w-full rounded-lg p-2 text-left text-xs hover:bg-slate-100 disabled:opacity-50">Preparar fluxo da obra</button>
              <Link href={`/orcamento/${venda.orcamento_id}/composicao`} className="block rounded-lg p-2 text-xs hover:bg-slate-100">Abrir orçamento</Link>
              <button type="button" onClick={()=>setAba('medida-final')} className="block w-full rounded-lg p-2 text-left text-xs hover:bg-slate-100">Medida Final</button>
            </div>
          </details>
        </div>
      </div>
    </header>:<header className="border-b bg-white">
      <div className="mx-auto max-w-7xl px-4 py-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex gap-3">
            <Link href={`/clientes/${clienteId}`} className="mt-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft size={20}/></Link>
            <div>
              <div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-bold text-slate-900">{obra?.nome||`Venda #${venda.numero||'—'}`}</h1><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">{status(venda.status||'ativa')}</span></div>
              <p className="mt-1 text-sm text-slate-500">{cliente.nome} · {numeroFonteWVetro(venda,orcamento)?`W.Vetro #${numeroFonteWVetro(venda,orcamento)} · Orçamento Atlas #${orcamento?.numero||'—'}`:`Orçamento #${numeroOrcamento(orcamento)}`}{obra?.numero?` · Obra #${obra.numero}`:''}</p>
              {venda.config_snapshot?.wvetro_historico?.numero&&<p className="mt-1 inline-block rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-900">WVetro #{venda.config_snapshot.wvetro_historico.numero} vinculado à venda histórica · valor original preservado</p>}
              <p className="mt-1 text-xs text-slate-400">Venda confirmada em {dataBR(venda.confirmado_em)}{venda.confirmado_por_nome?` por ${venda.confirmado_por_nome}`:''}</p>
              <VendaMedidaStatus clienteId={clienteId} obraId={venda.obra_id||null} orcamentoId={venda.orcamento_id} onAbrir={()=>setAba('medida-final')}/>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>setModalRecebimento(true)} className="inline-flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-2 text-sm font-bold text-white"><Wallet size={15}/>Registrar recebimento</button>
            <button id="atlas-preparar-fluxo-obra" disabled={preparandoFluxo} onClick={()=>void prepararFluxoCompleto()} className="inline-flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800 disabled:opacity-50">{preparandoFluxo?<Loader2 size={15} className="animate-spin"/>:<RefreshCw size={15}/>}Preparar fluxo da obra</button>
            <Link href={`/orcamento/${venda.orcamento_id}/composicao`} className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-2 text-sm font-bold text-slate-700"><FileText size={15}/>Abrir orçamento</Link>
          </div>
        </div>
      </div>
    </header>}

    <main className={'mx-auto px-4 py-5 '+(aba==='tipologias'?'max-w-[1680px]':'max-w-7xl')}>
      {erro&&<div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</div>}
      {mensagemFluxo&&<div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{mensagemFluxo}</div>}
      {!venda.obra_id&&<VendaVincularObra vendaId={venda.id} clienteNome={cliente.nome} cidadeCliente={cliente.cidade} onVinculada={carregar}/>}

      {aba!=='tipologias'&&<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <Kpi titulo="Valor da venda" valor={moeda(valorVenda)} acao={<button type="button" onClick={()=>{setAbrirEdicaoValorVenda(true);setAba('custos')}} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"><Pencil size={13}/>Conferir / corrigir valor</button>}/>
        <Kpi titulo="Recebido" valor={moeda(recebido)} detalhe={`${pct(recebido,valorVenda).toFixed(0)}% recebido`}/>
        <Kpi titulo="A receber" valor={moeda(aReceber)} destaque/>
        <Kpi titulo="Custo previsto c/ sobra" valor={custoPrevistoBase>0||previsaoCmvRevisada?.vendaId===vendaId&&previsaoCmvRevisada.valor!==null?moeda(custoPrevistoBase):'—'} detalhe={previsaoCmvRevisada?.vendaId===vendaId&&previsaoCmvRevisada.valor!==null?'Conferido na aba Custos / CMV':undefined}/>
        <Kpi titulo="Custo realizado (parcial)" valor={custoRealizado>0?moeda(custoRealizado):'—'} detalhe={custoRealizado>0?cmvReal.toFixed(1)+'% da venda já lançado como custo':'Sem custo real registrado. Cotação não é compra.'}/>
        <Kpi titulo="Margem prevista" valor={custoPrevistoBase>0?margemPrevista.toFixed(1)+'%':'—'}/>
        <Kpi titulo="Markup" valor={markup>0?`${markup.toFixed(2)}x`:'—'}/>
      </div>}

      {valorVendaDifereFinanceiro&&<div role="alert" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">A venda está em {moeda(valorVenda)}, mas os títulos financeiros ativos somam {moeda(totalTitulosAtivos)}. Confira e concilie o Financeiro; nenhuma parcela ou recebimento foi alterado automaticamente.</div>}
      {aba!=='tipologias'&&<div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <Progresso titulo="Venda" valor={100} detalhe="Orçamento confirmado e venda criada" ativo={painelEtapa==='venda'} onClick={()=>setPainelEtapa(painelEtapa==='venda'?null:'venda')}/>
        <Progresso titulo="Financeiro" valor={pct(Math.max(0,valorVenda-aReceber),valorVenda)} detalhe={`${moeda(recebido)} de ${moeda(valorVenda)}`} ativo={painelEtapa==='financeiro'} onClick={()=>setPainelEtapa(painelEtapa==='financeiro'?null:'financeiro')}/>
        <Progresso titulo="Compras" valor={progressoCompras} detalhe={totalAcompanhar?`${comprasEfetivadas} de ${totalAcompanhar} itens no Kanban comprados` : 'Sem lista de compras'} ativo={painelEtapa==='compras'} onClick={()=>setPainelEtapa(painelEtapa==='compras'?null:'compras')}/>
        <Progresso titulo="Mercadoria recebida" valor={progressoMercadoria} detalhe={totalAcompanhar?`${comprasRecebidas} de ${totalAcompanhar} itens no Kanban Recebido (não atesta NF/estoque)` : 'Sem lista de compras'} ativo={painelEtapa==='mercadoria'} onClick={()=>setPainelEtapa(painelEtapa==='mercadoria'?null:'mercadoria')}/>
        <Progresso titulo="Produção" valor={progressoProducao} detalhe={ordens.length?`${ordensConcluidas} de ${ordens.length} ordem(ns) concluídas`:(setorPorNome.producao?.nome||'Ainda não liberada')} ativo={painelEtapa==='producao'} onClick={()=>setPainelEtapa(painelEtapa==='producao'?null:'producao')}/>
        <Progresso titulo="Instalação" valor={progressoInstalacao} detalhe={fluxoVenda.totalPecas?String(fluxoVenda.quantidadeFinalizada)+' de '+String(fluxoVenda.totalPecas)+' peça(s) finalizadas; '+String(fluxoVenda.quantidadeInstalada)+' instaladas fisicamente':'Aguardando conferência das tipologias'} ativo={painelEtapa==='instalacao'} onClick={()=>setPainelEtapa(painelEtapa==='instalacao'?null:'instalacao')}/>
      </div>}

      {aba!=='tipologias'&&painelEtapa&&<section className="mt-4 overflow-hidden rounded-2xl border border-blue-200 bg-white shadow-sm">
        <div className="flex items-start justify-between gap-3 border-b border-blue-100 bg-blue-50/40 px-5 py-4">
          <div>
            <h2 className="font-bold text-slate-900">
              {painelEtapa==='financeiro'?'Detalhamento financeiro':
               painelEtapa==='compras'?'Detalhamento de compras':
               painelEtapa==='mercadoria'?'Mercadoria recebida':
               painelEtapa==='producao'?'Detalhamento da produção':
               painelEtapa==='instalacao'?'Detalhamento da instalação':'Resumo da venda'}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {painelEtapa==='compras'?'Clique em cada categoria para ver o que foi comprado, o que falta chegar e o fornecedor.':
               painelEtapa==='mercadoria'?'Acompanhe o que já entrou na obra e o que ainda está pendente de recebimento.':
               painelEtapa==='producao'?'Veja o que já foi produzido e o que ainda falta fabricar.':
               painelEtapa==='financeiro'?'Recebimentos, saldo e parcelas desta venda.':
               painelEtapa==='instalacao'?'Acompanhe o estágio de instalação desta obra.':'Dados do fechamento que originou esta venda.'}
            </p>
          </div>
          <button type="button" onClick={()=>setPainelEtapa(null)} className="grid h-8 w-8 place-items-center rounded-lg border bg-white text-slate-500 hover:bg-slate-50"><X size={15}/></button>
        </div>

        {(painelEtapa==='compras'||painelEtapa==='mercadoria')&&<div className="p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(['perfil','vidro','acessorios','outros'] as const).map(cat=>{
              const lista=comprasPorCategoria[cat]
              const progresso=painelEtapa==='compras'
                ? progressoItens(lista,item=>compraEfetivada(item.status))
                : progressoItens(lista,item=>Boolean(item.recebido_em)||String(item.status||'').toLowerCase()==='recebido')
              return <button key={cat} type="button" onClick={()=>setCategoriaAberta(cat)} className={`rounded-xl border p-4 text-left transition hover:border-blue-300 ${categoriaAberta===cat?'border-blue-500 bg-blue-50/30 ring-2 ring-blue-100':'border-slate-200 bg-white'}`}>
                <div className="flex items-center justify-between gap-2"><b className="text-sm text-slate-800">{rotuloCategoria(cat)}</b><span className="text-xs font-bold text-slate-600">{Math.round(progresso)}%</span></div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-blue-600" style={{width:`${progresso}%`}}/></div>
                <p className="mt-2 text-[11px] text-slate-500">{lista.length} item(ns) nesta categoria</p>
              </button>
            })}
          </div>

          <div className="mt-4 overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-3 py-2.5">Item / {rotuloCategoria(categoriaAberta)}</th>
                  <th className="px-3 py-2.5">Solicitado</th>
                  <th className="px-3 py-2.5">{painelEtapa==='compras'?'Comprado':'Recebido'}</th>
                  <th className="px-3 py-2.5">Falta chegar</th>
                  <th className="px-3 py-2.5">Fornecedor</th>
                  <th className="px-3 py-2.5">Previsão</th>
                  <th className="px-3 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody>
                {listaCategoria.map(item=>{
                  const cot=cotacaoPorNecessidade[item.id]
                  const fornecedor=cot?.fornecedor_id?fornecedoresCompras[cot.fornecedor_id]?.nome:null
                  const dados=dadosCompra(item)
                  const comprado=compraEfetivada(item.status)
                  const recebidoItem=Boolean(item.recebido_em)||String(item.status||'').toLowerCase()==='recebido'
                  const qtd=Number(item.quantidade||0)
                  const unidade=item.unidade||''
                  const quantidadeMostrada=painelEtapa==='compras'?(comprado?qtd:0):(recebidoItem?qtd:0)
                  const falta=recebidoItem?0:qtd
                  return <tr key={item.id} className="border-t">
                    <td className="px-3 py-3 font-semibold text-slate-800">{item.descricao||rotuloCategoria(categoriaAberta)}</td>
                    <td className="px-3 py-3 text-slate-600">{qtd} {unidade}</td>
                    <td className="px-3 py-3 font-semibold text-slate-700">{quantidadeMostrada} {unidade}</td>
                    <td className="px-3 py-3 text-slate-600">{falta} {unidade}</td>
                    <td className="px-3 py-3 text-slate-600">{fornecedor||'—'}</td>
                    <td className="px-3 py-3 text-slate-600">{dataBR(cot?.previsao_entrega)}</td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs font-bold ${recebidoItem?'bg-emerald-100 text-emerald-700':comprado?'bg-amber-100 text-amber-700':'bg-slate-100 text-slate-600'}`}>{recebidoItem?'Recebido':status(item.status)}</span></td>
                  </tr>
                })}
                {!listaCategoria.length&&<tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-slate-400">Nenhum item de {rotuloCategoria(categoriaAberta).toLowerCase()} vinculado a esta obra.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>}

        {painelEtapa==='financeiro'&&<div className="p-4">
          <div className="mb-4 grid gap-3 sm:grid-cols-3"><Kpi titulo="Valor da venda" valor={moeda(valorVenda)}/><Kpi titulo="Recebido" valor={moeda(recebido)}/><Kpi titulo="A receber" valor={moeda(aReceber)} destaque/></div>
          <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[700px] text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-400"><tr><th className="px-3 py-2.5">Documento</th><th>Vencimento</th><th>Valor</th><th>Pago</th><th>Desconto</th><th>Saldo</th><th>Status</th></tr></thead><tbody>{contas.map(c=><tr key={c.id} className="border-t"><td className="px-3 py-3">{c.documento||'Venda sob medida'}</td><td>{dataBR(c.vencimento)}</td><td>{moeda(c.valor)}</td><td>{moeda(c.valor_pago)}</td><td>{moeda(c.valor_desconto)}</td><td className="font-bold">{moeda(Math.max(0,Number(c.valor||0)-Number(c.valor_pago||0)-Number(c.valor_desconto||0)))}</td><td>{status(c.status)}</td></tr>)}{!contas.length&&<tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Nenhuma parcela vinculada.</td></tr>}</tbody></table></div>
        </div>}

        {painelEtapa==='producao'&&<div className="p-4">
          <div className="mb-4 grid gap-3 sm:grid-cols-3"><Kpi titulo="Ordens" valor={String(ordens.length)}/><Kpi titulo="Produzidas" valor={String(ordensConcluidas)}/><Kpi titulo="Faltam" valor={String(Math.max(0,ordens.length-ordensConcluidas))}/></div>
          <div className="overflow-x-auto rounded-xl border"><table className="w-full min-w-[760px] text-sm"><thead className="bg-slate-50 text-left text-xs text-slate-400"><tr><th className="px-3 py-2.5">Peça / ordem</th><th>Quantidade</th><th>Produzido</th><th>Falta</th><th>Status</th></tr></thead><tbody>{ordens.map(o=>{const qtd=Number(o.quantidade||1);const pronta=finalizada(o.status);return <tr key={o.id} className="border-t"><td className="px-3 py-3 font-semibold">OP #{o.numero||'—'} · {o.titulo||o.item_ref||'Peça'}</td><td>{qtd}</td><td>{pronta?qtd:0}</td><td>{pronta?0:qtd}</td><td><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-bold text-blue-700">{status(o.status)}</span></td></tr>})}{!ordens.length&&<tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Ainda não existem ordens de produção para esta venda.</td></tr>}</tbody></table></div>
        </div>}

        {painelEtapa==='instalacao'&&<div className="p-4">
          <div className="rounded-xl border p-4"><div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-violet-100 text-violet-700"><Wrench size={19}/></span>
            <div><b className="text-slate-800">{colunaInstalacao?.nome||'Instalação'}</b>
              <p className="text-xs text-slate-500">{fluxoVenda.quantidadeInstalada} de {fluxoVenda.totalPecas} peça(s) instaladas; checklist e pendências conferidos individualmente na aba Instalação.</p>
            </div></div></div>
          <div className="mt-3 grid gap-2 md:grid-cols-2">{itensInstalacao.map((item:any,idx:number)=>{
            const ref=refItemProducaoInstalacao(item,idx)
            const reg=instalacoes.find(i=>i.item_ref===ref)
            return <div key={ref} className="flex items-center justify-between rounded-xl border p-3">
              <div><b className="text-sm">{item.ambiente||item.descricao||item.configuracao_nome||'Tipologia '+(idx+1)}</b>
                <p className="text-xs text-slate-500">Instalado {Number(reg?.quantidade_instalada||0)} de {Number(reg?.quantidade||item.quantidade||1)}</p>
              </div>
              <span className="text-xs font-bold text-slate-600">{reg?.status==='instalado'&&!reg.pendencia?'Instalado':'Pendente / conferência'}</span>
            </div>
          })}</div>
        </div>}

        {painelEtapa==='venda'&&<div className="grid gap-3 p-4 md:grid-cols-2 lg:grid-cols-4">
          <Kpi titulo="Venda" valor={`#${venda.numero||'—'}`}/>
          <Kpi titulo={numeroFonteWVetro(venda,orcamento)?"W.Vetro":"Orçamento"} valor={`#${numeroFonteWVetro(venda,orcamento)||numeroOrcamento(orcamento)}`}/>
          <Kpi titulo="Valor" valor={moeda(valorVenda)}/>
          <Kpi titulo="Confirmação" valor={dataBR(venda.confirmado_em)} detalhe={venda.confirmado_por_nome?`Por ${venda.confirmado_por_nome}`:undefined}/>
        </div>}
      </section>}

      <div className="mt-5 border-b">
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
          {organizandoAbas&&<p className="mr-auto text-xs text-slate-600">Arraste os nomes ou use as setas para definir sua sequência de abas.</p>}
          {organizandoAbas&&<button type="button" onClick={()=>atualizarOrdemVisualAbas(ORDEM_ABAS_OBRA_PADRAO)} className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"><RotateCcw size={13}/>Restaurar padrão</button>}
          <button type="button" disabled={!usuarioOrdemAbasId} onClick={()=>{setOrganizandoAbas(!organizandoAbas);setAbaArrastando(null);setAbaDestino(null)}} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50"><GripVertical size={14}/>{organizandoAbas?'Concluir organização':'Organizar abas'}</button>
        </div>
        {erroSalvarAbas&&<p role="alert" className="mb-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Não foi possível salvar a sequência no navegador. Verifique se o armazenamento está habilitado.</p>}
        <div className="overflow-x-auto">
          <div className="flex min-w-max" role={organizandoAbas?undefined:'tablist'} aria-label="Seções da obra">
            {abas.map((a,index)=>organizandoAbas?
              <div key={a.id} draggable onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',a.id);setAbaArrastando(a.id)}}
                onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect='move';if(abaDestino!==a.id)setAbaDestino(a.id)}}
                onDrop={e=>{e.preventDefault();const idRecebido=e.dataTransfer.getData('text/plain');const origem=ORDEM_ABAS_OBRA_PADRAO.find(id=>id===idRecebido)||abaArrastando;if(origem)atualizarOrdemVisualAbas(moverAbaObra(ordemAbas,origem,a.id));setAbaArrastando(null);setAbaDestino(null)}}
                onDragEnd={()=>{setAbaArrastando(null);setAbaDestino(null)}}
                className={'flex shrink-0 cursor-grab items-center gap-1 rounded-t-lg border-2 px-2 py-2 text-sm font-semibold text-slate-800 active:cursor-grabbing '+(abaDestino===a.id?'border-blue-500 bg-blue-50':'border-transparent bg-slate-100')}>
                <GripVertical size={15} className="shrink-0 text-slate-400" aria-hidden="true"/>
                <span className="px-1">{a.label}</span>
                <button type="button" disabled={index===0} onClick={()=>moverAbaUmaPosicao(a.id,-1)} aria-label={'Mover '+a.label+' para a esquerda'} title="Mover para a esquerda" className="rounded p-1 text-blue-700 hover:bg-white disabled:opacity-25"><ArrowLeft size={14}/></button>
                <button type="button" disabled={index===abas.length-1} onClick={()=>moverAbaUmaPosicao(a.id,1)} aria-label={'Mover '+a.label+' para a direita'} title="Mover para a direita" className="rounded p-1 text-blue-700 hover:bg-white disabled:opacity-25"><ArrowRight size={14}/></button>
              </div>
            :<button key={a.id} role="tab" type="button" aria-selected={aba===a.id} onClick={()=>setAba(a.id)} className={'border-b-2 px-3 py-3 text-sm font-semibold '+(aba===a.id?'border-brand-navy text-brand-navy':'border-transparent text-slate-500 hover:text-slate-800')}>{a.label}</button>)}
          </div>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {aba==='visao'&&<>
          <VendaKanbanObra clienteId={clienteId} vendaId={vendaId}/>
          <div className="grid gap-5 lg:grid-cols-2">
            <Box titulo="Andamento da venda">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-xs text-slate-500">Venda → Financeiro → Compras → Produção → Instalação</p>
                <button type="button" onClick={()=>void carregar()} className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold text-slate-700">Atualizar</button>
              </div>
              <div className="space-y-2">
                {fluxoVenda.etapas.map(etapa=><button key={etapa.id} type="button" onClick={()=>setAba(etapa.aba)}
                  className="flex w-full items-center gap-3 rounded-xl border p-3 text-left hover:border-blue-300">
                  <span className={'flex h-8 w-8 shrink-0 items-center justify-center rounded-full '+(etapa.concluida?'bg-emerald-100 text-emerald-700':'bg-slate-100 text-slate-500')}>
                    {etapa.concluida?<CheckCircle2 size={17}/>:<ClipboardList size={17}/>}
                  </span>
                  <div className="min-w-0 flex-1">
                    <b className="text-sm text-slate-800">{etapa.nome}</b>
                    <p className="text-xs text-slate-500">{etapa.detalhe}</p>
                  </div>
                  <ChevronRight size={14} className="shrink-0 text-slate-400"/>
                </button>)}
              </div>
              <div role="status" className="mt-4 rounded-lg border bg-slate-50 p-3 text-xs text-slate-700">
                <b>{fluxoVenda.podeEncerrar?'Etapas operacionais conferidas':'Encerramento ainda não liberado'}</b>
                <p className="mt-1">{fluxoVenda.podeEncerrar
                  ?'Venda, financeiro, materiais, produção e checklist da instalação estão conferidos. Verifique notas, documentos e aceite do cliente antes de encerrar definitivamente.'
                  :'Falta confirmar: '+fluxoVenda.pendencias.join(', ')+'. A existência de um card não significa conclusão da etapa.'}</p>
              </div>
              <p className="mt-2 text-[11px] text-slate-500">O Financeiro continua ativo durante toda a obra. Este quadro é informativo e não encerra automaticamente o cadastro.</p>
            </Box>
            <Box titulo="Próximas informações da venda">
              <div className="grid gap-3 sm:grid-cols-2">
                <button onClick={()=>setAba('financeiro')} className="rounded-xl border p-4 text-left hover:border-brand-navy"><Wallet className="mb-2 text-emerald-600"/><b>Financeiro</b><p className="mt-1 text-xs text-slate-500">Parcelas, recebimentos e saldo desta venda.</p></button>
                <button onClick={()=>setAba('compras')} className="rounded-xl border p-4 text-left hover:border-brand-navy"><ShoppingCart className="mb-2 text-amber-600"/><b>Compras</b><p className="mt-1 text-xs text-slate-500">Material comprado e recebido para esta obra.</p></button>
                <button onClick={()=>setAba('producao')} className="rounded-xl border p-4 text-left hover:border-brand-navy"><Factory className="mb-2 text-blue-600"/><b>Produção</b><p className="mt-1 text-xs text-slate-500">Peças previstas e andamento da fabricação.</p></button>
                <button onClick={()=>setAba('instalacao')} className="rounded-xl border p-4 text-left hover:border-brand-navy"><Wrench className="mb-2 text-violet-600"/><b>Instalação</b><p className="mt-1 text-xs text-slate-500">Status e conclusão da instalação.</p></button>
              </div>
            </Box>
          </div>
        </>}

        {aba==='financeiro'&&<Box titulo="Financeiro desta venda">
          {mensagemFinanceira&&<div role="status" className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{mensagemFinanceira}</div>}
          {erro&&<div role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">{erro}</div>}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-3 text-sm"><span>Valor final da venda <b>{moeda(valorVenda)}</b></span><span>Recebido <b>{moeda(recebido)}</b></span><span>Saldo <b>{moeda(aReceber)}</b></span></div>
          <section className="mb-4 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold text-slate-800">Negociação e desconto geral da venda</h3></div>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div><p className="text-xs text-slate-500">Valor original da venda</p><b className="text-lg text-slate-900">{moeda(valorOriginalNegociacao)}</b></div>
              <div><p className="text-xs text-slate-500">Desconto comercial acumulado</p><b className="text-lg text-amber-700">{moeda(descontoComercialAcumulado)}</b></div>
              <div><p className="text-xs text-slate-500">Valor final negociado</p><b className="text-lg text-emerald-700">{moeda(valorVenda)}</b></div>
            </div>
            {revisoesDesconto.length>0&&<div className="mt-2 space-y-1 text-xs text-slate-700">{revisoesDesconto.slice(0,5).map(r=><p key={r.id}>Desconto registrado: {moeda(Math.max(0,Number(r.antes?.valor_venda||0)-Number(r.depois?.valor_venda||0)))} · {dataHoraBR(r.created_at)}{r.criado_por_nome?' · '+r.criado_por_nome:''} · {r.justificativa}</p>)}</div>}
            {podeDescontoGeral?<div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1.3fr_auto] sm:items-end">
              <label className="text-xs font-semibold text-slate-700">Novo desconto geral (R$)<input inputMode="decimal" value={descontoGeral} onChange={e=>setDescontoGeral(e.target.value)} placeholder="0,00" className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm"/></label>
              <label className="text-xs font-semibold text-slate-700">Motivo da negociação<input value={motivoDesconto} onChange={e=>setMotivoDesconto(e.target.value)} placeholder="Ex.: desconto aprovado no fechamento" className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm"/></label>
              <button type="button" disabled={salvandoDesconto||numeroEntrada(descontoGeral)<=0||valorVenda-numeroEntrada(descontoGeral)<=0} onClick={aplicarDescontoGeral} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{salvandoDesconto?'Aplicando...':'Aplicar desconto'}</button>
              <p className="text-xs font-semibold text-slate-700 sm:col-span-3">Novo valor negociado: {moeda(Math.max(0,valorVenda-numeroEntrada(descontoGeral)))}. O preço original e a justificativa permanecem no histórico. A parcela em aberto é ajustada junto com a venda.</p>
            </div>:<p className="mt-2 text-xs text-slate-600">A concessão do desconto comercial geral exige permissão financeira de edição concedida pelo Master.</p>}
          </section>
          <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-sm"><thead><tr className="border-b text-left text-xs text-slate-400"><th className="pb-2">Documento</th><th>Parcela</th><th>Vencimento</th><th>Valor</th><th>Pago</th><th>Desconto</th><th>Saldo</th><th>Status</th></tr></thead><tbody>
            {contas.map(c=><tr key={c.id} className="border-b"><td className="py-3">{c.documento||'Venda sob medida'}</td><td>{c.parcela||1}/{c.total_parcelas||1}</td><td>{dataBR(c.vencimento)}</td><td>{moeda(c.valor)}</td><td>{moeda(c.valor_pago)}</td><td className="font-semibold text-amber-700">{moeda(c.valor_desconto)}</td><td className="font-bold">{moeda(Math.max(0,Number(c.valor||0)-Number(c.valor_pago||0)-Number(c.valor_desconto||0)))}</td><td>{status(c.status)}</td></tr>)}
            {!contas.length&&<tr><td colSpan={8} className="py-8 text-center text-slate-400">Nenhuma conta vinculada a esta venda.</td></tr>}
          </tbody></table></div>
          <div className="mt-5 border-t pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><h3 className="text-sm font-bold text-slate-800">Histórico de recebimentos desta venda</h3>{idsReciboSelecionados.length>=2&&<Link target="_blank" rel="noopener noreferrer" href={`/financeiro/recibo/consolidado?clienteId=${encodeURIComponent(clienteId)}&vendaId=${encodeURIComponent(venda.id)}&ids=${encodeURIComponent(idsReciboSelecionados.join(','))}`} className="inline-flex items-center gap-1 rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white"><Receipt size={13}/>Gerar recibo dos {idsReciboSelecionados.length} selecionados</Link>}</div>
            {ultimoReciboIdVenda&&<div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3"><b className="text-xs text-emerald-800">Recebimento registrado. O recibo já está disponível.</b><div className="flex flex-wrap gap-2"><Link target="_blank" rel="noopener noreferrer" href={`/financeiro/recibo/receber/${encodeURIComponent(ultimoReciboIdVenda)}`} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800">Ver recibo</Link><Link target="_blank" rel="noopener noreferrer" href={`/financeiro/recibo/receber/${encodeURIComponent(ultimoReciboIdVenda)}?acao=pdf`} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white">Baixar PDF</Link></div></div>}
            {recebimentosVenda.filter(r=>!['cancelado','estornado'].includes(r.status||'')).length>1&&<p className="mb-3 text-xs text-slate-500">Marque dois ou mais recebimentos para um único recibo, sem duplicar o caixa.</p>}
            <div className="space-y-3">{recebimentosVenda.map(r=>{const desconto=Number(r.desconto||0);return <div key={r.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2">{!['cancelado','estornado'].includes(r.status||'')&&<label className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium text-slate-600"><input type="checkbox" checked={idsReciboSelecionados.includes(r.id)} aria-label={`Selecionar recebimento de ${moeda(r.valor)}`} onChange={e=>setIdsReciboSelecionados(ids=>e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>Selecionar</label>}<b className={'text-sm '+(r.status==='cancelado'?'text-red-600 line-through':'text-slate-900')}>{moeda(r.valor)} {r.status==='cancelado'?'recebimento cancelado':'recebido'}</b>{desconto>0&&<span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700">{moeda(desconto)} desconto</span>}<span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold uppercase text-emerald-700">{r.formas&&r.formas.length>1?'Múltiplas formas':rotuloFormaRecebimento(r.forma,r.cartao_parcelas)}</span></div><p className="mt-1 text-xs text-slate-600">Data do recebimento: <b>{dataBR(r.data_recebimento)}</b>{desconto>0?<>{r.status==='cancelado'?' · Baixa original estornada: ':' · Total baixado: '}{moeda(Number(r.valor||0)+desconto)}</>:null}</p><p className="mt-1 text-xs text-slate-400">Registrado no Atlas em {dataHoraBR(r.created_at)}{r.criado_por_nome?<> por {r.criado_por_nome}</>:null}</p>{r.formas&&r.formas.length>1&&<div className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-700">{r.formas.map((f,i)=><div key={i} className="flex justify-between gap-3"><span>{rotuloFormaRecebimento(f.forma,f.parcelas)}</span><b>{moeda(f.valor)}</b></div>)}</div>}{r.referencia&&<p className="mt-2 text-xs text-slate-500">Referência/comprovante: {r.referencia}</p>}{r.observacoes&&<p className="mt-1 text-xs text-slate-500">Observações: {r.observacoes}</p>}</div><div className="flex shrink-0 flex-col items-end gap-2"><span className="text-xs font-semibold text-slate-400">{status(r.status||'registrado')}</span>{!['cancelado','estornado'].includes(r.status||'')&&<Link target="_blank" rel="noopener noreferrer" href={`/financeiro/recibo/receber/${encodeURIComponent(r.id)}`} className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800"><Receipt size={13}/>2ª via · Imprimir / PDF</Link>}{(ehMaster||podeCancelarRecebimento)&&!['cancelado','estornado'].includes(r.status||'')&&<div className="flex flex-wrap gap-2">{ehMaster&&<button type="button" onClick={()=>abrirAjusteRecebimento(r,'alterar')} className="rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-bold text-blue-800">Alterar</button>}{podeCancelarRecebimento&&<button type="button" onClick={()=>abrirAjusteRecebimento(r,'cancelar')} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700">Cancelar recebimento</button>}</div>}{ajustesRecebimentos.filter(a=>a.recebimento_original_id===r.id).map(a=><div key={a.id} className="max-w-xs rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900"><b>{a.acao==='alterar'?'Substituído por correção':'Recebimento cancelado'}</b><p>Por {a.usuario_nome} em {dataHoraBR(a.created_at)}</p><p>Motivo: {a.motivo}</p></div>)}</div></div></div>})}{!recebimentosVenda.length&&(recebido>0?<p role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">O financeiro informa {moeda(recebido)} como recebido, mas não há comprovante detalhado associado à venda neste histórico. Pode ser um pagamento importado ou um registro anterior. Consulte o Caixa Geral antes de tentar lançar o valor novamente.</p>:<p className="py-5 text-center text-sm text-slate-400">Nenhum recebimento registrado para esta venda.</p>)}</div>
          </div>
          <VendaFinanceiroHaver clienteId={clienteId} vendaId={venda.id} obraId={obra?.id||null} aReceber={aReceber} onAtualizar={atualizarComposicaoTipologia}/>
        </Box>}

        {aba==='custos'&&<VendaCmvPainel vendaId={venda.id} abrirEdicaoVenda={abrirEdicaoValorVenda} onEdicaoVendaAberta={()=>setAbrirEdicaoValorVenda(false)} recebimentosRegistrados={recebimentosVenda.filter(r=>r.status!=='cancelado'&&r.status!=='estornado')} totalPago={recebido} valorTitulos={totalTitulosAtivos} numeroTitulos={contas.filter(c=>c.status!=='cancelado').length} comprasExistentes={{
          perfil:custosPorCategoria.perfil.realizado,
          acessorio:custosPorCategoria.acessorios.realizado,
          vidro:custosPorCategoria.vidro.realizado,
          outros:custosPorCategoria.outros.realizado,
        }} onVendaAtualizada={()=>{void carregar()}} onMudanca={(totalRealizado,previstoRevisado)=>{
          setRealizadoCmvManual(totalRealizado)
          setPrevisaoCmvRevisada({vendaId,valor:previstoRevisado})
        }}/>}

        {aba==='compras'&&<>
          <VendaBarrasWVetro modo="kanban" vendaId={venda.id} numeroWvetro={numeroFonteWVetro(venda,orcamento)} onAbrirCorte={()=>setAba('producao')}/>
          <Box titulo="Compras de acessórios, vidros e histórico de cotações anteriores">
            <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"><b>Os perfis comerciais para compra estão na aba Materiais.</b> Os cards antigos com perfis cortados continuam preservados abaixo para consulta e acompanhamento, sem serem convertidos em barras comerciais.</p>
          {!venda.obra_id&&<div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Esta venda ainda não tem obra vinculada. Você pode validar materiais e gerar a lista de cotação, mas os pedidos e recebimentos só poderão ser vinculados à obra depois do cadastro/vínculo.</div>}
          {mensagemMateriais&&<div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs font-semibold text-blue-800">{mensagemMateriais}</div>}
          <div className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <b className="text-sm text-slate-900">Acompanhamento de compras por categoria</b>
              <p className="mt-1 text-xs text-slate-500">Cada cotação pode se dividir por item entre as cinco etapas. Percentuais refletem os cards; entrada fiscal e estoque são conferidos separadamente.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm">{Math.round(progressoCompras)}% comprado</span>
              <span className="rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm">{comprasEfetivadas}/{totalAcompanhar} itens</span>
              {totalImagensPendentes>0&&<Link href="/cadastro/produtos" className="rounded-full bg-amber-100 px-3 py-1.5 text-xs font-bold text-amber-800">{totalImagensPendentes} imagem(ns) pendente(s)</Link>}
            </div>
          </div>

            {analisePdfCompra&&<div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><b className="text-sm text-slate-900">Conferência do PDF de compra</b><p className="mt-1 text-xs text-slate-600">{analisePdfCompra.arquivo.nome}{analisePdfCompra.fornecedor?.nome?` · Fornecedor: ${analisePdfCompra.fornecedor.nome}`:' · Fornecedor não identificado'}</p></div>
                <button type="button" onClick={()=>{setAnalisePdfCompra(null);setSelecionadosPdfCompra([])}} className="grid h-8 w-8 place-items-center rounded-lg border bg-white text-slate-500"><X size={14}/></button>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <div className="rounded-lg bg-white p-2 text-xs"><span className="text-slate-400">Identificados</span><b className="block text-base text-slate-800">{analisePdfCompra.resumo.identificados}</b></div>
                <div className="rounded-lg bg-white p-2 text-xs"><span className="text-slate-400">IA sugere comprado</span><b className="block text-base text-emerald-700">{analisePdfCompra.resumo.sugeridosComprados}</b></div>
                <div className="rounded-lg bg-white p-2 text-xs"><span className="text-slate-400">Validar manualmente</span><b className="block text-base text-amber-700">{analisePdfCompra.resumo.pendentesValidacao}</b></div>
                <div className="rounded-lg bg-white p-2 text-xs"><span className="text-slate-400">Ainda faltando</span><b className="block text-base text-red-700">{analisePdfCompra.resumo.aindaNaoIdentificados}</b></div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={()=>setSelecionadosPdfCompra(analisePdfCompra.itens.map(i=>i.necessidade_id))} className="rounded-lg border bg-white px-3 py-1.5 text-xs font-bold text-slate-700">Selecionar identificados</button>
                <button type="button" onClick={()=>setSelecionadosPdfCompra([])} className="rounded-lg border bg-white px-3 py-1.5 text-xs font-bold text-slate-500">Limpar seleção</button>
                <span className="text-xs text-slate-500">{selecionadosPdfCompra.length} item(ns) para confirmar</span>
              </div>
              <div className="mt-3 max-h-64 overflow-auto rounded-lg border bg-white">
                {analisePdfCompra.itens.map(item=><label key={item.necessidade_id} className="flex cursor-pointer items-start gap-3 border-b p-3 last:border-b-0">
                  <input type="checkbox" checked={selecionadosPdfCompra.includes(item.necessidade_id)} onChange={()=>setSelecionadosPdfCompra(atual=>atual.includes(item.necessidade_id)?atual.filter(id=>id!==item.necessidade_id):[...atual,item.necessidade_id])} className="mt-1 h-4 w-4"/>
                  <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-bold text-slate-700">{item.codigo||'Sem código'}</span><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${item.validacao==='sugerido_comprado'?'bg-emerald-100 text-emerald-700':'bg-amber-100 text-amber-700'}`}>{item.validacao==='sugerido_comprado'?'IA confiante':'Conferir'}</span><span className="text-[10px] text-slate-400">{Math.round((item.confianca||0)*100)}%</span></div><p className="truncate text-xs text-slate-700">{item.descricao}</p><p className="mt-0.5 text-[10px] text-slate-500">PDF: {item.quantidade_documento==null?'quantidade não confirmada':`${Number(item.quantidade_documento).toLocaleString('pt-BR')} ${item.unidade_documento||item.unidade||''}`} · Necessário: {Number(item.quantidade_necessaria||0).toLocaleString('pt-BR')} {item.unidade||''}</p>{item.observacao&&<p className="mt-0.5 text-[10px] text-amber-700">{item.observacao}</p>}</div>
                </label>)}
                {!analisePdfCompra.itens.length&&<p className="p-4 text-center text-xs text-slate-500">Nenhum material foi associado automaticamente. A lista permanece sem alteração para conferência manual.</p>}
              </div>
              {analisePdfCompra.pendencias.length>0&&<div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3"><b className="text-xs text-amber-800">Pendências para conferir</b><div className="mt-1 space-y-1">{analisePdfCompra.pendencias.slice(0,8).map((p,idx)=><p key={idx} className="text-[11px] text-amber-700">• {p.texto||'Item'}{p.motivo?` — ${p.motivo}`:''}</p>)}</div></div>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><p className="text-[11px] text-slate-500">Nada é alterado só pela leitura. A compra só muda depois da sua confirmação.</p><button type="button" disabled={ocupadoMateriais||!selecionadosPdfCompra.length} onClick={()=>void aplicarPdfCompra()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{ocupadoMateriais?<Loader2 size={13} className="animate-spin"/>:<CheckCircle2 size={13}/>}Confirmar selecionados como comprados</button></div>
            </div>}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(['perfil','acessorios','vidro','outros'] as const).map(cat=>{
              const lista=comprasPorCategoria[cat]
              const lote=lotesAtivos.find(l=>l.categoria===cat)
              const resumo=lote?progressoLotesCotacao([lote]):null
              const total=resumo?.total||lista.length
              const comprados=resumo?.total?resumo.comprados:lista.filter(item=>compraEfetivada(item.status)).length
              const recebidos=resumo?.total?resumo.recebidos:lista.filter(item=>Boolean(item.recebido_em)||String(item.status||'').toLowerCase()==='recebido').length
              const progresso=pct(comprados,total)
              const progressoRecebido=pct(recebidos,total)
              const tema=temaCategoria(cat)
              return <button key={cat} type="button" onClick={()=>setCategoriaAberta(cat)} className={'rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-sm '+(categoriaAberta===cat?tema.borda+' '+tema.fundo+' ring-2 ring-slate-100':'border-slate-200 bg-white')}>
                <div className="flex items-center justify-between gap-2"><b className="text-sm text-slate-900">{rotuloCategoria(cat)}</b><span className={'text-lg font-black '+tema.texto}>{Math.round(progresso)}%</span></div>
                <div className="mt-2">{lote?<span className="rounded-full bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-700">{resumo?.total||lote.quantidade_itens} itens no fluxo</span>:<span className="text-[10px] font-semibold text-slate-400">Aguardando lista validada</span>}</div>
                <div className="mt-2 h-2 rounded-full bg-slate-100"><div className={'h-full rounded-full '+tema.barra} style={{width:String(progresso)+'%'}}/></div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500"><span>{comprados}/{total} comprados</span><span>{recebidos}/{total} recebidos · {Math.round(progressoRecebido)}%</span></div>
              </button>
            })}
          </div>

          <div className="mt-5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div><b className="text-sm text-slate-900">Kanban de {rotuloCategoria(categoriaAberta).toLowerCase()}</b><p className="text-[11px] text-slate-500">Clique no card para selecionar itens. Arraste-o para mover todos os itens daquela etapa.</p></div>
              <div className="flex flex-wrap items-center gap-2">
                <input ref={inputPdfCompraRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={e=>void analisarPdfCompra(e.target.files?.[0]||null)}/>
                <button type="button" onClick={()=>{setCategoriaMaterialAberta(categoriaAberta);inputPdfCompraRef.current?.click()}} disabled={analisandoPdfCompra||ocupadoMateriais||!obra?.id} className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 disabled:opacity-50">{analisandoPdfCompra?<Loader2 size={13} className="animate-spin"/>:<FileText size={13}/>} Anexar pedido/PDF</button>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">{loteCategoria?.itens.length||listaCategoria.length} item(ns)</span>
              </div>
            </div>
            <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-5">
              {([
                ['faltas','Falta comprar','border-slate-300','bg-slate-50',comprasKanban.faltas],
                ['cotacao','Em cotação','border-blue-300','bg-blue-50/50',comprasKanban.cotacao],
                ['comprado','Comprado','border-violet-300','bg-violet-50/50',comprasKanban.comprado],
                ['entrega','Aguardando chegar','border-amber-300','bg-amber-50/50',comprasKanban.entrega],
                ['recebido','Recebido','border-emerald-300','bg-emerald-50/50',comprasKanban.recebido],
              ] as const).map(([id,titulo,borda,fundo,itensColuna])=><div key={id} onDragOver={e=>e.preventDefault()} onDrop={e=>void receberArrastoCompra(e,id)} className={'rounded-xl border-t-4 p-3 '+borda+' '+fundo}>
                <div className="mb-2 flex items-center justify-between gap-2"><b className="text-xs text-slate-800">{titulo}</b><span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600">{itensColuna.length+gruposLoteNaEtapa(id).length}</span></div>
                <div className="space-y-2">
                  {loteCategoria&&gruposLoteNaEtapa(id).map(grupo=><div key={grupo.id} draggable
                    onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-atlas-cotacao',loteCategoria.id+'|'+(id==='faltas'?'necessidade':id)+'|'+grupo.id)}}
                    className={'cursor-grab rounded-lg border border-blue-200 bg-white p-2.5 shadow-sm active:cursor-grabbing '+(movendoLoteId===loteCategoria.id?'opacity-50':'')}>
                    <button type="button" onClick={()=>setCardCotacaoAberto({loteId:loteCategoria.id,etapa:id==='faltas'?'necessidade':id as EtapaCotacao,grupoId:grupo.id})} className="block w-full text-left">
                      <div className="flex items-center gap-2"><FileText size={15} className="text-blue-600"/><b className="text-xs text-slate-800">Cotação · {rotuloCategoria(loteCategoria.categoria)}</b></div>
                      <p className="mt-1 text-[11px] text-slate-600">{grupo.itens.length} de {loteCategoria.itens.length} materiais · versão {loteCategoria.versao}</p>
                      <p className="mt-1 text-[10px] font-semibold text-blue-700">Clique para abrir, selecionar e mover itens</p>
                    </button>
                    <Link target="_blank" href={urlPdfCardCotacao(loteCategoria.id,venda.id,id==='faltas'?'necessidade':id as EtapaCotacao,grupo.id)} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 px-2 py-1.5 text-[11px] font-bold text-blue-700"><FileDown size={12}/>PDF deste card</Link>
                  </div>)}
                  {itensColuna.slice(0,comprasColunasExpandidas.includes(categoriaAberta+'-'+id)?itensColuna.length:4).map(item=>{const visual=visualCompra(item);return <div key={item.id} draggable onDragStart={e=>{e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-atlas-compra-item',item.id)}} className="flex cursor-grab items-center gap-2 rounded-lg border border-white/80 bg-white p-2 shadow-sm active:cursor-grabbing">
                    <div className={'grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border '+(!visual.imagem&&visual.imagemObrigatoria?'border-amber-300':'border-slate-200')}>
                      {visual.imagem?<img src={visual.imagem} alt={visual.descricao} className="h-full w-full object-contain p-0.5"/>:<ImageIcon size={14} className={!visual.imagem&&visual.imagemObrigatoria?'text-amber-400':'text-slate-300'}/>}
                    </div>
                    <div className="min-w-0"><div className="font-mono text-[9px] font-bold text-slate-500">{visual.codigo||'Sem código'}</div><div className="truncate text-[11px] font-semibold text-slate-700">{visual.descricao}</div></div>
                  </div>})}
                  {itensColuna.length>4&&<button type="button" onClick={()=>setComprasColunasExpandidas(prev=>prev.includes(categoriaAberta+'-'+id)?prev.filter(x=>x!==categoriaAberta+'-'+id):[...prev,categoriaAberta+'-'+id])} className="w-full rounded-lg border border-dashed border-slate-300 bg-white/70 px-2 py-2 text-center text-[10px] font-semibold text-blue-700">{comprasColunasExpandidas.includes(categoriaAberta+'-'+id)?'Recolher itens':'Ver todos os '+itensColuna.length+' itens'}</button>}
                  {!itensColuna.length&&!gruposLoteNaEtapa(id).length&&<div className="rounded-lg border border-dashed border-slate-300 bg-white/60 px-2 py-5 text-center text-[10px] text-slate-400">Nenhum item</div>}
                </div>
              </div>)}
            </div>
          </div>

          {loteCategoria&&<VendaCotacoesIA key={loteCategoria.id+':'+loteCategoria.versao} vendaId={venda.id} loteId={loteCategoria.id}/>}
          {cardCotacaoAberto&&venda&&(()=>{
            const aberto=lotesCotacao.find(l=>l.id===cardCotacaoAberto.loteId)
            const grupo=aberto&&gruposItensEmEtapa(aberto,cardCotacaoAberto.etapa).find(g=>g.id===cardCotacaoAberto.grupoId)
            return aberto&&grupo?<VendaCotacaoItensModal key={aberto.id+':'+cardCotacaoAberto.etapa+':'+grupo.id}
              lote={{...aberto,itens:grupo.itens}} etapa={cardCotacaoAberto.etapa} grupoId={grupo.id} vendaId={venda.id}
              ocupado={movendoLoteId===aberto.id} onFechar={()=>setCardCotacaoAberto(null)}
              onMover={(ids,origem,destino)=>moverItensCotacao(aberto,origem,destino,ids)}/>:null
          })()}

          <div className="mt-5 overflow-x-auto rounded-xl border">
            <table className="w-full min-w-[1380px] text-sm">
              <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400">
                <tr><th className="px-3 py-2.5">Código / material</th><th className="px-3 py-2.5">Necessário</th><th className="px-3 py-2.5">Comprado</th><th className="px-3 py-2.5">Falta comprar</th><th className="px-3 py-2.5">Fornecedor</th><th className="px-3 py-2.5">Pedido / documento</th><th className="px-3 py-2.5">Valor / prazo</th><th className="px-3 py-2.5">Previsão</th><th className="px-3 py-2.5">Status</th><th className="px-3 py-2.5">Ações</th></tr>
              </thead>
              <tbody>
                {listaCategoria.map(item=>{
                  const visual=visualCompra(item)
                  const cot=cotacaoPorNecessidade[item.id]
                  const fornecedor=cot?.fornecedor_id?fornecedoresCompras[cot.fornecedor_id]?.nome:null
                  const dados=dadosCompra(item)
                  const comprado=compraEfetivada(item.status)
                  const recebidoItem=Boolean(item.recebido_em)||String(item.status||'').toLowerCase()==='recebido'
                  const qtd=Number(item.quantidade||0)
                  const unidade=item.unidade||''
                  return <tr key={item.id} className="border-t align-middle">
                    <td className="px-3 py-3"><ItemCompraVisual codigo={visual.codigo} descricao={visual.descricao} imagem={visual.imagem} imagemObrigatoria={visual.imagemObrigatoria}/></td>
                    <td className="px-3 py-3 font-semibold text-slate-700">{qtd.toLocaleString('pt-BR')} {unidade}</td>
                    <td className="px-3 py-3 font-semibold text-slate-700">{(comprado?qtd:0).toLocaleString('pt-BR')} {unidade}</td>
                    <td className={'px-3 py-3 font-bold '+(comprado?'text-emerald-700':'text-amber-700')}>{(comprado?0:qtd).toLocaleString('pt-BR')} {unidade}</td>
                    <td className="px-3 py-3 text-slate-600">{fornecedor||dados.fornecedor||'—'}</td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      <div className="font-semibold text-slate-700">{dados.pedido?'Pedido '+dados.pedido:'—'}</div>
                      {dados.documentoUrl?<a href={dados.documentoUrl} target="_blank" rel="noreferrer" className="font-bold text-blue-700 hover:underline">{dados.documento||'Abrir documento'}</a>:dados.documento&&<span>{dados.documento}</span>}
                    </td>
                    <td className="px-3 py-3 text-xs text-slate-600">
                      <div className="font-semibold text-slate-700">{dados.valor?moeda(dados.valor):'—'}</div>
                      {dados.prazo&&<div>Prazo: {dados.prazo}</div>}
                    </td>
                    <td className="px-3 py-3 text-slate-600">{dataBR(cot?.previsao_entrega||dados.previsaoEntrega)}</td>
                    <td className="px-3 py-3"><span className={'rounded-full px-2 py-1 text-xs font-bold '+(recebidoItem?'bg-emerald-100 text-emerald-700':comprado?'bg-violet-100 text-violet-700':String(item.status||'').toLowerCase()==='cotacao'?'bg-blue-100 text-blue-700':'bg-slate-100 text-slate-600')}>{recebidoItem?'Recebido':status(item.status)}</span></td>
                    <td className="px-3 py-3"><button type="button" disabled={ocupadoMateriais} onClick={()=>void editarCompraCentral(item)} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:border-blue-300 hover:text-blue-700 disabled:opacity-40"><Pencil size={13}/>Editar</button></td>
                  </tr>
                })}
                {!listaCategoria.length&&<tr><td colSpan={10} className="px-4 py-10 text-center text-sm text-slate-400">{loteCategoria?'A lista foi enviada para cotação. Os pedidos reais aparecerão nesta tabela quando forem registrados.':'Nenhum pedido desta categoria. Valide os materiais e gere a cotação primeiro.'}</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-slate-500">Regra: Perfis e Acessórios devem exibir código, descrição e imagem técnica. Quando a imagem estiver ausente, o Atlas sinaliza o cadastro pendente sem bloquear o acompanhamento da compra.</p>
          </Box>
        </>}
        {aba==='materiais'&&venda.obra_id&&<ObraEntradasManuais obraId={venda.obra_id} clienteId={clienteId}/>}

        {aba==='materiais'&&<Box titulo="Composição técnica · Tipologias e total da obra">
          <VendaMateriaisTipologiasResumo
            itens={itens}
            materiais={materiaisTecnicos}
            pacoteId={pacoteTecnicoId}
            vendaId={venda.id}
            imagensProdutos={produtosMateriais}
            onAtualizar={carregar}
            onAbrirTipologias={()=>setAba('tipologias')}
            onAbrirBarras={()=>document.getElementById('materiais-preparacao-compra')?.scrollIntoView({behavior:'smooth',block:'start'})}
            onPrepararCotacao={()=>{
              const editor=document.getElementById('materiais-editor-tecnico') as HTMLDetailsElement|null
              if(editor)editor.open=true
              editor?.scrollIntoView({behavior:'smooth',block:'start'})
            }}
          />
        </Box>}
        {aba==='materiais'&&<Box titulo="Preparação da compra · Estoque conferido e pedidos por categoria">
          <VendaPreparacaoCompra vendaId={venda.id} obraId={venda.obra_id} pacoteId={pacoteTecnicoId} solicitarSync={sincronizacaoListaCompraKey}
           materiaisTecnicos={materiaisTecnicos} onAbrirImportacaoPdf={()=>{
            const alvo=document.getElementById('materiais-barras-wvetro')
            const painel=alvo?.closest('details')
            if(painel)painel.open=true
            alvo?.scrollIntoView({behavior:'smooth',block:'start'})
           }}/>
        </Box>}
        {aba==='materiais'&&<details className="rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer text-sm font-bold text-slate-700">Importação e histórico do PDF Barras Utilizadas · WVetro</summary>
          <div id="materiais-barras-wvetro" className="mt-3">
            <p className="mb-2 text-xs text-amber-800">Use este quadro para importar e comparar o PDF Barras Utilizadas com conferência e aprendizado supervisionado. Os ajustes da quantidade a comprar continuam no quadro Preparação de compras acima; não faça envio duplicado pelo fluxo anterior.</p>
            <VendaBarrasWVetro modo="lista" somenteReferencia vendaId={venda.id} numeroWvetro={numeroFonteWVetro(venda,orcamento)} onAbrirCorte={()=>venda.obra_id&&window.open('/obras/'+venda.obra_id+'/materiais/pdf?'+(pacoteTecnicoId?'pacote='+pacoteTecnicoId+'&':'')+'grupo=perfis','_blank','noopener,noreferrer')}/>
          </div>
        </details>}

        {aba==='materiais'&&(()=>{
          const grupoPdf=categoriaMaterialAberta==='perfil'?'perfis':categoriaMaterialAberta==='acessorios'?'acessorios':categoriaMaterialAberta==='vidro'?'vidros':null
          const rotulo=rotuloCategoria(categoriaMaterialAberta)
          const cotacaoPerfilWVetroBloqueada=Boolean(orcamento?.wvetro_fluxo?.numero)&&categoriaMaterialAberta==='perfil'
          return <Box titulo="Materiais da obra · Conferência e separação">
            <div className="mb-4"><VendaConferenciaDocumentalWVetro vendaId={venda.id} pacoteId={pacoteTecnicoId} tipo="materiais"/></div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-3">
              <div>
                <b className="text-sm text-slate-800">Gerencie os materiais por categoria</b>
                <p className="mt-1 text-xs text-slate-500">Confira código, descrição, quantidade, medidas e sobras. Inclua, substitua ou exclua materiais antes de gerar a lista de cotação por categoria.</p>
                {mensagemMateriais&&<p className="mt-1 text-[11px] font-semibold text-blue-700">{mensagemMateriais}</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold"><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-700">Sobra usada: {totalSobraCategoria.toLocaleString('pt-BR')}</span><span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-700">A cotar: {totalComprarCategoria.toLocaleString('pt-BR')}</span>{lotesAtivos.find(l=>l.categoria===categoriaMaterialAberta)&&<span className="rounded-full bg-blue-100 px-2.5 py-1 text-blue-700">Cotação emitida · confira alterações antes de reemitir</span>}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={()=>setSincronizacaoListaCompraKey(n=>n+1)} disabled={ocupadoMateriais} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-50"><RefreshCw size={13}/> Sincronizar W.Vetro (conferir)</button>
                {obra?.id&&<Link href={`/obras/${obra.id}/materiais`} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700"><Boxes size={13}/>Editor completo</Link>}
              </div>
            </div>

            {Boolean(orcamento?.wvetro_fluxo?.numero)&&
              <VendaListaCompraWVetro vendaId={venda.id} solicitarSync={sincronizacaoListaCompraKey} onPrepararBarras={()=>document.getElementById('materiais-preparacao-compra')?.scrollIntoView({behavior:'smooth',block:'start'})}/>}
            <details id="materiais-editor-tecnico" className="mt-4 rounded-xl border border-slate-200 bg-white" {...(orcamento?.wvetro_fluxo?.numero?{}:{open:true})}>
              <summary className="cursor-pointer px-4 py-3 text-xs font-bold text-slate-700">Composição técnica e peças de corte — editor existente (não é lista de compra)</summary>
              <div className="px-4 pb-4">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {([
                ['perfil','Perfil',materiaisPorCategoria.perfil.length,Boxes],
                ['acessorios','Acessório',materiaisPorCategoria.acessorios.length,PackageCheck],
                ['vidro','Vidro',materiaisPorCategoria.vidro.length,FileText],
                ['outros','Outros',materiaisPorCategoria.outros.length,ClipboardList],
              ] as const).map(([id,label,total,Icon])=><button key={id} type="button" onClick={()=>{setCategoriaMaterialAberta(id);setFiltroSituacaoMaterial('todos');setSelecionadosMateriais([])}} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${categoriaMaterialAberta===id?'border-blue-600 bg-blue-600 text-white shadow-sm':'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}>
                <span className={`grid h-9 w-9 place-items-center rounded-lg ${categoriaMaterialAberta===id?'bg-white/15':'bg-slate-100'}`}><Icon size={17}/></span>
                <div><b className="text-sm">{label} ({total} itens)</b><p className={`mt-0.5 text-[11px] ${categoriaMaterialAberta===id?'text-blue-100':'text-slate-400'}`}>Ver somente {label.toLowerCase()}</p></div>
              </button>)}
            </div>

            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-950">
              <b>Sequência: conferir → corrigir → separar estoque → validar → Compras.</b>
              <p className="mt-1">Esta aba não movimenta pedidos. O Kanban de compras está somente na aba Compras, para a mesma venda.</p>
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-bold text-slate-900">Lista de materiais para conferência - {rotulo}</h3><p className="text-xs text-slate-500">Confira os itens que a obra precisa; edite, inclua, substitua, exclua e separe o que existe no estoque antes de liberar para Compras.</p></div>
              <div className="flex flex-wrap gap-2">
                {obra?.id&&grupoPdf&&<Link target="_blank" href={`/obras/${obra.id}/materiais/pdf?${pacoteTecnicoId?`pacote=${pacoteTecnicoId}`:`orcamento=${venda.orcamento_id}`}&grupo=${grupoPdf}`} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700"><FileDown size={13}/>Conferir estoque / PDF de {rotulo.toLowerCase()}</Link>}
                <button type="button" disabled={ocupadoMateriais||!pacoteTecnicoId} onClick={()=>void adicionarMaterialCentral()} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{ocupadoMateriais?<Loader2 size={13} className="animate-spin"/>:<Plus size={13}/>}Adicionar material</button>
                <button type="button" disabled={cotacaoPerfilWVetroBloqueada||emitindoCotacao||ocupadoMateriais||!pacoteTecnicoId||materiaisCategoria.length===0||totalComprarCategoria<=0||selecionadosMateriais.length===0} title={cotacaoPerfilWVetroBloqueada?'Para comprar perfis comerciais WVetro, utilize o relatório Barras Utilizadas na aba Compras.':undefined} onClick={()=>void emitirCotacaoCategoria()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{emitindoCotacao?<Loader2 size={13} className="animate-spin"/>:<CheckCircle2 size={13}/>}{cotacaoPerfilWVetroBloqueada?'Enviar barras acima':'Validar selecionados para Compras'}</button>
              </div>
            </div>

            <div ref={listaMateriaisRef} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={alternarSelecionarTodos} disabled={!materiaisTabela.length} className="rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40">{todosMateriaisTabelaSelecionados?'Desmarcar todos':'Selecionar todos'}</button>
                <span className="text-xs font-semibold text-slate-600">{selecionadosMateriais.length} selecionado(s)</span>
                {filtroSituacaoMaterial!=='todos'&&<button type="button" onClick={()=>setFiltroSituacaoMaterial('todos')} className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-700">Filtro: {filtroSituacaoMaterial==='faltas'?'Falta comprar':filtroSituacaoMaterial==='cotacao'?'Em cotação':filtroSituacaoMaterial==='comprado'?'Comprado':filtroSituacaoMaterial==='entrega'?'Aguardando chegar':'Recebido'} · mostrar todos</button>}
              </div>
              <div className="text-[11px] font-medium text-slate-600">Selecione os itens que precisam ser comprados e use “Validar selecionados para Compras” acima.</div>
            </div>

            <div className="mt-3 overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[1160px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-3 py-2.5"><input type="checkbox" aria-label="Selecionar todos os materiais visíveis" checked={todosMateriaisTabelaSelecionados} onChange={alternarSelecionarTodos} className="h-4 w-4"/></th><th>Imagem</th><th>Código</th><th>Descrição / ações</th><th>Quantidade</th><th>Sobra usada</th><th>A comprar</th><th>Unidade</th><th>Medida / corte</th><th>Cor</th><th>Lista técnica</th></tr></thead>
                <tbody>
                  {materiaisTabela.map(m=>{const img=imagemMaterial(m);const sobra=quantidadeSobraMaterial(m);const comprar=quantidadeComprarMaterial(m);const itemCotado=lotesAtivos.find(l=>l.categoria===categoriaMaterialAberta)?.itens.find(item=>item.material_id===m.id);const enviado=Boolean(itemCotado&&Math.abs(Number(itemCotado.quantidade_cotar)-comprar)<0.001&&itemCotado.descricao===m.descricao&&itemCotado.codigo===(m.codigo||null));const cotacaoDesatualizada=Boolean(itemCotado&&!enviado);return <tr key={m.id} className="border-t align-middle">
                    <td className="px-3 py-3"><input type="checkbox" aria-label={`Selecionar ${m.codigo||m.descricao}`} checked={selecionadosMateriais.includes(m.id)} onChange={()=>alternarSelecaoMaterial(m.id)} className="h-4 w-4 cursor-pointer"/></td>
                    <td className="px-3 py-2"><div className="grid h-12 w-12 place-items-center overflow-hidden rounded-lg border bg-slate-50">{img?<img src={img} alt={m.descricao} className="h-full w-full object-contain p-1"/>:<ImageIcon size={17} className="text-slate-300"/>}</div></td>
                    <td className="px-3 py-3 font-mono text-xs font-bold text-slate-800">{m.codigo||'—'}</td>
                    <td className="min-w-[265px] px-3 py-3">
                      <b className="text-slate-800">{m.descricao}</b>
                      {m.justificativa_ajuste&&<div className="mt-1 max-w-[330px] text-[10px] text-slate-400">{m.justificativa_ajuste}</div>}
                      <div role="group" aria-label={`Ações do material ${m.codigo||m.descricao}`} className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button type="button" disabled={ocupadoMateriais} onClick={()=>void editarMaterialCentral(m)} title="Editar quantidade, descrição ou medida" className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40"><Pencil size={12}/>Editar</button>
                        <button type="button" disabled={ocupadoMateriais} onClick={()=>void substituirMaterialCentral(m)} title="Substituir material" className="inline-flex h-8 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-40"><Replace size={12}/>Substituir</button>
                        <button type="button" disabled={ocupadoMateriais} onClick={()=>void excluirMaterialCentral(m)} title="Excluir material desta venda" className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"><Trash2 size={12}/>Excluir</button>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-800">{Number(m.quantidade_ajustada??m.quantidade_tecnica??0).toLocaleString('pt-BR')}</td>
                    <td className="px-3 py-3 font-bold text-emerald-700">{sobra>0?sobra.toLocaleString('pt-BR'):'—'}</td>
                    <td className={'px-3 py-3 font-bold '+(comprar>0?'text-amber-700':'text-emerald-700')}>{comprar.toLocaleString('pt-BR')}</td>
                    <td className="px-3 py-3 text-slate-600">{m.unidade||'UN'}</td>
                    <td className="px-3 py-3 text-slate-600">{m.comprimento_corte_mm?`${Math.round(Number(m.comprimento_corte_mm))} mm`:m.comprimento_barra_mm?`Barra ${Math.round(Number(m.comprimento_barra_mm))} mm`:'—'}</td>
                    <td className="px-3 py-3 text-slate-600">{m.cor_ref||'—'}</td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${comprar<=0?'bg-slate-100 text-slate-500':enviado?'bg-blue-100 text-blue-700':'bg-amber-100 text-amber-700'}`}>{comprar<=0?'Sem necessidade':cotacaoDesatualizada?'Reemitir cotação':enviado?'Enviado para cotação':'A validar'}</span></td>
                  </tr>})}
                  {!materiaisTabela.length&&<tr><td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-400">Nenhum item de {rotulo.toLowerCase()} neste filtro. Use “Adicionar material”, sincronize com o W.Vetro ou mostre todos os status.</td></tr>}
                </tbody>
              </table>
            </div>
              </div>
            </details>
          </Box>
        })()}


        {aba==='tipologias'&&<VendaTipologiasMateriais
          itens={itens}
          materiais={materiaisTecnicos}
          pacoteId={pacoteTecnicoId}
          vendaId={venda.id}
          obraId={venda.obra_id}
          imagensProdutos={produtosMateriais}
          onAtualizar={carregar}
          onAbrirMateriais={()=>setAba('materiais')}
        />}

        {aba==='medida-final'&&<Box titulo="Medida Final desta obra">
          <VendaMedidaFinal clienteId={clienteId} vendaId={venda.id} obraId={venda.obra_id || null} orcamentoId={venda.orcamento_id} itensVendidos={itensVendidos}/>
        </Box>}

        {aba==='producao'&&<Box titulo="Produção desta venda">
          <VendaProducaoKanbanPreview
            ordens={ordens} itens={itensKanban} quantidadeOrcamento={itens.length} quantidadeSnapshot={itensVendidos.length} materiais={materiaisTecnicos} produtosMateriais={produtosMateriais}
            pacoteId={pacoteTecnicoId} orcamentoId={venda.orcamento_id} vendaId={venda.id} onAtualizar={carregar}
            onEditarCortes={()=>setEditorCortesAberto(true)}/>
        {editorCortesAberto&&(()=>{
          const grupoPdf=categoriaMaterialAberta==='perfil'?'perfis':categoriaMaterialAberta==='acessorios'?'acessorios':categoriaMaterialAberta==='vidro'?'vidros':null
          const rotulo=rotuloCategoria(categoriaMaterialAberta)
          return <Box titulo="Editar cortes da Produção">
            <button type="button" className="mb-3 rounded-lg border px-3 py-1.5 text-xs font-bold text-slate-600" onClick={()=>setEditorCortesAberto(false)}>Fechar editor de cortes</button>
            <p className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">Estes registros são <b>peças e medidas de corte</b>. Confira-os na aba Produção. Para comprar perfis inteiros do WVetro, abra Materiais → Barras utilizadas.</p>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-slate-50 p-3">
              <div>
                <b className="text-sm text-slate-800">Gerencie os materiais por categoria</b>
                <p className="mt-1 text-xs text-slate-500">Confira código, descrição, quantidade, medidas e sobras das peças cortadas. Faça alterações técnicas sem modificar a lista de compra de barras comerciais.</p>
                {mensagemMateriais&&<p className="mt-1 text-[11px] font-semibold text-blue-700">{mensagemMateriais}</p>}
                <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold"><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-700">Sobra usada: {totalSobraCategoria.toLocaleString('pt-BR')}</span><span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-700">A cotar: {totalComprarCategoria.toLocaleString('pt-BR')}</span>{lotesAtivos.find(l=>l.categoria===categoriaMaterialAberta)&&<span className="rounded-full bg-blue-100 px-2.5 py-1 text-blue-700">Cotação emitida · confira alterações antes de reemitir</span>}</div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={()=>void sincronizarMateriaisWVetro(false)} disabled={sincronizandoMateriais||ocupadoMateriais} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-50">{sincronizandoMateriais?<Loader2 size={13} className="animate-spin"/>:<RefreshCw size={13}/>} {sincronizandoMateriais?'Sincronizando...':'Sincronizar W.Vetro'}</button>
                {obra?.id&&<Link href={`/obras/${obra.id}/materiais`} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700"><Boxes size={13}/>Editor completo</Link>}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {([
                ['perfil','Perfil',materiaisPorCategoria.perfil.length,Boxes],
                ['acessorios','Acessório',materiaisPorCategoria.acessorios.length,PackageCheck],
                ['vidro','Vidro',materiaisPorCategoria.vidro.length,FileText],
                ['outros','Outros',materiaisPorCategoria.outros.length,ClipboardList],
              ] as const).map(([id,label,total,Icon])=><button key={id} type="button" onClick={()=>setCategoriaMaterialAberta(id)} className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${categoriaMaterialAberta===id?'border-blue-600 bg-blue-600 text-white shadow-sm':'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}>
                <span className={`grid h-9 w-9 place-items-center rounded-lg ${categoriaMaterialAberta===id?'bg-white/15':'bg-slate-100'}`}><Icon size={17}/></span>
                <div><b className="text-sm">{label} ({total} itens)</b><p className={`mt-0.5 text-[11px] ${categoriaMaterialAberta===id?'text-blue-100':'text-slate-400'}`}>Ver somente {label.toLowerCase()}</p></div>
              </button>)}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-bold text-slate-900">Lista de peças e cortes - {rotulo}</h3><p className="text-xs text-slate-500">Confira cada item e ajuste a lista técnica de cortes. As barras comerciais de compra ficam exclusivamente na aba Materiais.</p></div>
              <div className="flex flex-wrap gap-2">
                {obra?.id&&grupoPdf&&<Link target="_blank" href={`/obras/${obra.id}/materiais/pdf?${pacoteTecnicoId?`pacote=${pacoteTecnicoId}`:`orcamento=${venda.orcamento_id}`}&grupo=${grupoPdf}`} className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700"><FileDown size={13}/>Gerar lista de corte de {rotulo.toLowerCase()}</Link>}
                <button type="button" disabled={ocupadoMateriais||!pacoteTecnicoId} onClick={()=>void adicionarMaterialCentral()} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{ocupadoMateriais?<Loader2 size={13} className="animate-spin"/>:<Plus size={13}/>}Adicionar material</button>
                <button type="button" disabled={Boolean(orcamento?.wvetro_fluxo?.numero)&&categoriaMaterialAberta==='perfil'||emitindoCotacao||ocupadoMateriais||!pacoteTecnicoId||materiaisCategoria.length===0||totalComprarCategoria<=0} title={orcamento?.wvetro_fluxo?.numero&&categoriaMaterialAberta==='perfil'?'A cotação dos perfis deve usar o relatório Barras Utilizadas no setor Compras.':undefined} onClick={()=>void emitirCotacaoCategoria()} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-40">{emitindoCotacao?<Loader2 size={13} className="animate-spin"/>:<CheckCircle2 size={13}/>}{orcamento?.wvetro_fluxo?.numero&&categoriaMaterialAberta==='perfil'?'Use Barras Utilizadas em Compras':'Validar e gerar cotação'}</button>
              </div>
            </div>

            <div ref={listaMateriaisRef} className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-slate-50 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={alternarSelecionarTodos} disabled={!materiaisTabela.length} className="rounded-lg border bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40">{todosMateriaisTabelaSelecionados?'Desmarcar todos':'Selecionar todos'}</button>
                <span className="text-xs font-semibold text-slate-600">{selecionadosMateriais.length} selecionado(s)</span>
                <span className="text-[11px] text-slate-500">Sem seleção, a lista inclui todos os materiais desta categoria que precisam ser cotados.</span>
              </div>
              <span className="text-[11px] text-slate-500">A emissão salva a lista validada em Compras → Em cotação.</span>
            </div>

            <div className="mt-3 overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[1160px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-400"><tr><th className="px-3 py-2.5"><input type="checkbox" aria-label="Selecionar todos os materiais visíveis" checked={todosMateriaisTabelaSelecionados} onChange={alternarSelecionarTodos} className="h-4 w-4"/></th><th>Imagem</th><th>Código</th><th>Descrição / ações</th><th>Quantidade</th><th>Sobra usada</th><th>A comprar</th><th>Unidade</th><th>Medida / corte</th><th>Cor</th><th>Lista técnica</th></tr></thead>
                <tbody>
                  {materiaisTabela.map(m=>{const img=imagemMaterial(m);const sobra=quantidadeSobraMaterial(m);const comprar=quantidadeComprarMaterial(m);const itemCotado=lotesAtivos.find(l=>l.categoria===categoriaMaterialAberta)?.itens.find(item=>item.material_id===m.id);const enviado=Boolean(itemCotado&&Math.abs(Number(itemCotado.quantidade_cotar)-comprar)<0.001&&itemCotado.descricao===m.descricao&&itemCotado.codigo===(m.codigo||null));const cotacaoDesatualizada=Boolean(itemCotado&&!enviado);return <tr key={m.id} className="border-t align-middle">
                    <td className="px-3 py-3"><input type="checkbox" aria-label={`Selecionar ${m.codigo||m.descricao}`} checked={selecionadosMateriais.includes(m.id)} onChange={()=>alternarSelecaoMaterial(m.id)} className="h-4 w-4 cursor-pointer"/></td>
                    <td className="px-3 py-2"><div className="grid h-12 w-12 place-items-center overflow-hidden rounded-lg border bg-slate-50">{img?<img src={img} alt={m.descricao} className="h-full w-full object-contain p-1"/>:<ImageIcon size={17} className="text-slate-300"/>}</div></td>
                    <td className="px-3 py-3 font-mono text-xs font-bold text-slate-800">{m.codigo||'—'}</td>
                    <td className="min-w-[265px] px-3 py-3">
                      <b className="text-slate-800">{m.descricao}</b>
                      {m.justificativa_ajuste&&<div className="mt-1 max-w-[330px] text-[10px] text-slate-400">{m.justificativa_ajuste}</div>}
                      <div role="group" aria-label={`Ações do material ${m.codigo||m.descricao}`} className="mt-2 flex flex-wrap items-center gap-1.5">
                        <button type="button" disabled={ocupadoMateriais} onClick={()=>void editarMaterialCentral(m)} title="Editar quantidade, descrição ou medida" className="inline-flex h-8 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40"><Pencil size={12}/>Editar</button>
                        <button type="button" disabled={ocupadoMateriais} onClick={()=>void substituirMaterialCentral(m)} title="Substituir material" className="inline-flex h-8 items-center gap-1 rounded-lg border border-violet-200 bg-violet-50 px-2 text-[11px] font-semibold text-violet-700 hover:bg-violet-100 disabled:opacity-40"><Replace size={12}/>Substituir</button>
                        <button type="button" disabled={ocupadoMateriais} onClick={()=>void excluirMaterialCentral(m)} title="Excluir material desta venda" className="inline-flex h-8 items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"><Trash2 size={12}/>Excluir</button>
                      </div>
                    </td>
                    <td className="px-3 py-3 font-bold text-slate-800">{Number(m.quantidade_ajustada??m.quantidade_tecnica??0).toLocaleString('pt-BR')}</td>
                    <td className="px-3 py-3 font-bold text-emerald-700">{sobra>0?sobra.toLocaleString('pt-BR'):'—'}</td>
                    <td className={'px-3 py-3 font-bold '+(comprar>0?'text-amber-700':'text-emerald-700')}>{comprar.toLocaleString('pt-BR')}</td>
                    <td className="px-3 py-3 text-slate-600">{m.unidade||'UN'}</td>
                    <td className="px-3 py-3 text-slate-600">{m.comprimento_corte_mm?`${Math.round(Number(m.comprimento_corte_mm))} mm`:m.comprimento_barra_mm?`Barra ${Math.round(Number(m.comprimento_barra_mm))} mm`:'—'}</td>
                    <td className="px-3 py-3 text-slate-600">{m.cor_ref||'—'}</td>
                    <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-[11px] font-bold ${comprar<=0?'bg-slate-100 text-slate-500':enviado?'bg-blue-100 text-blue-700':'bg-amber-100 text-amber-700'}`}>{comprar<=0?'Sem necessidade':cotacaoDesatualizada?'Reemitir cotação':enviado?'Enviado para cotação':'A validar'}</span></td>
                  </tr>})}
                  {!materiaisTabela.length&&<tr><td colSpan={11} className="px-4 py-10 text-center text-sm text-slate-400">Nenhum item de {rotulo.toLowerCase()} neste filtro. Use “Adicionar material”, sincronize com o W.Vetro ou mostre todos os status.</td></tr>}
                </tbody>
              </table>
            </div>
          </Box>
        })()}
          <VendaLiberacaoOrdens vendaId={venda.id} onAtualizar={carregar}/>
          <VendaProducaoDetalhada ordens={ordens} itens={itens} statusGeral={setorPorNome.producao?.nome||null}/>
        </Box>}

        {aba==='instalacao'&&<Box titulo="Instalação desta venda">
          <VendaInstalacaoDetalhada vendaId={venda.id} obraId={obra?.id||null} clienteId={clienteId} orcamentoId={venda.orcamento_id} itens={itensInstalacao} statusGeral={colunaInstalacao?.nome||null} onAtualizar={()=>void atualizarStatusInstalacao()}/>
        </Box>}

        {aba==='notas'&&<Box titulo="Notas / Recibos desta venda">
          <VendaNotasRecibos clienteId={clienteId} vendaId={venda.id} obraId={obra?.id||null} recebimentos={recebimentosVenda}/>
        </Box>}

        {aba==='documentos'&&<Box titulo="Documentos vinculados ao cliente / obra">
          <div className="space-y-2">{documentos.slice(0,30).map(d=><a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-xl border p-3 hover:border-brand-navy"><div><b className="text-sm">{d.titulo}</b><p className="text-xs text-slate-500">{d.nome_arquivo||'Arquivo'} · {dataBR(d.created_at)}</p></div><FileText size={16} className="text-slate-400"/></a>)}{!documentos.length&&<p className="text-sm text-slate-400">Nenhum documento anexado.</p>}</div>
        </Box>}

        {aba==='historico'&&<Box titulo="Histórico da venda">
          <div className="space-y-4">
            <div className="flex gap-3"><span className="mt-1 h-3 w-3 rounded-full bg-emerald-500"/><div><b className="text-sm">Venda confirmada</b><p className="text-xs text-slate-500">{dataBR(venda.confirmado_em)} · {numeroFonteWVetro(venda,orcamento)?`W.Vetro #${numeroFonteWVetro(venda,orcamento)}`:`Orçamento #${numeroOrcamento(orcamento)}`}</p></div></div>
            {setorItens.map(i=>{const c=setorColunas[i.coluna_id];return c?<div key={i.id} className="flex gap-3"><span className="mt-1 h-3 w-3 rounded-full bg-brand-navy"/><div><b className="text-sm">{c.setor_id.replace(/-/g,' ')} · {c.nome}</b><p className="text-xs text-slate-500">{dataBR(i.atualizado_em)}</p></div></div>:null})}
            {compras.map(c=><div key={`cp-${c.id}`} className="flex gap-3"><span className="mt-1 h-3 w-3 rounded-full bg-amber-500"/><div><b className="text-sm">Compra/material · {c.descricao}</b><p className="text-xs text-slate-500">{dataBR(c.created_at)} · {status(c.status)}</p></div></div>)}
          </div>
        </Box>}
      </div>
    </main>

    {modalRecebimento&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-slate-900">Registrar recebimento desta venda</h2><p className="mt-1 text-xs text-slate-500">Um único recebimento e recibo, mesmo quando o cliente utiliza mais de uma forma de pagamento. Descontos são registrados separadamente.</p></div><button type="button" onClick={()=>setModalRecebimento(false)} aria-label="Fechar recebimento"><X size={18}/></button></div>
      {erro&&<div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{erro}</div>}
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="text-xs font-medium text-slate-600">Valor original da venda</p><p className="mt-1 text-lg font-bold text-slate-800">{moeda(valorOriginalNegociacao)}</p>
        {descontoComercialAcumulado>0&&<p className="mt-1 text-xs font-semibold text-amber-700">Desconto comercial geral: {moeda(descontoComercialAcumulado)}</p>}
        <p className="mt-1 text-xs font-medium text-slate-600">Valor final negociado</p><p className="mt-1 text-xl font-black text-slate-900">{moeda(valorVenda)}</p>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-600"><span>Já recebido: <b>{moeda(recebido)}</b></span><span>Em aberto: <b>{moeda(aReceber)}</b></span></div>
        {revisoesDesconto.length>0&&<p className="mt-2 text-xs text-amber-700">Desconto(s) comercial(is) geral(is) registrado(s) no histórico desta venda.</p>}
        {podeDescontoGeral&&<button type="button" className="mt-2 text-xs font-semibold text-blue-800 underline" onClick={()=>{setModalRecebimento(false);setAba('financeiro')}}>Negociar desconto geral antes do recebimento</button>}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Valor recebido (total)<input readOnly value={totalRecebimentoFormas>0?totalRecebimentoFormas.toFixed(2).replace('.',','):'0,00'} className="mt-1 w-full rounded-lg border bg-slate-50 px-3 py-2 font-semibold" aria-label="Soma das formas de pagamento"/></label>
        <label className="text-sm">Abatimento nesta baixa<input inputMode="decimal" value={recebimento.desconto} onChange={e=>setRecebimento(f=>({...f,desconto:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder="0,00"/></label>
        <label className="text-sm sm:col-span-2">Data do recebimento<input type="date" max={dataInputLocal(new Date())} value={recebimento.data} onChange={e=>setRecebimento(f=>({...f,data:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2"/><span className="mt-1 block text-[11px] text-slate-400">Use a data em que o dinheiro realmente foi recebido, mesmo que esteja lançando hoje.</span></label>
      </div>
      <section className="mt-4 space-y-2" aria-label="Formas de pagamento deste recebimento">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-slate-800">Formas de pagamento</h3><span className="text-xs text-slate-500">Informe o valor de cada forma</span></div>
        {recebimento.pagamentos.map((p,indice)=><div key={indice} className="flex flex-wrap items-end gap-2 rounded-xl border bg-slate-50 p-3">
          <label className="min-w-[145px] flex-1 text-xs font-medium text-slate-600">Forma
            <select aria-label={`Forma de pagamento ${indice+1}`} value={p.forma} onChange={e=>setRecebimento(f=>({...f,pagamentos:f.pagamentos.map((item,i)=>i===indice?{...item,forma:e.target.value,parcelas:e.target.value==='cartao_credito'?'1':''}:item)}))} className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm">{FORMAS_RECEBIMENTO.map(o=><option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</select>
          </label>
          <label className="min-w-[118px] flex-1 text-xs font-medium text-slate-600">Valor
            <input aria-label={`Valor da forma ${indice+1}`} inputMode="decimal" value={p.valor} onChange={e=>setRecebimento(f=>({...f,pagamentos:f.pagamentos.map((item,i)=>i===indice?{...item,valor:e.target.value}:item)}))} className="mt-1 w-full rounded-lg border bg-white px-3 py-2 text-sm" placeholder="0,00"/>
          </label>
          {p.forma==='cartao_credito'&&<label className="min-w-[100px] text-xs font-medium text-slate-600">Parcelas<select aria-label={`Parcelas do cartão ${indice+1}`} value={p.parcelas||'1'} onChange={e=>setRecebimento(f=>({...f,pagamentos:f.pagamentos.map((item,i)=>i===indice?{...item,parcelas:e.target.value}:item)}))} className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm">{Array.from({length:18},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}x</option>)}</select></label>}
          <button type="button" aria-label={`Remover forma ${indice+1}`} title="Remover forma" disabled={recebimento.pagamentos.length===1} onClick={()=>setRecebimento(f=>({...f,pagamentos:f.pagamentos.filter((_,i)=>i!==indice)}))} className="rounded-lg border bg-white px-3 py-2 text-sm text-red-700 disabled:opacity-30"><Trash2 size={16}/></button>
        </div>)}
        <button type="button" disabled={recebimento.pagamentos.length>=30} onClick={()=>setRecebimento(f=>({...f,pagamentos:[...f.pagamentos,{forma:'pix',valor:'',parcelas:''}]}))} className="inline-flex items-center gap-2 rounded-lg border border-brand-navy px-3 py-2 text-sm font-semibold text-brand-navy disabled:opacity-40"><Plus size={16}/>Adicionar forma de pagamento</button>
      </section>
      <div className="mt-3 rounded-xl border bg-slate-50 p-3">
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div><span className="text-slate-500">Saldo atual</span><b className="mt-1 block text-sm text-slate-900">{moeda(aReceber)}</b></div>
          <div><span className="text-slate-500">Total baixado</span><b className="mt-1 block text-sm text-slate-900">{moeda(baixaTotalRecebimento)}</b></div>
          <div><span className="text-slate-500">Saldo após</span><b className="mt-1 block text-sm text-brand-teal">{moeda(Math.max(0,aReceber-baixaTotalRecebimento))}</b></div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">{baixaTotalRecebimento>0&&baixaTotalRecebimento<aReceber-0.009?'Recebimento parcial: o saldo restante continuará em aberto.':'O Atlas atualiza automaticamente o saldo desta venda no financeiro.'}</p>
        {baixaTotalRecebimento>aReceber+0.009&&<p role="alert" className="mt-2 text-xs font-semibold text-red-700">A soma dos pagamentos e do desconto ultrapassa o saldo da venda.</p>}
      </div>
      <label className="mt-3 block text-sm">Obra<input readOnly value={obra?.nome||'Venda ainda sem obra vinculada'} className="mt-1 w-full rounded-lg border bg-slate-50 px-3 py-2 text-slate-500"/></label>
      <input value={recebimento.referencia} onChange={e=>setRecebimento(f=>({...f,referencia:e.target.value}))} className="mt-3 w-full rounded-lg border px-3 py-2 text-sm" placeholder="Referência / comprovante"/>
      <textarea value={recebimento.observacoes} onChange={e=>setRecebimento(f=>({...f,observacoes:e.target.value}))} className="mt-3 w-full rounded-lg border p-3 text-sm" rows={3} placeholder="Observações"/>
      <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={()=>setModalRecebimento(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button type="button" disabled={salvando||recebimentoInvalido||!recebimento.data} onClick={registrarRecebimento} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{salvando?'Registrando...':'Registrar recebimento'}</button></div>
    </div></div>}    {edicaoRecebimento&&<div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"><div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">{edicaoRecebimento.acao==='alterar'?'Alterar recebimento':'Cancelar recebimento'}</h2><p className="mt-1 text-xs text-slate-600">{edicaoRecebimento.acao==='alterar'?'O registro antigo será estornado e substituído na mesma operação. Histórico e justificativa serão preservados.':'A venda permanecerá ativa. Apenas este recebimento será estornado e o saldo em aberto será atualizado.'}</p></div><button type="button" onClick={()=>setEdicaoRecebimento(null)} aria-label="Fechar"><X size={18}/></button></div>
      <p className="mt-3 rounded-lg border bg-slate-50 p-3 text-sm">Recebimento original: <b>{moeda(edicaoRecebimento.valorEsperado)}</b></p>
      {erro&&<div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</div>}
      {edicaoRecebimento.acao==='alterar'&&<div className="mt-3 space-y-3">
        <label className="block text-sm">Nova data do recebimento<input type="date" max={dataInputLocal(new Date())} value={edicaoRecebimento.data} onChange={e=>setEdicaoRecebimento(x=>x?{...x,data:e.target.value}:x)} className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
        <div className="space-y-2"><h3 className="text-sm font-bold">Novas formas de pagamento</h3>
          {edicaoRecebimento.pagamentos.map((p,i)=><div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border bg-slate-50 p-2">
            <label className="min-w-[145px] flex-1 text-xs">Forma<select value={p.forma} onChange={e=>setEdicaoRecebimento(x=>x?{...x,pagamentos:x.pagamentos.map((f,j)=>i===j?{...f,forma:e.target.value,parcelas:e.target.value==='cartao_credito'?'1':''}:f)}:x)} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm">{FORMAS_RECEBIMENTO.filter(f=>f.valor!=='cartao').map(f=><option key={f.valor} value={f.valor}>{f.rotulo}</option>)}</select></label>
            <label className="min-w-[110px] flex-1 text-xs">Valor<input inputMode="decimal" value={p.valor} onChange={e=>setEdicaoRecebimento(x=>x?{...x,pagamentos:x.pagamentos.map((f,j)=>i===j?{...f,valor:e.target.value}:f)}:x)} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm"/></label>
            {p.forma==='cartao_credito'&&<label className="min-w-[100px] text-xs">Parcelas<select value={p.parcelas||'1'} onChange={e=>setEdicaoRecebimento(x=>x?{...x,pagamentos:x.pagamentos.map((f,j)=>i===j?{...f,parcelas:e.target.value}:f)}:x)} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm">{Array.from({length:18},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}x</option>)}</select></label>}
            <button type="button" title="Remover forma" aria-label="Remover forma de pagamento" disabled={edicaoRecebimento.pagamentos.length===1} onClick={()=>setEdicaoRecebimento(x=>x?{...x,pagamentos:x.pagamentos.filter((_,j)=>i!==j)}:x)} className="rounded-lg border bg-white p-2 text-red-700 disabled:opacity-40"><Trash2 size={16}/></button>
          </div>)}
          <button type="button" disabled={edicaoRecebimento.pagamentos.length>=30} onClick={()=>setEdicaoRecebimento(x=>x?{...x,pagamentos:[...x.pagamentos,{forma:'pix',valor:'',parcelas:''}]}:x)} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-800 disabled:opacity-40"><Plus size={15}/>Adicionar forma</button>
        </div>
        <label className="block text-sm">Abatimento nesta baixa<input inputMode="decimal" value={edicaoRecebimento.desconto} onChange={e=>setEdicaoRecebimento(x=>x?{...x,desconto:e.target.value}:x)} placeholder="0,00" className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
        <label className="block text-sm">Referência / comprovante<input value={edicaoRecebimento.referencia} onChange={e=>setEdicaoRecebimento(x=>x?{...x,referencia:e.target.value}:x)} className="mt-1 w-full rounded-lg border px-3 py-2"/></label>
        <label className="block text-sm">Observações<textarea rows={2} value={edicaoRecebimento.observacoes} onChange={e=>setEdicaoRecebimento(x=>x?{...x,observacoes:e.target.value}:x)} className="mt-1 w-full rounded-lg border p-3"/></label>
        <p className="text-sm font-bold">Novo total recebido: {moeda(edicaoRecebimento.pagamentos.reduce((a,p)=>a+numeroEntrada(p.valor),0))} · Abatimento: {moeda(numeroEntrada(edicaoRecebimento.desconto))}</p>
      </div>}
      <label className="mt-4 block text-sm font-semibold text-slate-800">Motivo obrigatório (mínimo 8 caracteres)<textarea rows={3} maxLength={500} value={edicaoRecebimento.motivo} onChange={e=>setEdicaoRecebimento(x=>x?{...x,motivo:e.target.value}:x)} placeholder="Descreva o erro e o motivo da alteração ou cancelamento..." className="mt-1 w-full rounded-lg border p-3 text-sm"/></label>
      <div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" onClick={()=>setEdicaoRecebimento(null)} className="rounded-lg border px-4 py-2 text-sm">Voltar</button><button type="button" disabled={salvandoAjuste||edicaoRecebimento.motivo.trim().length<8} onClick={confirmarAjusteRecebimento} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{salvandoAjuste?'Processando...':edicaoRecebimento.acao==='cancelar'?'Confirmar cancelamento':'Salvar correção auditada'}</button></div>
    </div></div>}

  </div>
}
