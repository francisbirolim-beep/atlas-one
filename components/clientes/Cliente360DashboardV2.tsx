'use client'
import AssistenteCliente360 from '@/components/clientes/AssistenteCliente360'
import LocalizacaoObra from '@/components/clientes/LocalizacaoObra'
import ResponsavelComercialObra from '@/components/clientes/ResponsavelComercialObra'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import {
  Activity, ArrowLeft, ArrowUpRight, Building2, CalendarDays, FileText, GitBranch, Mail,
  MapPin, MessageCircle, Phone, Plus, Receipt, Save, ShoppingCart, Upload,
  Wallet, Wrench, X, Ruler, FileUp, RefreshCw, Loader2, ExternalLink,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import AcoesOrcamentoCliente360 from '@/components/clientes/AcoesOrcamentoCliente360'
import { descricaoFormaRecibo } from '@/lib/financeiroRecibos'
import { podeCliente360, type ContextoCliente360, type RecursoCliente360 } from '@/lib/cliente360Permissoes'
import type { Cliente } from '@/lib/tipos'
import { criarMedicaoDoOrcamento, criarMedicaoManualCliente, verificarFluxoVendaOrcamento } from '@/lib/medicaoFinal'
import { useRouter } from 'next/navigation'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { listarPermissoesUsuario } from '@/lib/setores'
import { lerAcessoUsuarioConfig } from '@/lib/acessoUsuario'
import { gerarBasePrecificacao } from '@/lib/orcamentoPrecificacao'
import { nomesClientesCompativeis } from '@/lib/wvetroClienteIdentidade'
import { intervalosHistoricosClienteWVetro } from '@/lib/wvetroBuscaHistoricaCliente'
import type { Usuario } from '@/lib/tipos'
import VendasCliente360 from '@/components/clientes/VendasCliente360'
import Cliente360KanbanObras from '@/components/clientes/Cliente360KanbanObras'
import ComprasClienteCards from '@/components/compras/ComprasClienteCards'
import ClienteRomaneios from '@/components/clientes/ClienteRomaneios'
import CadastroCliente360 from '@/components/clientes/CadastroCliente360'
import ClienteOrigensUnificadas from '@/components/clientes/ClienteOrigensUnificadas'
import {
  adicionarDocumentoCliente,
  alocarRecebimentoEmObra,
  criarObraCliente,
  registrarRecebimentoCliente,
  type AlocacaoRecebimento360,
  type ContaReceberCliente360,
  type DocumentoCliente360,
  type NovaObraCliente360,
  type ObraCliente360,
  type RecebimentoCliente360,
} from '@/lib/cliente360'

interface Props { clienteId: string }
type Aba = 'cadastro'|'visao'|'orcamentos'|'vendas'|'obras'|'financeiro'|'medicoes'|'assistencias'|'compras'|'romaneios'|'documentos'|'historico'|'observacoes'

type Orcamento = {
  id:string
  numero?:number|null
  created_at:string
  updated_at?:string|null
  valor_estimado?:number|null
  status?:string|null
  obra_id?:string|null
  revisao_versao?:number|null
  revisao_atual?:boolean|null
  revisao_tipo?:string|null
  revisao_motivo?:string|null
  origem?:string|null
  modo_entrada?:string|null
  descricao_livre?:string|null
  itens?: Array<{ descricao?:string|null; configuracao_nome?:string|null; tipo_outro_texto?:string|null; ambiente?:string|null; quantidade?:number|null; preco_total?:number|string|null; wvetro_item?:{ ValorTotalAlterado?:number|string|null; ValorTotal?:number|string|null; Total?:number|string|null }|null }> | null
  wvetro_fluxo?: { origem?:string|null; numero?:string|null; situacao?:string|null; sincronizado_em?:string|null; vendedor?:string|null } | null
}
type HistoricoWVetroComercial = {
  id:string
  tipo_registro:'orcamento_historico'|'venda_historica_orcamento'|'venda_historica_pedido'
  chave_externa:string
  numero_wvetro?:string|null
  situacao_wvetro?:string|null
  data_emissao?:string|null
  data_venda?:string|null
  valor_total?:number|null
  metodo_identidade?:string|null
  status_vinculo?:string|null
  cliente_nome_origem?:string|null
  itens?: Array<{ id?:string; codigo?:string; nome?:string; quantidade?:string; ambiente?:string; valor_total?:string; valor_total_alterado?:string }> | null
}
type HistoricoWVetroFinanceiro = {
  id:string
  titulo_id_wvetro:string
  fonte_wvetro:'titulos'|'titulos_baixados'
  tipo_titulo?:string|null
  origem_titulo?:string|null
  documento?:string|null
  orcamento_wvetro?:string|null
  data_emissao?:string|null
  data_vencimento?:string|null
  data_baixa?:string|null
  valor_titulo?:number|null
  valor_recebido?:number|null
  valor_saldo?:number|null
  centro_custo_descricao?:string|null
  status_vinculo?:string|null
}
type HistoricoWVetroOperacional = {
  id:string
  tipo_registro:'lote_producao'|'instalacao'
  chave_externa:string
  numero_wvetro?:string|null
  data_programacao?:string|null
  data_inicio?:string|null
  data_termino?:string|null
  equipe_nome?:string|null
  observacao?:string|null
  quantidade_prevista?:number|null
  quantidade_realizada?:number|null
  orcamentos_wvetro?:string[]|null
  status_vinculo?:string|null
}
type Assistencia = { id:string; numero?:string|null; created_at:string; descricao_problema?:string|null; status?:string|null; obra_id?:string|null }
type Medicao = { id:string; created_at:string; status_operacional?:string|null; obra_id?:string|null; orcamento_id?:string|null; tipo_medicao?:'contramarco'|'tipologia'|null }
type Compra = { id:string; created_at:string; descricao?:string|null; categoria?:string|null; quantidade?:number|null; unidade?:string|null; status?:string|null; prioridade?:string|null; obra_id?:string|null; obra_nome?:string|null }
type Interacao = { id:string; created_at:string; tipo:string; descricao?:string|null; usuario_nome?:string|null }

type Evento = { id:string; data:string; titulo:string; detalhe?:string }

function moeda(v?:number|null){ return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}) }
function dataBR(v?:string|null){ if(!v)return '—'; const d=new Date(v.length===10?`${v}T12:00:00`:v); return Number.isNaN(d.getTime())?'—':d.toLocaleDateString('pt-BR') }
function dataHoraBR(v?:string|null){ if(!v)return '—'; const d=new Date(v); return Number.isNaN(d.getTime())?'—':d.toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short'}) }
function status(v?:string|null){ return v ? v.replace(/_/g,' ').replace(/^./,s=>s.toUpperCase()) : '—' }
function ehWVetro(o:Orcamento){ return o.modo_entrada==='wvetro_api'||o.wvetro_fluxo?.origem==='wvetro_api'||o.origem==='W.Vetro' }
function numeroOrcamento(o:Orcamento){ return ehWVetro(o) ? (o.wvetro_fluxo?.numero||o.numero||'—') : (o.numero||'—') }
function descricaoOrcamento(o:Orcamento){
  if(o.descricao_livre?.trim())return o.descricao_livre.trim()
  const item=Array.isArray(o.itens)?o.itens[0]:null
  const base=item?.descricao||item?.configuracao_nome||item?.tipo_outro_texto||''
  const ambiente=item?.ambiente?.trim()
  return [base,ambiente].filter(Boolean).join(' · ')
}
function numeroSeguro(v:unknown){
  if(typeof v==='number')return Number.isFinite(v)?v:0
  let s=String(v??'').trim().replace(/[^0-9,.-]/g,'')
  if(!s)return 0
  if(s.includes(',')&&s.includes('.'))s=s.lastIndexOf(',')>s.lastIndexOf('.')?s.replace(/\./g,'').replace(',','.'):s.replace(/,/g,'')
  else if(s.includes(','))s=s.replace(/\./g,'').replace(',','.')
  const n=Number(s); return Number.isFinite(n)?n:0
}
function valorOrcamento(o:Orcamento){
  const salvo=numeroSeguro(o.valor_estimado)
  if(salvo>0)return salvo
  if(!Array.isArray(o.itens))return 0
  return o.itens.reduce((total,item)=>total+numeroSeguro(item?.wvetro_item?.ValorTotalAlterado||item?.preco_total||item?.wvetro_item?.ValorTotal||item?.wvetro_item?.Total),0)
}
function dataInputLocal(d:Date){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function saldo(c:ContaReceberCliente360){ return Math.max(0,Number(c.valor||0)-Number(c.valor_pago||0)-Number(c.valor_desconto||0)) }

function Kpi({titulo,valor,detalhe,destaque}:{titulo:string;valor:string;detalhe?:string;destaque?:boolean}){
  return <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{titulo}</p><p className={`mt-1 text-xl font-bold ${destaque?'text-brand-teal':'text-slate-900'}`}>{valor}</p>{detalhe&&<p className="mt-1 text-xs text-slate-500">{detalhe}</p>}</div>
}
function Box({titulo,acao,children}:{titulo:string;acao?:React.ReactNode;children:React.ReactNode}){
  return <section className="rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4"><h2 className="font-bold text-slate-800">{titulo}</h2>{acao}</div><div className="p-5">{children}</div></section>
}

export default function Cliente360DashboardV2({clienteId}:Props){
  const router=useRouter()
  const [acesso,setAcesso]=useState<ContextoCliente360>({role:'funcionario',setores:{},acoes:{},cliente360:{}})
  const pode=(recurso:RecursoCliente360, editar=false)=>podeCliente360(acesso,recurso,editar)
  const [usuario,setUsuario]=useState<Usuario|null>(null)
  const [cliente,setCliente]=useState<Cliente|null>(null)
  const [obras,setObras]=useState<ObraCliente360[]>([])
  const [orcamentos,setOrcamentos]=useState<Orcamento[]>([])
  const [orcamentosVendidos,setOrcamentosVendidos]=useState<string[]>([])
  const [wvetroHistorico,setWvetroHistorico]=useState<HistoricoWVetroComercial[]>([])
  const [wvetroFinanceiro,setWvetroFinanceiro]=useState<HistoricoWVetroFinanceiro[]>([])
  const [wvetroOperacional,setWvetroOperacional]=useState<HistoricoWVetroOperacional[]>([])
  const [assistencias,setAssistencias]=useState<Assistencia[]>([])
  const [medicoes,setMedicoes]=useState<Medicao[]>([])
  const [compras,setCompras]=useState<Compra[]>([])
  const [interacoes,setInteracoes]=useState<Interacao[]>([])
  const [contas,setContas]=useState<ContaReceberCliente360[]>([])
  const [recebimentos,setRecebimentos]=useState<RecebimentoCliente360[]>([])
  const [alocacoes,setAlocacoes]=useState<AlocacaoRecebimento360[]>([])
  const [documentos,setDocumentos]=useState<DocumentoCliente360[]>([])
  const [aba,setAba]=useState<Aba>('visao')
  // Informa ao atalho global do Master qual aba do Cliente 360 está em exibição.
  // Não altera navegação, validação ou comportamento funcional do cliente.
  useEffect(() => {
    document.documentElement.dataset.atlasClienteAba = aba
    window.dispatchEvent(new CustomEvent('atlas:cliente360-aba', { detail: { aba } }))
    return () => { delete document.documentElement.dataset.atlasClienteAba }
  }, [aba])
  const [carregando,setCarregando]=useState(true)
  const [erro,setErro]=useState('')
  const [menu,setMenu]=useState(false)
  const [modalRecebimento,setModalRecebimento]=useState(false)
  const [ultimoReciboId,setUltimoReciboId]=useState<string|null>(null)
  const [idsReciboSelecionados,setIdsReciboSelecionados]=useState<string[]>([])
  useEffect(()=>setIdsReciboSelecionados([]),[clienteId])
  const [modoRecebimento,setModoRecebimento]=useState<'recebimento'|'haver'>('recebimento')
  const [modalObra,setModalObra]=useState(false)
  const [salvando,setSalvando]=useState(false)
  const [obs,setObs]=useState('')
  const [recebimentoForm,setRecebimentoForm]=useState({valor:'',forma:'pix',parcelasCartao:'1',data:new Date().toISOString().slice(0,10),obraId:'',referencia:'',observacoes:''})
  const [obraForm,setObraForm]=useState<NovaObraCliente360>({nome:'',status:'planejamento'})
  const [documentoForm,setDocumentoForm]=useState({titulo:'',obraId:'',observacoes:''})
  const [arquivo,setArquivo]=useState<File|null>(null)
  const [modalMedidaFinal,setModalMedidaFinal]=useState(false)
  const [obraMedidaId,setObraMedidaId]=useState('')
  const [orcamentoMedidaId,setOrcamentoMedidaId]=useState('')
  const [sincronizandoWVetro,setSincronizandoWVetro]=useState(false)
  const [podeSincronizarWVetro,setPodeSincronizarWVetro]=useState(false)
  const [mensagemSyncWVetro,setMensagemSyncWVetro]=useState('')

  useEffect(() => {
    let ativo = true
    void carregar()
    void (async () => {
      const atual = await usuarioAtual()
      if (!ativo) return
      setUsuario(atual)
      setPodeSincronizarWVetro(false)
      if (!atual) return
      if (atual.role === 'master') {
        setPodeSincronizarWVetro(true)
        return
      }
      try {
        const [permissoes, config] = await Promise.all([
          listarPermissoesUsuario(atual.id),
          lerAcessoUsuarioConfig(atual),
        ])
        if (!ativo) return
        const nivelSetor = permissoes['fazer-orcamento-msanfyvj']
        const nivelEdicaoOrcamento = config.acoes?.['comercial.orcamento.editar']
        setPodeSincronizarWVetro(
          nivelSetor === 'edicao' && (!nivelEdicaoOrcamento || nivelEdicaoOrcamento === 'edicao')
        )
      } catch {
        if (ativo) setPodeSincronizarWVetro(false)
      }
    })()
    return () => { ativo = false }
  }, [clienteId])
  async function carregar(){
    setCarregando(true);setErro('')
    try {
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      const resp=await fetch(`/api/clientes/${encodeURIComponent(clienteId)}/painel`,{headers:{Authorization:`Bearer ${token}`},cache:'no-store'})
      const dados=await resp.json()
      if(!resp.ok)throw new Error(dados.error||'Não foi possível carregar o Cliente 360.')
      setAcesso(dados.acesso)
      setAba(atual=>podeCliente360(dados.acesso,atual) ? atual : (['visao','cadastro','orcamentos','vendas','obras','financeiro','medicoes','assistencias','compras','romaneios','documentos','historico','observacoes'] as Aba[]).find(a=>podeCliente360(dados.acesso,a)) || 'visao')
      setCliente(dados.cliente);setObs(dados.cliente.observacoes||'');setObras(dados.obras)
      setOrcamentos(dados.orcamentos.filter((o:Orcamento)=>o.modo_entrada!=='wvetro_api_vinculado'));setOrcamentosVendidos(Array.isArray(dados.orcamentosVendidos)?dados.orcamentosVendidos:[])
      setWvetroHistorico(dados.wvetroHistorico.filter((h:HistoricoWVetroComercial)=>nomesClientesCompativeis(h.cliente_nome_origem,dados.cliente.nome)))
      setWvetroFinanceiro(dados.wvetroFinanceiro);setWvetroOperacional(dados.wvetroOperacional)
      setAssistencias(dados.assistencias);setMedicoes(dados.medicoes);setCompras(dados.compras);setInteracoes(dados.interacoes)
      setContas(dados.contas);setRecebimentos(dados.recebimentos);setAlocacoes(dados.alocacoes);setDocumentos(dados.documentos)
    } catch(e) {setCliente(null);setErro(e instanceof Error?e.message:'Não foi possível conferir os acessos.')}
    finally {setCarregando(false)}
  }

  async function atualizarCadastrosCliente360() {
    await carregar()
  }

  async function sincronizarWVetroAgora(diasHistorico: 90 | 365 = 90){
    if(!podeSincronizarWVetro || sincronizandoWVetro)return
    setSincronizandoWVetro(true);setMensagemSyncWVetro('');setErro('')
    try{
      const token=await tokenAtual()
      if(!token)throw new Error('Sessão expirada. Entre novamente no Atlas.')
      // A API W.Vetro limita a consulta a 7 dias. Pesquisa-se o passado em
      // chamadas pequenas, sem prender uma única função por meses de histórico.
      const janelas: Array<{inicio:string;fim:string}|null> = [null, ...intervalosHistoricosClienteWVetro(diasHistorico)]
      let lidos=0, criados=0, atualizados=0, semAlteracao=0, outrosClientes=0, bloqueados=0, pendentesRevisao=0
      const numerosWvetro=new Set<string>()
      const falhasPesquisa:string[]=[]
      for(let i=0;i<janelas.length;i+=1){
        const periodo=janelas[i]
        setMensagemSyncWVetro(`Pesquisando W.Vetro para ${cliente?.nome||'este cliente'}: ${i+1}/${janelas.length} período(s) (${periodo ? `${periodo.inicio} a ${periodo.fim}` : 'últimos 7 dias'})...`)
        try{
          const resp=await fetch('/api/integracoes/wvetro/orcamentos/sincronizar-cliente',{
            method:'POST',cache:'no-store',
            headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
            body:JSON.stringify({clienteId,...(periodo||{})}),
          })
          const json=await resp.json().catch(()=>({}))
          if(!resp.ok)throw new Error(json?.error||`Falha HTTP ${resp.status}`)
          lidos+=Number(json.sincronizados||0)
          criados+=Number(json.criados||0)
          atualizados+=Number(json.atualizados||0)
          semAlteracao+=Number(json.semAlteracao||0)
          outrosClientes+=Number(json.ignoradosClienteDivergente||0)
          bloqueados+=Number(json.bloqueadosOutroCliente||0)
          pendentesRevisao+=Number(json.revisoesHumanasPendentes||0)
          for(const numero of Array.isArray(json.numerosWvetro)?json.numerosWvetro:[]) {
            if(numero!==null && numero!==undefined && String(numero).trim())numerosWvetro.add(String(numero).trim())
          }
          if(json.ok===false){
            falhasPesquisa.push(`${periodo?.inicio||'Recentes'}: ${Array.isArray(json.falhas)?json.falhas.map((f:{erro?:string})=>f.erro||'erro').join(', '):'consulta incompleta'}`)
          }
        }catch(e){
          falhasPesquisa.push(`${periodo?.inicio||'Recentes'}: ${e instanceof Error?e.message:'falha de consulta'}`)
        }
      }

      const listaResp=await fetch(`/api/integracoes/wvetro/orcamentos/sincronizar?clienteId=${encodeURIComponent(clienteId)}`,{
        method:'GET',cache:'no-store',headers:{Authorization:`Bearer ${token}`},
      })
      const listaJson=await listaResp.json().catch(()=>({}))
      if(!listaResp.ok)throw new Error(listaJson?.error||'Falha ao listar os orçamentos W.Vetro deste cliente.')
      const alvos=Array.isArray(listaJson.orcamentos)?listaJson.orcamentos:[]
      let corrigidos=0, falhasRecalculo=0
      for(let i=0;i<alvos.length;i+=1){
        setMensagemSyncWVetro(`Recalculando orçamento W.Vetro deste cliente: ${i+1}/${alvos.length}...`)
        const resultado=await gerarBasePrecificacao(String(alvos[i].id),{perdaCorteMm:0,minimoSobraReaproveitavelMm:300})
        if(resultado.ok)corrigidos+=1
        else falhasRecalculo+=1
      }
      await carregar()
      const nums=Array.from(numerosWvetro)
      const numerosTexto=nums.length?` Orçamentos W.Vetro: ${nums.map(n=>`#${n}`).join(', ')}.`:''
      const pesquisaParcial=falhasPesquisa.length>0
      const resumo=`${lidos} registro(s) consultado(s), ${criados} importado(s), ${atualizados} atualizado(s), ${semAlteracao} já atualizado(s), ${corrigidos} recalculado(s).`
      const outrosTexto=outrosClientes?` ${outrosClientes} registro(s) eram de outros clientes e NÃO foram vinculados.`:''
      const ausente=!nums.length?` Nenhum orçamento deste cliente foi localizado nos últimos ${diasHistorico} dias. ${diasHistorico===90?'Use "Buscar últimos 12 meses" se o orçamento for mais antigo.':'Confira se o nome no W.Vetro está igual ao do cadastro ou se existe outro período.'}`:''
      const falhasTexto=pesquisaParcial?` ${falhasPesquisa.length} período(s) com falha: ${falhasPesquisa.slice(0,3).join(' | ')}. Tente novamente.`:''
      const bloqueioTexto=bloqueados?` ${bloqueados} orçamento(s) JÁ estão vinculados a outro Cliente 360 e precisam de conferência manual.`:''
      const revisaoTexto=pendentesRevisao?` ${pendentesRevisao} orçamento(s) mudaram no W.Vetro depois da conferência e exigem revisão: abra "Versão nova do W.Vetro" no orçamento para ver o que mudou e aceitar.`:''
      const recalcTexto=falhasRecalculo?` ${falhasRecalculo} orçamento(s) com erro de recálculo.`:''
      setMensagemSyncWVetro(`${pesquisaParcial?'Pesquisa parcial':'Pesquisa concluída'} para ${cliente?.nome||'cliente'} (${diasHistorico} dias): ${resumo}${numerosTexto}${outrosTexto}${ausente}${bloqueioTexto}${revisaoTexto}${falhasTexto}${recalcTexto}`)
    }catch(e){setErro(e instanceof Error?e.message:'Não foi possível sincronizar o W.Vetro.')}
    finally{setSincronizandoWVetro(false)}
  }

  const obraPorId=useMemo(()=>Object.fromEntries(obras.map(o=>[o.id,o])),[obras])
  const versoesAtuais=orcamentos.filter(o=>o.revisao_atual!==false)
  const totalVendido=contas.filter(c=>c.status!=='cancelado').reduce((s,c)=>s+Number(c.valor||0),0)
  const totalRecebido=recebimentos.filter(r=>r.status!=='cancelado').reduce((s,r)=>s+Number(r.valor||0),0)
  const aReceber=contas.filter(c=>c.status!=='cancelado').reduce((s,c)=>s+saldo(c),0)
  const obrasPorRecebimento=useMemo(()=>{
    const agrupadas=new Map<string,Set<string>>()
    const obraPorConta=new Map(contas.map(c=>[c.id,c.obra_id]))
    for(const a of alocacoes){
      if(a.tipo!=='conta')continue
      const obrasDoRecibo=agrupadas.get(a.recebimento_id)??new Set<string>()
      obrasDoRecibo.add(a.obra_id||obraPorConta.get(a.conta_receber_id||'')||'sem-obra')
      agrupadas.set(a.recebimento_id,obrasDoRecibo)
    }
    return agrupadas
  },[alocacoes,contas])
  const descontoPorRecebimento=useMemo(()=>{
    const mapa:Record<string,number>={}
    alocacoes.filter(a=>a.tipo==='desconto').forEach(a=>{mapa[a.recebimento_id]=(mapa[a.recebimento_id]||0)+Number(a.valor||0)})
    return mapa
  },[alocacoes])
  const hoje=new Date().toISOString().slice(0,10)
  const vencido=contas.filter(c=>c.status!=='cancelado'&&c.status!=='pago'&&c.vencimento&&c.vencimento<hoje).reduce((s,c)=>s+saldo(c),0)
  const pct=totalVendido>0?Math.min(100,(totalRecebido/totalVendido)*100):0
  const obrasAtivas=obras.filter(o=>!['concluida','pausada'].includes(o.status)).length
  const assistAbertas=assistencias.filter(a=>!['concluido','concluida','resolvido'].includes(a.status||'')).length
  const eventos=useMemo<Evento[]>(()=>[
    ...orcamentos.map(o=>({id:`o-${o.id}`,data:o.created_at,titulo:`Orçamento #${o.numero||'—'} · V${o.revisao_versao||1}`,detalhe:o.revisao_motivo||status(o.status)})),
    ...obras.map(o=>({id:`ob-${o.id}`,data:o.created_at,titulo:`Obra criada: ${o.nome}`,detalhe:status(o.status)})),
    ...assistencias.map(a=>({id:`a-${a.id}`,data:a.created_at,titulo:`Assistência ${a.numero?`#${a.numero}`:''}`,detalhe:a.descricao_problema||status(a.status)})),
    ...recebimentos.map(r=>({id:`r-${r.id}`,data:r.created_at,titulo:`Recebimento ${moeda(r.valor)}`,detalhe:r.forma||''})),
    ...interacoes.map(i=>({id:`i-${i.id}`,data:i.created_at,titulo:status(i.tipo),detalhe:i.descricao||i.usuario_nome||''})),
    ...wvetroHistorico
      .filter(h=>h.data_venda||h.data_emissao)
      .map(h=>({
        id:`wv-${h.id}`,
        data:String(h.data_venda||h.data_emissao),
        titulo:`${h.tipo_registro==='orcamento_historico'?'Orçamento':'Venda'} W.Vetro #${h.numero_wvetro||'—'}`,
        detalhe:`Histórico importado · ${moeda(h.valor_total)}`,
      })),
  ].sort((a,b)=>new Date(b.data).getTime()-new Date(a.data).getTime()).slice(0,60),[orcamentos,obras,assistencias,recebimentos,interacoes,wvetroHistorico])

  async function salvarObs(){ if(!pode('observacoes',true))return; if(!cliente)return;setSalvando(true);const {error}=await supabase.from('clientes').update({observacoes:obs.trim()||null,updated_at:new Date().toISOString()}).eq('id',cliente.id);setSalvando(false);if(error)setErro(error.message);else await carregar() }
  function abrirRecebimento(modo:'recebimento'|'haver'){ if(!pode('receber',true))return;setUltimoReciboId(null);
    setModoRecebimento(modo)
    setRecebimentoForm(f=>({...f,obraId:modo==='haver'?'':f.obraId}))
    setModalRecebimento(true)
  }
  async function salvarRecebimento(){ if(!pode('receber',true))return; if(!cliente)return;const valor=Number(recebimentoForm.valor.replace(',','.'));if(recebimentoForm.forma==='cartao_credito' && (!Number.isInteger(Number(recebimentoForm.parcelasCartao))||Number(recebimentoForm.parcelasCartao)<1||Number(recebimentoForm.parcelasCartao)>18)){setErro('Escolha de 1 a 18 parcelas no cartão de crédito.');return}setSalvando(true);const observacoes=[modoRecebimento==='haver'?'Haver/crédito geral do cliente para uso futuro.':'',recebimentoForm.observacoes].filter(Boolean).join(' ');const r=await registrarRecebimentoCliente({clienteId:cliente.id,clienteNome:cliente.nome,valor,dataRecebimento:recebimentoForm.data,forma:recebimentoForm.forma,cartaoParcelas:recebimentoForm.forma==='cartao_credito'?Number(recebimentoForm.parcelasCartao):null,referencia:recebimentoForm.referencia,observacoes,obraId:modoRecebimento==='haver'?null:recebimentoForm.obraId||null});setSalvando(false);if(!r.ok){setErro(r.error||'Erro ao registrar recebimento.');return}setModalRecebimento(false);setUltimoReciboId(r.recebimento?.id||null);setAba('financeiro');setRecebimentoForm({valor:'',forma:'pix',parcelasCartao:'1',data:new Date().toISOString().slice(0,10),obraId:'',referencia:'',observacoes:''});await carregar() }
  async function salvarObra(){ if(!pode('obras',true))return; if(!cliente)return;setSalvando(true);const r=await criarObraCliente(cliente.id,obraForm);setSalvando(false);if(!r.ok){setErro(r.error||'Erro ao criar obra.');return}setModalObra(false);setObraForm({nome:'',status:'planejamento'});await carregar() }
  async function iniciarMedidaFinalDoOrcamento(){ if(!pode('medicoes',true))return;
    if(!orcamentoMedidaId)return
    setSalvando(true);setErro('')
    const fluxo=await verificarFluxoVendaOrcamento(orcamentoMedidaId)
    if(!fluxo.ativo&&!fluxo.wvetroVendidoValidado){
      setSalvando(false)
      setModalMedidaFinal(false)
      router.push(`/vendas/confirmar?orcamento=${encodeURIComponent(orcamentoMedidaId)}&origem=medicao-final&tipo=tipologia`)
      return
    }
    const medicao=await criarMedicaoDoOrcamento(orcamentoMedidaId,usuario)
    setSalvando(false)
    if(!medicao){setErro('Não foi possível criar a Medida Final a partir do orçamento.');return}
    setModalMedidaFinal(false)
    router.push(`/producao/medicao-final/${medicao.id}`)
  }
  async function iniciarMedidaFinalManual(){ if(!pode('medicoes',true))return;
    setSalvando(true);setErro('')
    const medicao=await criarMedicaoManualCliente(clienteId,obraMedidaId||null,usuario)
    setSalvando(false)
    if(!medicao){setErro('Não foi possível criar a Medida Final manual.');return}
    setModalMedidaFinal(false)
    router.push(`/producao/medicao-final/${medicao.id}`)
  }
  async function salvarDocumento(){ if(!pode('documentos',true))return; if(!cliente||!arquivo)return;setSalvando(true);const r=await adicionarDocumentoCliente({clienteId:cliente.id,obraId:documentoForm.obraId||null,titulo:documentoForm.titulo,arquivo,observacoes:documentoForm.observacoes});setSalvando(false);if(!r.ok){setErro(r.error||'Erro ao anexar documento.');return}setDocumentoForm({titulo:'',obraId:'',observacoes:''});setArquivo(null);await carregar() }

  if(carregando)return <div className="min-h-screen bg-slate-50 p-8 text-slate-400">Carregando Cliente 360...</div>
  if(!cliente)return <div className="min-h-screen bg-slate-50 p-8 text-red-500">{erro||'Cliente não encontrado.'}</div>

  const abas:{id:Aba;label:string}[]=[{id:'visao',label:'Visão geral'},{id:'orcamentos',label:'Orçamentos'},{id:'vendas',label:'Vendas'},{id:'obras',label:'Obras'},{id:'financeiro',label:'Financeiro'},{id:'medicoes',label:'Medições'},{id:'assistencias',label:'Assistências'},{id:'compras',label:'Compras'},{id:'romaneios',label:'Romaneios'},{id:'documentos',label:'Documentos'},{id:'historico',label:'Histórico'},{id:'observacoes',label:'Observações'},{id:'cadastro',label:'Cadastro'}]

  return <div className="min-h-screen bg-slate-50">
    <div className="flex flex-wrap justify-end gap-2 border-b bg-emerald-50/70 px-4 py-2">
      {(usuario?.role==='master'||!acesso.cliente360||Object.keys(acesso.cliente360).length===0)&&<Link href={`/clientes/${clienteId}/central?aba=central`} className="rounded-lg border bg-white px-3 py-1.5 text-xs font-bold">Central anterior</Link>}
      {pode('financeiro')&&pode('receber',true)&&<Link href={`/clientes/${clienteId}/financeiro/recebimento`} className="rounded-lg border bg-white px-3 py-1.5 text-xs font-bold text-emerald-700">Receber por parcelas</Link>}
    </div>
    <header className="border-b bg-white"><div className="mx-auto max-w-7xl px-4 py-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex gap-3"><Link href="/clientes" className="mt-1 rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft size={20}/></Link><div><div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-bold text-slate-900">{cliente.nome}</h1><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700">Cliente ativo</span></div><p className="mt-1 text-xs text-slate-400">Cliente desde {dataBR(cliente.created_at)}{cliente.cidade?` · ${cliente.cidade}`:''}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">{(cliente.whatsapp||cliente.telefone)&&<span className="inline-flex items-center gap-1"><Phone size={13}/>{cliente.whatsapp||cliente.telefone}</span>}{cliente.email&&<span className="inline-flex items-center gap-1"><Mail size={13}/>{cliente.email}</span>}{cliente.endereco&&<span className="inline-flex items-center gap-1"><MapPin size={13}/>{cliente.endereco}</span>}</div></div></div>
        <div className="relative flex flex-wrap gap-2">{podeSincronizarWVetro&&pode('orcamentos')&&<Link href={`/integracoes/wvetro/sincronizar-numero?clienteId=${encodeURIComponent(cliente.id)}`} className="inline-flex items-center gap-2 rounded-xl border border-blue-300 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-800 hover:bg-blue-100"><RefreshCw size={15}/> Sincronizar por número W.Vetro</Link>}{pode('cadastro')&&<button type="button" onClick={()=>setAba('cadastro')} className="rounded-xl border px-3 py-2 text-sm font-semibold text-slate-700">Dados cadastrais</button>}{pode('orcamentos')&&<Link href={`/clientes/${cliente.id}/orcamentos-revisoes`} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold text-slate-700"><GitBranch size={15}/> V1/V2/V3</Link>}<a href={cliente.whatsapp?`https://wa.me/55${cliente.whatsapp.replace(/\D/g,'')}`:'#'} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold text-emerald-700"><MessageCircle size={15}/> WhatsApp</a><button onClick={()=>setMenu(v=>!v)} className="inline-flex items-center gap-2 rounded-xl bg-brand-navy px-4 py-2 text-sm font-bold text-white"><Plus size={15}/> Nova ação</button>{menu&&<div className="absolute right-0 top-12 z-30 w-64 rounded-xl border bg-white p-2 shadow-xl">{pode('pedido_orcamento',true)&&<Link href={`/orcamento-rapido?cliente=${cliente.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><FileText size={15}/>Pedido de orçamento</Link>}{pode('pedido_compra',true)&&<Link href={`/compras/solicitacoes?cliente=${encodeURIComponent(cliente.id)}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><ShoppingCart size={15}/>Pedido de compra</Link>}{pode('obras',true)&&<button onClick={()=>{setModalObra(true);setMenu(false)}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Building2 size={15}/>Nova obra</button>}{pode('orcamento_sob_medida',true)&&<Link href={`/orcamento-rapido?cliente=${cliente.id}&modo=sob-medida&novo=1`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><FileText size={15}/>Orçamento sob medida</Link>}{pode('balcao',true)&&<Link href={`/balcao/orcamentos/novo?cliente=${cliente.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Receipt size={15}/>Balcão</Link>}{pode('abrir_assistencia',true)&&<Link href={`/assistencia?cliente=${cliente.id}`} className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Wrench size={15}/>Assistência</Link>}{pode('receber',true)&&<button onClick={()=>{abrirRecebimento('recebimento');setMenu(false)}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Wallet size={15}/>Registrar recebimento</button>}{pode('receber',true)&&<button onClick={()=>{abrirRecebimento('haver');setMenu(false)}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm hover:bg-slate-50"><Wallet size={15}/>Gerar haver/crédito</button>}</div>}</div>
      </div>
    </div></header>

    <main className="mx-auto max-w-7xl px-4 py-5">{erro&&<div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{erro}</div>}


      <div className="mt-5 overflow-x-auto border-b"><div className="flex min-w-max">{abas.filter(a=>pode(a.id)).map(a=><button key={a.id} onClick={()=>setAba(a.id)} className={`border-b-2 px-3 py-3 text-sm font-semibold ${aba===a.id?'border-brand-navy text-brand-navy':'border-transparent text-slate-500'}`}>{a.label}</button>)}</div></div>

      <div className="mt-5 space-y-5">
        {aba==='cadastro'&&pode('cadastro')&&<><CadastroCliente360 cliente={cliente} obras={obras} onAtualizado={atualizarCadastrosCliente360} podeEditarCliente={pode('cadastro',true)} podeEditarObra={pode('obras',true)} mostrarObras={pode('obras')} mostrarObservacoes={pode('observacoes')} podeEditarObservacoes={pode('observacoes',true)}/><ClienteOrigensUnificadas clienteId={clienteId}/></>}
        {aba==='visao'&&pode('visao')&&<div className="space-y-3">
          <div><p className="text-xs font-bold uppercase tracking-widest text-slate-400">Central do cliente</p><h2 className="mt-1 text-xl font-bold text-slate-900">O que você deseja fazer?</h2><p className="mt-1 text-sm text-slate-500">Acesse diretamente o que precisa, sem exposição de valores financeiros.</p></div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {pode('pedido_orcamento',true)&&<Link href={`/orcamento-rapido?cliente=${cliente.id}`} className="group flex min-h-[64px] items-center gap-3 rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:border-blue-300 hover:shadow-md"><span className="shrink-0 rounded-lg bg-blue-50 p-2 text-blue-600"><FileText size={19}/></span><span className="min-w-0 flex-1"><b className="block text-xs font-bold leading-tight text-slate-900">Pedido de orçamento</b><span className="mt-0.5 block text-[11px] leading-tight text-slate-500">Abrir uma solicitação de orçamento</span></span><ArrowUpRight size={14} className="shrink-0 text-slate-400 transition group-hover:text-blue-600"/></Link>}
            {pode('orcamento_sob_medida',true)&&<Link href={`/orcamento-rapido?cliente=${cliente.id}&modo=sob-medida&novo=1`} className="group flex min-h-[64px] items-center gap-3 rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:border-violet-300 hover:shadow-md"><span className="shrink-0 rounded-lg bg-violet-50 p-2 text-violet-600"><Building2 size={19}/></span><span className="min-w-0 flex-1"><b className="block text-xs font-bold leading-tight text-slate-900">Orçamento sob medida</b><span className="mt-0.5 block text-[11px] leading-tight text-slate-500">Criar um orçamento técnico</span></span><ArrowUpRight size={14} className="shrink-0 text-slate-400 transition group-hover:text-blue-600"/></Link>}
            {(pode('orcamentos')||pode('vendas'))&&<Link href={`/clientes/${cliente.id}/contramarcos`} className="group flex min-h-[64px] items-center gap-3 rounded-xl border bg-white px-3 py-2.5 shadow-sm hover:border-emerald-300"><span className="shrink-0 rounded-lg bg-emerald-50 p-2 text-emerald-700"><Ruler size={19}/></span><span className="min-w-0 flex-1"><b className="block text-xs font-bold text-slate-900">Orçamento de contramarcos</b><span className="block text-[11px] text-slate-500">Orçamentos e vendas exclusivas</span></span><ArrowUpRight size={14} className="shrink-0 text-slate-400"/></Link>}
            {pode('balcao',true)&&<Link href={`/balcao/orcamentos/novo?cliente=${cliente.id}`} className="group flex min-h-[64px] items-center gap-3 rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:border-amber-300 hover:shadow-md"><span className="shrink-0 rounded-lg bg-orange-50 p-2 text-orange-600"><ShoppingCart size={19}/></span><span className="min-w-0 flex-1"><b className="block text-xs font-bold leading-tight text-slate-900">Venda balcão</b><span className="mt-0.5 block text-[11px] leading-tight text-slate-500">Criar uma venda direta</span></span><ArrowUpRight size={14} className="shrink-0 text-slate-400 transition group-hover:text-blue-600"/></Link>}
            {pode('abrir_assistencia',true)&&<Link href={`/assistencia?cliente=${cliente.id}`} className="group flex min-h-[64px] items-center gap-3 rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:border-rose-300 hover:shadow-md"><span className="shrink-0 rounded-lg bg-rose-50 p-2 text-rose-600"><Wrench size={19}/></span><span className="min-w-0 flex-1"><b className="block text-xs font-bold leading-tight text-slate-900">Assistência técnica</b><span className="mt-0.5 block text-[11px] leading-tight text-slate-500">Registrar um atendimento</span></span><ArrowUpRight size={14} className="shrink-0 text-slate-400 transition group-hover:text-blue-600"/></Link>}
            {pode('pedido_compra',true)&&<Link href={`/compras/solicitacoes?cliente=${encodeURIComponent(cliente.id)}`} className="group flex min-h-[64px] items-center gap-3 rounded-xl border bg-white px-3 py-2.5 shadow-sm transition hover:border-emerald-300 hover:shadow-md"><span className="shrink-0 rounded-lg bg-emerald-50 p-2 text-emerald-600"><Receipt size={19}/></span><span className="min-w-0 flex-1"><b className="block text-xs font-bold leading-tight text-slate-900">Pedido de compra</b><span className="mt-0.5 block text-[11px] leading-tight text-slate-500">Solicitar material para a obra</span></span><ArrowUpRight size={14} className="shrink-0 text-slate-400 transition group-hover:text-blue-600"/></Link>}
          </div>
          {pode('obras')&&<Cliente360KanbanObras clienteId={cliente.id} podeVerVendas={pode('vendas')} onAbrirObras={()=>setAba('obras')}/>}
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
            <Box titulo="Atividades recentes" acao={pode('historico')&&<button type="button" onClick={()=>setAba('historico')} className="text-xs font-bold text-blue-600">Ver histórico completo ↗</button>}>
              <div className="divide-y">
                {[
                  ...(pode('orcamentos')?versoesAtuais.map(o=>({id:`orc-${o.id}`,data:o.created_at,titulo:`Orçamento #${numeroOrcamento(o)}`,detalhe:ehWVetro(o)?'Orçamento W.Vetro vinculado ao cliente':'Orçamento vinculado ao cliente'})):[]),
                  ...(pode('obras')?obras.map(o=>({id:`obra-${o.id}`,data:o.created_at,titulo:'Obra vinculada',detalhe:status(o.status)})):[]),
                  ...(pode('assistencias')?assistencias.map(a=>({id:`ass-${a.id}`,data:a.created_at,titulo:'Assistência registrada',detalhe:status(a.status)})):[]),
                ].sort((a,b)=>new Date(b.data).getTime()-new Date(a.data).getTime()).slice(0,4).map(e=><div key={e.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><span className="mt-1.5 h-3 w-3 shrink-0 rounded-full bg-blue-400 ring-4 ring-blue-50"/><div><b className="text-sm text-slate-800">{e.titulo}</b><p className="mt-0.5 text-xs text-slate-500">{e.detalhe} · {dataBR(e.data)}</p></div></div>)}
                <div className="flex items-start gap-3 py-3"><span className="mt-1.5 h-3 w-3 shrink-0 rounded-full bg-emerald-400 ring-4 ring-emerald-50"/><div><b className="text-sm text-slate-800">Cliente ativo</b><p className="mt-0.5 text-xs text-slate-500">Informações básicas disponíveis para atendimento</p></div></div>
              </div>
            </Box>
            <Box titulo="Acompanhamento rápido">
              <div className="space-y-2">
                {pode('orcamentos')&&<button type="button" onClick={()=>setAba('orcamentos')} className="flex w-full items-center justify-between rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-left hover:bg-blue-50"><span><b className="block text-sm text-slate-800">Orçamentos do cliente</b><span className="block text-xs text-slate-500">Consultar itens e andamento</span></span><ExternalLink size={15} className="text-blue-500"/></button>}
                {pode('obras')&&<button type="button" onClick={()=>setAba('obras')} className="flex w-full items-center justify-between rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-left hover:bg-blue-50"><span><b className="block text-sm text-slate-800">Obras vinculadas</b><span className="block text-xs text-slate-500">Conferir ou associar uma obra</span></span><ExternalLink size={15} className="text-blue-500"/></button>}
                {pode('compras')&&<button type="button" onClick={()=>setAba('compras')} className="flex w-full items-center justify-between rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-left hover:bg-blue-50"><span><b className="block text-sm text-slate-800">Solicitações de compra</b><span className="block text-xs text-slate-500">Verificar pedidos de material</span></span><ExternalLink size={15} className="text-blue-500"/></button>}
                {!pode('orcamentos')&&!pode('obras')&&!pode('compras')&&<p className="py-3 text-sm text-slate-500">As opções disponíveis dependem das permissões do usuário.</p>}
              </div>
            </Box>
          </div>
        </div>}

        {aba==='orcamentos'&&pode('orcamentos')&&<div className="space-y-5">
          <Link href={`/clientes/${cliente.id}/contramarcos`} className="flex min-h-12 flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-white p-4 text-sm font-bold text-emerald-800"><span>Orçamentos exclusivos de contramarcos</span><ArrowUpRight size={16}/></Link>
          <Box titulo="Orçamentos" acao={<div className="flex flex-wrap gap-2">{podeSincronizarWVetro&&<button onClick={()=>void sincronizarWVetroAgora()} disabled={sincronizandoWVetro} className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-800 disabled:opacity-50">{sincronizandoWVetro?<Loader2 size={13} className="animate-spin"/>:<RefreshCw size={13}/>} {sincronizandoWVetro?'Sincronizando e corrigindo...':'Sincronizar e corrigir W.Vetro'}</button>}{podeSincronizarWVetro&&<button onClick={()=>void sincronizarWVetroAgora(365)} disabled={sincronizandoWVetro} className="inline-flex items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-bold text-violet-800 disabled:opacity-50">Buscar últimos 12 meses</button>}{podeSincronizarWVetro&&<Link href={`/integracoes/wvetro/sincronizar-numero?clienteId=${encodeURIComponent(cliente.id)}`} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100"># Sincronizar por número W.Vetro</Link>}{pode('orcamentos')&&<Link href={`/clientes/${cliente.id}/orcamentos-revisoes`} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white">Versões V1/V2/V3</Link>}</div>}>
            <div className="mb-4 rounded-xl border border-violet-100 bg-violet-50 px-3 py-2 text-xs text-violet-800"><b>Sincronização por cliente.</b> O Atlas pesquisa o W.Vetro em períodos de sete dias (90 dias por padrão, ou 12 meses sob solicitação). Somente orçamentos com nome compatível entram neste Cliente 360; registros de outros clientes nunca são vinculados automaticamente.</div>
            {mensagemSyncWVetro&&<div className={`mb-4 rounded-xl border px-3 py-2 text-xs ${mensagemSyncWVetro.includes('Nenhum orçamento')||mensagemSyncWVetro.startsWith('Pesquisa parcial')||mensagemSyncWVetro.includes('exigem revisão')||mensagemSyncWVetro.includes('outro Cliente 360')?'border-amber-200 bg-amber-50 text-amber-900':'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{mensagemSyncWVetro}</div>}
            <div className="space-y-2">{orcamentos.map(o=>{const w=ehWVetro(o);const descricao=descricaoOrcamento(o);const itens=Array.isArray(o.itens)?o.itens.length:0;return <div key={o.id} className={`overflow-hidden rounded-xl border transition hover:border-brand-navy hover:shadow-sm ${o.revisao_atual===false?'bg-slate-50 opacity-70':'bg-white'}`}><Link href={`/orcamento/${o.id}/composicao`} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-bold text-slate-900">Orçamento #{numeroOrcamento(o)}</p><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${w?'bg-violet-100 text-violet-700':'bg-blue-100 text-blue-700'}`}>{w?'W.VETRO':'ATLAS'}</span>{!w&&o.revisao_atual!==false&&<span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">ATUAL</span>}</div>{descricao&&<p className="mt-1 truncate text-sm text-slate-600">{descricao}</p>}<p className="mt-1 text-xs text-slate-400">{dataBR(o.created_at)} · {w?(o.wvetro_fluxo?.situacao?status(o.wvetro_fluxo.situacao):status(o.status)):(o.revisao_tipo?status(o.revisao_tipo):status(o.status))}{itens? ` · ${itens} item(ns)`:''}{w&&o.wvetro_fluxo?.vendedor?` · ${o.wvetro_fluxo.vendedor}`:''}</p></div><div className="flex items-center gap-3"><b className="whitespace-nowrap text-slate-900">{moeda(valorOrcamento(o))}</b><ExternalLink size={15} className="text-slate-400"/></div></Link><AcoesOrcamentoCliente360 orcamento={o as any} vendido={orcamentosVendidos.includes(o.id)} podeVender={pode('orcamentos',true)} podeWVetro={podeSincronizarWVetro&&w} onAtualizado={()=>void carregar()}/></div>})}{!orcamentos.length&&<p className="py-6 text-center text-sm text-slate-400">Nenhum orçamento vinculado a este cliente.</p>}</div>
          </Box>
          <Box titulo="Histórico W.Vetro anterior"><div className="mb-3 rounded-xl border border-cyan-100 bg-cyan-50 px-3 py-2 text-xs text-cyan-800">Histórico comercial antigo permanece separado para consulta. Os novos orçamentos sincronizados aparecem acima como orçamentos normais do Atlas, preservando a origem W.Vetro.</div><div className="space-y-2">{wvetroHistorico.map(o=>{const venda=o.tipo_registro!=='orcamento_historico';const itens=Array.isArray(o.itens)?o.itens:[];return <div key={o.id} className="rounded-xl border bg-white p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><p className="font-bold">W.Vetro #{o.numero_wvetro||'—'}</p><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${venda?'bg-emerald-100 text-emerald-700':'bg-cyan-100 text-cyan-700'}`}>{venda?'VENDA HISTÓRICA':'ORÇAMENTO HISTÓRICO'}</span></div><p className="mt-1 text-xs text-slate-500">{dataBR(o.data_venda||o.data_emissao)}{o.situacao_wvetro?` · Situação ${o.situacao_wvetro}`:''}</p><p className="mt-1 text-xs text-slate-400">{itens.length} item(ns) · vínculo seguro por {o.metodo_identidade==='documento'?'documento':o.metodo_identidade==='codigo_nome'?'código + nome':'reconciliação'}</p></div><b>{moeda(o.valor_total)}</b></div></div>})}{!wvetroHistorico.length&&<p className="text-sm text-slate-400">Nenhum histórico anterior do W.Vetro vinculado a este cliente.</p>}</div></Box>
        </div>}

        {aba==='vendas'&&pode('vendas')&&<><Link href={`/clientes/${cliente.id}/contramarcos`} className="flex min-h-12 items-center justify-between rounded-xl border border-emerald-200 bg-white p-4 text-sm font-bold text-emerald-800">Vendas exclusivas de contramarcos <ArrowUpRight size={16}/></Link><VendasCliente360 clienteId={clienteId} verFinanceiro={pode('financeiro')}/></>}

        {aba==='obras'&&pode('obras')&&<Box titulo="Obras do cliente" acao={pode('obras',true)&&<button onClick={()=>setModalObra(true)} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white">Nova obra</button>}><div className="grid gap-3 md:grid-cols-2">{obras.map(o=><div key={o.id} className="rounded-xl border p-4"><div className="flex justify-between"><b>{o.nome}</b><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{status(o.status)}</span></div><p className="mt-2 text-xs text-slate-500">Obra #{o.numero}{o.cidade?` · ${o.cidade}`:''} · previsão {dataBR(o.previsao_entrega)}</p><><LocalizacaoObra obra={o}/><ResponsavelComercialObra key={o.id} obraId={o.id} clienteId={o.cliente_id}/></><Link href={'/obras/'+o.id} className="mt-2 inline-block text-xs font-bold text-blue-700">Abrir obra</Link></div>)}</div></Box>}

        {aba==='financeiro'&&pode('financeiro')&&<div className="space-y-5">{ultimoReciboId&&<div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><span className="text-sm font-bold text-emerald-800">Recebimento registrado. Recibo assinado disponível.</span><div className="flex flex-wrap gap-2"><Link target="_blank" rel="noopener noreferrer" href={'/financeiro/recibo/receber/'+encodeURIComponent(ultimoReciboId)} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800">Ver recibo</Link><Link target="_blank" rel="noopener noreferrer" href={'/financeiro/recibo/receber/'+encodeURIComponent(ultimoReciboId)+'?acao=imprimir'} className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-xs font-bold text-emerald-800">Imprimir</Link><Link target="_blank" rel="noopener noreferrer" href={'/financeiro/recibo/receber/'+encodeURIComponent(ultimoReciboId)+'?acao=pdf'} className="rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white">Baixar PDF</Link></div></div>}<Box titulo="Contas a receber / parcelas" acao={<div className="flex flex-wrap gap-2">{pode('receber',true)&&<button onClick={()=>abrirRecebimento('recebimento')} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white">Registrar recebimento</button>}{pode('receber',true)&&<button onClick={()=>abrirRecebimento('haver')} className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">Gerar haver/crédito</button>}</div>}><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><thead><tr className="border-b text-left text-xs text-slate-400"><th className="pb-2">Documento</th><th>Vencimento</th><th>Valor</th><th>Pago</th><th>Desconto</th><th>Saldo</th><th>Status</th></tr></thead><tbody>{contas.map(c=><tr key={c.id} className="border-b"><td className="py-3">{c.documento||`Parcela ${c.parcela}/${c.total_parcelas}`}</td><td>{dataBR(c.vencimento)}</td><td>{moeda(c.valor)}</td><td>{moeda(c.valor_pago)}</td><td>{moeda(c.valor_desconto)}</td><td className="font-bold">{moeda(saldo(c))}</td><td>{status(c.status)}</td></tr>)}</tbody></table></div></Box><Box titulo="Histórico de recebimentos"><div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed bg-slate-50 p-3">
            <span className="text-xs text-slate-600">Selecione os pagamentos para emitir um recibo conjunto ({idsReciboSelecionados.length} selecionado(s)).</span>
            {idsReciboSelecionados.length>=2&&<Link target="_blank" rel="noopener noreferrer" href={`/financeiro/recibo/consolidado?clienteId=${encodeURIComponent(clienteId)}&ids=${encodeURIComponent(idsReciboSelecionados.join(','))}`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white"><Receipt size={14}/>Gerar recibo dos selecionados</Link>}
          </div>{recebimentos.map(r=>{const desconto=Math.max(Number(r.valor_desconto||0),descontoPorRecebimento[r.id]||0);return <div key={r.id} className="rounded-xl border p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2">{r.status!=='cancelado'&&<label className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium text-slate-600"><input type="checkbox" aria-label={`Selecionar recebimento de ${moeda(r.valor)} em ${dataBR(r.data_recebimento)}`} checked={idsReciboSelecionados.includes(r.id)} onChange={e=>setIdsReciboSelecionados(ids=>e.target.checked?[...ids,r.id]:ids.filter(id=>id!==r.id))}/>Selecionar</label>}<b className="text-base text-slate-900">{moeda(r.valor)} recebido</b>{desconto>0&&<span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-700">{moeda(desconto)} desconto</span>}<span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-bold uppercase text-emerald-700">{descricaoFormaRecibo(r.forma,r.cartao_parcelas)}</span>{!r.obra_id&&<span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-bold text-blue-700">Crédito geral</span>}</div><p className="mt-1 text-sm text-slate-600">Data do recebimento: <b>{dataBR(r.data_recebimento)}</b>{desconto>0?` · Total baixado: ${moeda(Number(r.valor||0)+desconto)}`:''}</p><p className="mt-1 text-xs text-slate-400">Registrado no Atlas em {dataHoraBR(r.created_at)}{r.criado_por_nome?` por ${r.criado_por_nome}`:''}</p>{r.referencia&&<p className="mt-2 text-xs text-slate-500">Referência/comprovante: {r.referencia}</p>}{r.observacoes&&<p className="mt-1 text-xs text-slate-500">Observações: {r.observacoes}</p>}</div><div className="flex shrink-0 flex-col items-end gap-2"><span className="text-xs font-semibold text-slate-400">{status(r.status)}</span>{r.status!=='cancelado'&&<Link target="_blank" rel="noopener noreferrer" href={'/financeiro/recibo/receber/'+encodeURIComponent(r.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100"><Receipt size={14}/>2ª via · Imprimir / PDF</Link>}{r.status!=='cancelado'&&Array.from(obrasPorRecebimento.get(r.id)??[]).map(obraId=>
              <Link key={obraId} target="_blank" rel="noopener noreferrer"
                href={'/financeiro/recibo/receber/'+encodeURIComponent(r.id)+'?obraId='+encodeURIComponent(obraId)}
                className="rounded-lg border px-3 py-2 text-xs font-bold text-blue-800">
                2ª via · {obraId==='sem-obra'?'Sem obra':obraPorId[obraId]?.nome||'Obra vinculada'}
              </Link>)}</div></div></div>})}{!recebimentos.length&&<p className="py-6 text-center text-sm text-slate-400">Nenhum recebimento registrado.</p>}</div></Box><Box titulo="Histórico financeiro W.Vetro"><div className="mb-3 rounded-xl border border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-800">Consulta histórica isolada. Estes valores não entram em Total vendido, Total recebido, A receber, Vencido, fluxo de caixa ou contas oficiais do Atlas.</div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-sm"><thead><tr className="border-b text-left text-xs text-slate-400"><th className="pb-2">Documento</th><th>Tipo</th><th>Emissão</th><th>Vencimento</th><th>Baixa</th><th>Valor</th><th>Recebido</th><th>Saldo histórico</th></tr></thead><tbody>{wvetroFinanceiro.map(t=><tr key={t.id} className="border-b"><td className="py-3"><div className="font-medium">{t.documento||`W.Vetro #${t.titulo_id_wvetro}`}</div>{t.orcamento_wvetro&&<div className="text-[11px] text-slate-400">Orçamento W.Vetro #{t.orcamento_wvetro}</div>}</td><td>{t.tipo_titulo||'—'}</td><td>{dataBR(t.data_emissao)}</td><td>{dataBR(t.data_vencimento)}</td><td>{dataBR(t.data_baixa)}</td><td>{moeda(t.valor_titulo)}</td><td>{moeda(t.valor_recebido)}</td><td>{moeda(t.valor_saldo)}</td></tr>)}{!wvetroFinanceiro.length&&<tr><td colSpan={8} className="py-6 text-center text-sm text-slate-400">Nenhum título histórico W.Vetro vinculado com segurança a este cliente.</td></tr>}</tbody></table></div></Box></div>}

        {aba==='medicoes'&&pode('medicoes')&&<Box titulo="Medida Final" acao={pode('medicoes',true)&&<Link href={`/producao/medicao-final/cliente/${clienteId}`} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white"><Plus size={13}/>Nova Medida Final</Link>}><div className="space-y-2">{medicoes.map(m=><Link href={`/producao/medicao-final/${m.id}`} key={m.id} className="flex justify-between rounded-xl border p-3 hover:border-brand-navy"><div><b>{m.tipo_medicao==='contramarco'?'Contramarco':'Medida Final das tipologias'} · {dataBR(m.created_at)}</b><p className="text-xs text-slate-500">{m.obra_id&&obraPorId[m.obra_id]?obraPorId[m.obra_id].nome:'Sem obra vinculada'}</p></div><span className="rounded-full bg-cyan-50 px-2 py-1 text-xs text-cyan-700">{status(m.status_operacional)}</span></Link>)}{!medicoes.length&&<p className="text-sm text-slate-400">Nenhuma Medida Final. Clique em Nova Medida Final para começar.</p>}</div></Box>}

        {aba==='assistencias'&&pode('assistencias')&&<Box titulo="Assistências" acao={pode('abrir_assistencia',true)&&<Link href={`/assistencia?cliente=${cliente.id}`} className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white">Nova assistência</Link>}><div className="space-y-2">{assistencias.map(a=><div key={a.id} className="rounded-xl border p-3"><div className="flex justify-between gap-3"><b>{a.numero?`#${a.numero} · `:''}{a.descricao_problema||'Assistência'}</b><span className="text-xs">{status(a.status)}</span></div><p className="mt-1 text-xs text-slate-500">{dataBR(a.created_at)}</p></div>)}</div></Box>}

        {aba==='compras'&&pode('compras')&&<Box titulo="Compras do cliente"><div className="space-y-2">{compras.map(c=><div key={c.id} className="flex flex-wrap justify-between gap-3 rounded-xl border p-3"><div><b>{c.descricao||c.categoria||'Necessidade de compra'}</b><p className="text-xs text-slate-500">{c.obra_nome||'Sem obra'} · {c.quantidade||0} {c.unidade||''} · prioridade {c.prioridade||'normal'}</p></div><span className="rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-700">{status(c.status)}</span></div>)}{!compras.length&&<p className="text-sm text-slate-400">Nenhuma necessidade do fluxo anterior.</p>}</div><ComprasClienteCards clienteId={clienteId}/></Box>}

        {aba==='romaneios'&&pode('romaneios')&&<ClienteRomaneios clienteId={clienteId} clienteNome={cliente.nome} obras={obras} podeEditar={pode('romaneios',true)}/>}
        {aba==='documentos'&&pode('documentos')&&<div className="grid gap-5 xl:grid-cols-[340px_1fr]"><Box titulo="Adicionar documento"><fieldset disabled={!pode('documentos',true)} className="space-y-3"><input value={documentoForm.titulo} onChange={e=>setDocumentoForm(f=>({...f,titulo:e.target.value}))} className="w-full rounded-lg border px-3 py-2 text-sm" placeholder="Título"/><select value={documentoForm.obraId} onChange={e=>setDocumentoForm(f=>({...f,obraId:e.target.value}))} className="w-full rounded-lg border px-3 py-2 text-sm"><option value="">Cliente geral</option>{obras.map(o=><option key={o.id} value={o.id}>{o.nome}</option>)}</select><label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed p-3 text-sm text-slate-500"><Upload size={15}/>{arquivo?.name||'Escolher arquivo'}<input type="file" className="hidden" onChange={e=>setArquivo(e.target.files?.[0]||null)}/></label><textarea value={documentoForm.observacoes} onChange={e=>setDocumentoForm(f=>({...f,observacoes:e.target.value}))} className="w-full rounded-lg border p-3 text-sm" rows={3}/>{pode('documentos',true)&&<button disabled={!arquivo||!documentoForm.titulo.trim()||salvando} onClick={salvarDocumento} className="w-full rounded-lg bg-brand-navy py-2 text-sm font-bold text-white disabled:opacity-40">Salvar</button>}</fieldset></Box><Box titulo="Documentos"><div className="space-y-2">{documentos.map(d=><a key={d.id} href={d.url} target="_blank" rel="noreferrer" className="block rounded-xl border p-3"><b>{d.titulo}</b><p className="text-xs text-slate-500">{d.nome_arquivo||'Arquivo'} · {dataBR(d.created_at)}</p></a>)}</div></Box></div>}

        {aba==='historico'&&pode('historico')&&<div className="space-y-5"><Box titulo="Histórico operacional W.Vetro"><div className="mb-3 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">Somente consulta. Lotes e instalações históricas não entram no Kanban, Produção ativa, Engenharia ou agenda de instalação do Atlas.</div><div className="space-y-2">{wvetroOperacional.map(o=>{const instalacao=o.tipo_registro==='instalacao';const orcs=Array.isArray(o.orcamentos_wvetro)?o.orcamentos_wvetro:[];return <div key={o.id} className="rounded-xl border bg-white p-3"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><b>{instalacao?'Instalação':'Lote de produção'} W.Vetro #{o.numero_wvetro||'—'}</b><span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${instalacao?'bg-violet-100 text-violet-700':'bg-indigo-100 text-indigo-700'}`}>{instalacao?'INSTALAÇÃO HISTÓRICA':'PRODUÇÃO HISTÓRICA'}</span></div><p className="mt-1 text-xs text-slate-500">{dataBR(o.data_programacao||o.data_inicio)}{o.equipe_nome?` · Equipe ${o.equipe_nome}`:''}{orcs.length?` · Orçamento(s) ${orcs.join(', ')}`:''}</p>{o.observacao&&<p className="mt-1 text-xs text-slate-400">{o.observacao}</p>}</div><div className="text-right text-xs text-slate-500">{o.quantidade_prevista!=null&&<div>Previsto: <b className="text-slate-700">{Number(o.quantidade_prevista)}</b></div>}{o.quantidade_realizada!=null&&<div>Realizado: <b className="text-slate-700">{Number(o.quantidade_realizada)}</b></div>}</div></div></div>})}{!wvetroOperacional.length&&<p className="text-sm text-slate-400">Nenhum histórico operacional W.Vetro vinculado com segurança a este cliente.</p>}</div></Box><Box titulo="Últimas movimentações"><div className="space-y-4">{eventos.map((e,i)=><div key={e.id} className="flex gap-3"><div className="mt-1 h-3 w-3 shrink-0 rounded-full bg-brand-navy"/><div><b className="text-sm">{e.titulo}</b><p className="text-xs text-slate-500">{new Date(e.data).toLocaleString('pt-BR')}{e.detalhe?` · ${e.detalhe}`:''}</p></div></div>)}</div></Box></div>}

        {aba==='observacoes'&&pode('observacoes')&&<Box titulo="Observações do cliente"><textarea disabled={!pode('observacoes',true)} value={obs} onChange={e=>setObs(e.target.value)} rows={8} className="w-full rounded-xl border p-3 text-sm" placeholder="Preferências, restrições, informações importantes, observações de relacionamento..."/><div className="mt-3 flex justify-end">{pode('observacoes',true)&&<button disabled={salvando} onClick={salvarObs} className="inline-flex items-center gap-2 rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white"><Save size={15}/>Salvar observações</button>}</div></Box>}
      </div>
    </main>

    {modalRecebimento&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl"><div className="flex justify-between"><div><h2 className="font-bold">{modoRecebimento==='haver'?'Gerar haver/crédito':'Registrar recebimento'}</h2><p className="text-xs text-slate-500">{modoRecebimento==='haver'?'Fica como crédito geral do cliente para usar em uma venda/obra depois.':'Pode ser geral do cliente ou vinculado a uma obra para baixar parcelas abertas.'}</p></div><button onClick={()=>setModalRecebimento(false)}><X size={18}/></button></div><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm">Valor<input value={recebimentoForm.valor} onChange={e=>setRecebimentoForm(f=>({...f,valor:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2" placeholder="0,00"/></label><label className="text-sm">Data do recebimento<input type="date" max={dataInputLocal(new Date())} value={recebimentoForm.data} onChange={e=>setRecebimentoForm(f=>({...f,data:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2"/><span className="mt-1 block text-[11px] text-slate-400">Pode informar uma data anterior ao dia em que está lançando.</span></label><label className="text-sm">Forma<select value={recebimentoForm.forma} onChange={e=>setRecebimentoForm(f=>({...f,forma:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2"><option value="pix">PIX</option><option value="dinheiro">Dinheiro</option><option value="boleto">Boleto</option><option value="cartao_debito">Cartão de débito</option><option value="cartao_credito">Cartão de crédito</option><option value="transferencia">Transferência</option><option value="cheque">Cheque</option></select></label>{recebimentoForm.forma==='cartao_credito'&&<label className="text-sm">Parcelas no cartão de crédito<select value={recebimentoForm.parcelasCartao} onChange={e=>setRecebimentoForm(f=>({...f,parcelasCartao:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2">{Array.from({length:18},(_,i)=>i+1).map(n=><option key={n} value={n}>{n===1?'À vista (1x)':`${n}x`}</option>)}</select></label>}<label className="text-sm">Destino<select disabled={modoRecebimento==='haver'} value={modoRecebimento==='haver'?'':recebimentoForm.obraId} onChange={e=>setRecebimentoForm(f=>({...f,obraId:e.target.value}))} className="mt-1 w-full rounded-lg border px-3 py-2 disabled:bg-slate-50"><option value="">Crédito geral do cliente</option>{obras.map(o=><option key={o.id} value={o.id}>{o.nome}</option>)}</select></label></div><input value={recebimentoForm.referencia} onChange={e=>setRecebimentoForm(f=>({...f,referencia:e.target.value}))} className="mt-3 w-full rounded-lg border px-3 py-2 text-sm" placeholder="Referência / comprovante"/><textarea value={recebimentoForm.observacoes} onChange={e=>setRecebimentoForm(f=>({...f,observacoes:e.target.value}))} className="mt-3 w-full rounded-lg border p-3 text-sm" rows={3} placeholder="Observações"/><div className="mt-4 flex justify-end gap-2"><button onClick={()=>setModalRecebimento(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button disabled={salvando} onClick={salvarRecebimento} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white">{modoRecebimento==='haver'?'Gerar crédito':'Registrar'}</button></div></div></div>}

    {modalMedidaFinal&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="w-full max-w-xl rounded-2xl bg-white p-5 shadow-xl"><div className="flex items-start justify-between gap-3"><div><h2 className="font-bold text-slate-900">Nova Medida Final</h2><p className="mt-1 text-xs text-slate-500">Escolha a origem. Depois todos os caminhos usam o mesmo fluxo de posições e medição.</p></div><button onClick={()=>setModalMedidaFinal(false)}><X size={18}/></button></div>
      <div className="mt-4 space-y-3">
        <div className="rounded-xl border p-4"><div className="flex items-center gap-2 font-bold text-slate-800"><FileText size={16}/>Usar orçamento do Atlas</div><p className="mt-1 text-xs text-slate-500">Puxa as tipologias já cadastradas no orçamento e preserva as medidas orçadas.</p><select value={orcamentoMedidaId} onChange={e=>setOrcamentoMedidaId(e.target.value)} className="mt-3 w-full rounded-lg border px-3 py-2 text-sm"><option value="">Selecione o orçamento</option>{versoesAtuais.map(o=><option key={o.id} value={o.id}>Orçamento #{o.numero||'—'} · V{o.revisao_versao||1}</option>)}</select><button disabled={!orcamentoMedidaId||salvando} onClick={iniciarMedidaFinalDoOrcamento} className="mt-2 w-full rounded-lg bg-brand-navy py-2 text-sm font-bold text-white disabled:opacity-40">Criar a partir do orçamento</button></div>
        <div className="rounded-xl border p-4"><div className="flex items-center gap-2 font-bold text-slate-800"><FileUp size={16}/>Importar PDF do W.Vetro</div><p className="mt-1 text-xs text-slate-500">Usa o importador W.Vetro existente para ler o PDF e montar as tipologias. O PDF original permanece como evidência.</p><Link href="/producao/medicao-final" className="mt-3 inline-flex w-full items-center justify-center rounded-lg border border-brand-navy py-2 text-sm font-bold text-brand-navy">Abrir importação W.Vetro</Link></div>
        <div className="rounded-xl border p-4"><div className="flex items-center gap-2 font-bold text-slate-800"><Ruler size={16}/>Criar Medida Final manual</div><p className="mt-1 text-xs text-slate-500">Para cliente sem orçamento. Você adiciona as tipologias diretamente na Medida Final.</p><select value={obraMedidaId} onChange={e=>setObraMedidaId(e.target.value)} className="mt-3 w-full rounded-lg border px-3 py-2 text-sm"><option value="">Sem obra vinculada</option>{obras.map(o=><option key={o.id} value={o.id}>{o.nome}</option>)}</select><button disabled={salvando} onClick={iniciarMedidaFinalManual} className="mt-2 w-full rounded-lg bg-brand-teal py-2 text-sm font-bold text-white disabled:opacity-40">Criar manualmente</button></div>
      </div></div></div>}

    {modalObra&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"><div className="w-full max-w-lg rounded-2xl bg-white p-5"><div className="flex justify-between"><h2 className="font-bold">Nova obra</h2><button onClick={()=>setModalObra(false)}><X size={18}/></button></div><input value={obraForm.nome} onChange={e=>setObraForm(f=>({...f,nome:e.target.value}))} className="mt-4 w-full rounded-lg border px-3 py-2" placeholder="Nome da obra"/><textarea value={obraForm.observacoes||''} onChange={e=>setObraForm(f=>({...f,observacoes:e.target.value}))} className="mt-3 w-full rounded-lg border p-3 text-sm" rows={3} placeholder="Observações"/><div className="mt-4 flex justify-end gap-2"><button onClick={()=>setModalObra(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button disabled={salvando} onClick={salvarObra} className="rounded-lg bg-brand-navy px-4 py-2 text-sm font-bold text-white">Criar obra</button></div></div></div>}
    <AssistenteCliente360 clienteId={clienteId}/>
  </div>
}
