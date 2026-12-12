// Motor puro. Os adaptadores deverão fornecer apenas registros autorizados da empresa.
export type Periodo = {inicio:string;fim:string}
export type Visita = {id:string;vendedorId:string;data:string;salva:boolean;foto:boolean;gps:boolean;endereco:string}
export type OrcamentoMeta = {id:string;vendedorId:string|null;data:string;centavos:number;valido:boolean}
export type VendaMeta = {id:string;orcamentoId:string;vendedorId:string|null;data:string;centavos:number;confirmada:boolean}
export const progressoMeta=(real:number,meta:number|null)=> {
 if(!Number.isSafeInteger(real)||real<0||meta!==null&&(!Number.isSafeInteger(meta)||meta<0))throw Error('Meta inválida')
 return {real,meta,percentual:meta&&meta>0?100*real/meta:null,faltante:meta===null?null:Math.max(0,meta-real),superado:meta===null?null:Math.max(0,real-meta)}
}
const dataValida=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const em=(d:string,p:Periodo)=>{if(!dataValida(d))throw Error('Data inválida');return d>=p.inicio&&d<=p.fim}
function unicos<T extends {id:string}>(registros:T[]):T[]{
 const m=new Map<string,T>()
 for(const r of registros){if(!r.id)throw Error('Registro sem identificação');const anterior=m.get(r.id);if(anterior&&JSON.stringify(anterior)!==JSON.stringify(r))throw Error('Registros divergentes: '+r.id);m.set(r.id,r)}
 return [...m.values()]
}
const total=(rs:{centavos:number}[])=>rs.reduce((s,r)=>{if(!Number.isSafeInteger(r.centavos)||r.centavos<0||!Number.isSafeInteger(s+r.centavos))throw Error('Valor inválido');return s+r.centavos},0)
export function consolidarMetas(periodo:Periodo,visitas:Visita[],orcamentos:OrcamentoMeta[],vendas:VendaMeta[],vendedorId?:string){
 if(!dataValida(periodo.inicio)||!dataValida(periodo.fim)||periodo.inicio>periodo.fim)throw Error('Período inválido')
 const pertence=(r:{vendedorId:string|null})=>vendedorId===undefined||r.vendedorId===vendedorId
 const vs=unicos(visitas).filter(v=>v.salva&&v.foto&&(v.gps||v.endereco.trim())&&pertence(v)&&em(v.data,periodo))
 const os=unicos(orcamentos).filter(o=>o.valido&&pertence(o)&&em(o.data,periodo))
 const ss=unicos(vendas).filter(s=>s.confirmada)
 const vendidas=ss.filter(s=>pertence(s)&&em(s.data,periodo))
 const ids=new Set(os.map(o=>o.id))
 // Conversão por coorte observa as vendas confirmadas vinculadas às propostas do período,
 // inclusive as posteriores ao período; o adaptador controla a data de corte.
 const convertidas=ss.filter(s=>ids.has(s.orcamentoId))
 const valorOrcado=total(os),valorVendido=total(vendidas),valorConvertido=total(convertidas)
 const qtdConvertida=new Set(convertidas.map(s=>s.orcamentoId)).size
 return {visitas:vs.length,orcamentos:os.length,vendas:vendidas.length,valorOrcado,valorVendido,
 ticketOrcado:os.length?Math.round(valorOrcado/os.length):null,ticketVendido:vendidas.length?Math.round(valorVendido/vendidas.length):null,
 conversaoQuantidade:os.length?100*qtdConvertida/os.length:null,conversaoFinanceira:valorOrcado?100*valorConvertido/valorOrcado:null,
 razaoFluxo:valorOrcado?100*valorVendido/valorOrcado:null}
}

export type FrequenciaMeta = 'semanal' | 'mensal'
export type IndicadorMeta = 'visitas' | 'orcamentos' | 'vendas' | 'valorOrcado' | 'valorVendido'
export type AlvosMeta = Partial<Record<IndicadorMeta,number>>
export function periodoMeta(data:string,frequencia:FrequenciaMeta):Periodo {
 if(!dataValida(data))throw Error('Data inválida')
 const d=new Date(data+'T00:00:00Z')
 const inicio=new Date(d),fim=new Date(d)
 if(frequencia==='semanal'){
  inicio.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7))
  fim.setTime(inicio.getTime());fim.setUTCDate(inicio.getUTCDate()+6)
 }else if(frequencia==='mensal'){
  inicio.setUTCDate(1);fim.setUTCMonth(d.getUTCMonth()+1,0)
 }else throw Error('Frequência inválida')
 return {inicio:inicio.toISOString().slice(0,10),fim:fim.toISOString().slice(0,10)}
}
export function avaliarMetas(real:Record<IndicadorMeta,number>,alvos:AlvosMeta,periodo:Periodo,referencia:string){
 if(!dataValida(periodo.inicio)||!dataValida(periodo.fim)||periodo.inicio>periodo.fim||!dataValida(referencia))throw Error('Período inválido')
 const dia=86400000
 const dias=(Date.parse(periodo.fim)-Date.parse(periodo.inicio))/dia+1
 const transcorridos=Math.max(0,Math.min(dias,(Date.parse(referencia)-Date.parse(periodo.inicio))/dia+1))
 const indicadores:IndicadorMeta[]=['visitas','orcamentos','vendas','valorOrcado','valorVendido']
 return indicadores.map(indicador=>{
  const p=progressoMeta(real[indicador],alvos[indicador]??null)
  const esperado=p.meta===null?null:p.meta*transcorridos/dias
  const status=p.meta===null?'sem_meta':p.real>=p.meta?'atingida':transcorridos===dias?'nao_atingida':esperado!==null&&p.real<esperado?'atrasada':'no_ritmo'
  return {indicador,...p,esperado,status}
 })
}

export type MembroMetas = {empresaId:string;vendedorId:string;ativo:boolean}
export type AtorMetas = {empresaId:string;usuarioId:string;papel:'master'|'vendedor';vendedorId?:string}
export type ConfigMeta = {empresaId:string;vendedorId:string;frequencia:FrequenciaMeta;inicio:string;alvos:AlvosMeta;revisao:number;alteradoPor:string}
const indicadoresMeta:IndicadorMeta[]=['visitas','orcamentos','vendas','valorOrcado','valorVendido']
function validarAtorMetas(ator:AtorMetas){
 if(!ator.empresaId||!ator.usuarioId||!['master','vendedor'].includes(ator.papel)||ator.papel==='vendedor'&&!ator.vendedorId)throw Error('Acesso negado')
}
export function listarConfiguracoesMetas(ator:AtorMetas,configs:readonly ConfigMeta[]){
 validarAtorMetas(ator)
 return configs.filter(c=>c.empresaId===ator.empresaId&&(ator.papel==='master'||c.vendedorId===ator.vendedorId)).map(c=>({...c,alvos:{...c.alvos}}))
}
// Adaptador de persistência deverá executar comparação de revisão e gravação atomicamente.
// Ator e membros devem vir de sessão/consulta autorizada, nunca do corpo da requisição.
export function prepararGravacaoMeta(ator:AtorMetas,membros:readonly MembroMetas[],configs:readonly ConfigMeta[],entrada:{vendedorId:string;frequencia:FrequenciaMeta;inicio:string;alvos:AlvosMeta;revisaoEsperada:number}):ConfigMeta{
 validarAtorMetas(ator)
 if(ator.papel!=='master'||!membros.some(m=>m.empresaId===ator.empresaId&&m.vendedorId===entrada.vendedorId&&m.ativo))throw Error('Acesso negado')
 if(periodoMeta(entrada.inicio,entrada.frequencia).inicio!==entrada.inicio)throw Error('Início deve coincidir com o período')
 if(!entrada.alvos||typeof entrada.alvos!=='object'||Array.isArray(entrada.alvos))throw Error('Alvos inválidos')
 const alvos:AlvosMeta={}
 for(const [k,v] of Object.entries(entrada.alvos)){
  if(!indicadoresMeta.includes(k as IndicadorMeta)||!Number.isSafeInteger(v)||v<0)throw Error('Alvo inválido')
  alvos[k as IndicadorMeta]=v
 }
 if(!Object.keys(alvos).length)throw Error('Informe ao menos uma meta')
 const existentes=configs.filter(c=>c.empresaId===ator.empresaId&&c.vendedorId===entrada.vendedorId&&c.frequencia===entrada.frequencia&&c.inicio===entrada.inicio)
 if(existentes.length>1)throw Error('Configuração duplicada')
 const revisao=existentes[0]?.revisao??0
 if(!Number.isSafeInteger(revisao)||revisao<0||!Number.isSafeInteger(revisao+1)||entrada.revisaoEsperada!==revisao)throw Error('Conflito de revisão')
 return {empresaId:ator.empresaId,vendedorId:entrada.vendedorId,frequencia:entrada.frequencia,inicio:entrada.inicio,alvos,revisao:revisao+1,alteradoPor:ator.usuarioId}
}

export type DadosMetasEmpresa={visitas:(Visita&{empresaId:string})[];orcamentos:(OrcamentoMeta&{empresaId:string})[];vendas:(VendaMeta&{empresaId:string})[]}
export function painelMetas(ator:AtorMetas,membros:readonly MembroMetas[],configs:readonly ConfigMeta[],dados:DadosMetasEmpresa,frequencia:FrequenciaMeta,referencia:string){
 validarAtorMetas(ator)
 const periodo=periodoMeta(referencia,frequencia)
 const equipe=membros.filter(m=>m.empresaId===ator.empresaId&&m.ativo&&(ator.papel==='master'||m.vendedorId===ator.vendedorId))
 const v=dados.visitas.filter(r=>r.empresaId===ator.empresaId&&r.data<=referencia)
 const o=dados.orcamentos.filter(r=>r.empresaId===ator.empresaId&&r.data<=referencia)
 const s=dados.vendas.filter(r=>r.empresaId===ator.empresaId&&r.data<=referencia)
 const visiveis=listarConfiguracoesMetas(ator,configs)
 return {periodo,linhas:equipe.map(m=>{
  const id=m.vendedorId
  const real=consolidarMetas(periodo,v,o,s.filter(r=>ator.papel==='master'||r.vendedorId===id),id)
  const configuracao=visiveis.find(c=>c.vendedorId===id&&c.frequencia===frequencia&&c.inicio===periodo.inicio)
  return {vendedorId:id,real,configuracao:configuracao??null,indicadores:avaliarMetas(real,configuracao?.alvos??{},periodo,referencia)}
 })}
}

export type DestinatarioMetas={empresaId:string;usuarioId:string;ativo:boolean;podeReceberRelatorioGeral:boolean}
export type AgendaMetas={empresaId:string;frequencia:FrequenciaMeta;dia:number;horario:string;destinatarios:string[];ativo:boolean}
export function configurarAgendaMetas(ator:AtorMetas,autorizados:readonly DestinatarioMetas[],entrada:Omit<AgendaMetas,'empresaId'>):AgendaMetas{
 validarAtorMetas(ator)
 if(ator.papel!=='master')throw Error('Acesso negado')
 const max=entrada.frequencia==='semanal'?7:entrada.frequencia==='mensal'?31:0
 if(!Number.isInteger(entrada.dia)||entrada.dia<1||entrada.dia>max||!/^([01]\d|2[0-3]):[0-5]\d$/.test(entrada.horario)||typeof entrada.ativo!=='boolean')throw Error('Agenda inválida')
 if(!Array.isArray(entrada.destinatarios))throw Error('Destinatários inválidos')
 const destinatarios=[...new Set(entrada.destinatarios)]
 if(!destinatarios.length||destinatarios.some(id=>!autorizados.some(a=>a.empresaId===ator.empresaId&&a.usuarioId===id&&a.ativo&&a.podeReceberRelatorioGeral)))throw Error('Destinatário sem autorização')
 return {empresaId:ator.empresaId,frequencia:entrada.frequencia,dia:entrada.dia,horario:entrada.horario,destinatarios,ativo:entrada.ativo}
}
// O executor fornece data e hora local de São Paulo, revalida permissões e registra
// cada chave de entrega atomicamente no outbox antes de enviar. Não envia mensagens.
export function entregasMetas(agenda:AgendaMetas,autorizados:readonly DestinatarioMetas[],data:string,hora:string,jaEntregues:ReadonlySet<string>){
 if(!dataValida(data)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora))throw Error('Data/hora inválida')
 if(!agenda.ativo||hora<agenda.horario)return []
 const d=new Date(data+'T00:00:00Z')
 const mensal=agenda.frequencia==='mensal'
 const ultimoDia=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()
 const dia=mensal?Math.min(agenda.dia,ultimoDia):agenda.dia
 if((mensal?d.getUTCDate():((d.getUTCDay()+6)%7)+1)!==dia)return []
 const atual=periodoMeta(data,agenda.frequencia)
 const anterior=new Date(atual.inicio+'T00:00:00Z');anterior.setUTCDate(anterior.getUTCDate()-1)
 const periodo=periodoMeta(anterior.toISOString().slice(0,10),agenda.frequencia)
 return [...new Set(agenda.destinatarios)].filter(id=>autorizados.some(a=>a.empresaId===agenda.empresaId&&a.usuarioId===id&&a.ativo&&a.podeReceberRelatorioGeral)).map(usuarioId=>({empresaId:agenda.empresaId,usuarioId,frequencia:agenda.frequencia,periodo,chave:JSON.stringify([agenda.empresaId,agenda.frequencia,periodo.inicio,usuarioId])})).filter(e=>!jaEntregues.has(e.chave))
}

export function relatorioGeralMetas(ator:AtorMetas,membros:readonly MembroMetas[],configs:readonly ConfigMeta[],dados:DadosMetasEmpresa,frequencia:FrequenciaMeta,referencia:string){
 validarAtorMetas(ator)
 if(ator.papel!=='master')throw Error('Acesso negado')
 const painel=painelMetas(ator,membros,configs,dados,frequencia,referencia)
 const totais=indicadoresMeta.map(indicador=>{
  const valores=painel.linhas.map(l=>l.indicadores.find(i=>i.indicador===indicador)!)
  const comMeta=valores.filter(v=>v.meta!==null)
  const somar=(ns:number[])=>ns.reduce((a,b)=>{if(!Number.isSafeInteger(a+b))throw Error('Total inválido');return a+b},0)
  const realTotal=somar(valores.map(v=>v.real))
  const comparavel=somar(comMeta.map(v=>v.real))
  const meta=comMeta.length?somar(comMeta.map(v=>v.meta!)):null
  return {indicador,realTotal,vendedoresComMeta:comMeta.length,vendedoresSemMeta:valores.length-comMeta.length,...progressoMeta(comparavel,meta)}
 })
 return {...painel,totais}
}

export type EstadoMetasDemo={versao:1;configs:ConfigMeta[];agendas:AgendaMetas[]}
// Exclusivo da prévia fictícia; nunca utilizar localStorage como autorização ou banco real.
export function restaurarMetasDemo(raw:string|null,ator:AtorMetas,membros:readonly MembroMetas[],autorizados:readonly DestinatarioMetas[]):EstadoMetasDemo|null{
 if(!raw)return null
 try{
  const e=JSON.parse(raw) as EstadoMetasDemo
  if(e.versao!==1||!Array.isArray(e.configs)||!Array.isArray(e.agendas)||e.configs.length>500||e.agendas.length>2)return null
  const configs:ConfigMeta[]=[]
  for(const c of e.configs){
   if(c.empresaId!==ator.empresaId||!Number.isSafeInteger(c.revisao)||c.revisao<1)return null
   const base=prepararGravacaoMeta(ator,membros,configs,{vendedorId:c.vendedorId,frequencia:c.frequencia,inicio:c.inicio,alvos:c.alvos,revisaoEsperada:0})
   configs.push({...base,revisao:c.revisao})
  }
  const agendas:AgendaMetas[]=[]
  for(const ag of e.agendas){
   if(ag.empresaId!==ator.empresaId||agendas.some(a=>a.frequencia===ag.frequencia))return null
   agendas.push(configurarAgendaMetas(ator,autorizados,ag))
  }
  return {versao:1,configs,agendas}
 }catch{return null}
}

export type EntregaMetas = ReturnType<typeof entregasMetas>[number]
export type RegistroEntregaMetas={chave:string;empresaId:string;usuarioId:string;frequencia:FrequenciaMeta;periodo:Periodo;estado:'simulada';relatorio:ReturnType<typeof relatorioGeralMetas>}
// Homologação exclusivamente: gera relatório do período encerrado e registra uma
// entrega simulada por destinatário. Não chama provedores, não envia mensagens.
export function simularEnvioMetas(ator:AtorMetas,agenda:AgendaMetas,autorizados:readonly DestinatarioMetas[],membros:readonly MembroMetas[],configs:readonly ConfigMeta[],dados:DadosMetasEmpresa,data:string,hora:string,historico:readonly RegistroEntregaMetas[]):RegistroEntregaMetas[]{
 validarAtorMetas(ator)
 if(ator.papel!=='master'||ator.empresaId!==agenda.empresaId)throw Error('Acesso negado')
 const chaves=new Set(historico.filter(h=>h.empresaId===ator.empresaId).map(h=>h.chave))
 return entregasMetas(agenda,autorizados,data,hora,chaves).map(e=>({...e,estado:'simulada',relatorio:relatorioGeralMetas(ator,membros,configs,dados,e.frequencia,e.periodo.fim)}))
}

export type EntradaMeta=Parameters<typeof prepararGravacaoMeta>[3]
export interface RepositorioMetas {
 listarMembros(empresaId:string):Promise<MembroMetas[]>
 listarConfigs(empresaId:string,vendedorId?:string):Promise<ConfigMeta[]>
 // Implementação obrigatoriamente atômica: insert se revisão 0, update somente se revisão anterior coincide.
 gravarSeRevisao(config:ConfigMeta,revisaoEsperada:number):Promise<boolean>
}
export async function salvarMetaAutorizada(ator:AtorMetas,repo:RepositorioMetas,entrada:EntradaMeta){
 validarAtorMetas(ator)
 if(ator.papel!=='master')throw Error('Acesso negado')
 const [membros,configs]=await Promise.all([repo.listarMembros(ator.empresaId),repo.listarConfigs(ator.empresaId,entrada.vendedorId)])
 const config=prepararGravacaoMeta(ator,membros,configs,entrada)
 if(!await repo.gravarSeRevisao(config,entrada.revisaoEsperada))throw Error('Conflito de revisão')
 return config
}
export async function consultarMetasAutorizadas(ator:AtorMetas,repo:RepositorioMetas){
 validarAtorMetas(ator)
 return listarConfiguracoesMetas(ator,await repo.listarConfigs(ator.empresaId,ator.papel==='vendedor'?ator.vendedorId:undefined))
}

export type SessaoMetasConfirmada={usuarioId:string;empresaId:string;role:string;ativo:boolean}
export type VinculoVendedorMetas={empresaId:string;usuarioId:string;vendedorId:string;ativo:boolean}
// Usar somente com identidade verificada pelo servidor e vínculos lidos do banco.
export function resolverAtorMetas(sessao:SessaoMetasConfirmada|null,vinculos:readonly VinculoVendedorMetas[]):AtorMetas{
 if(!sessao?.ativo||!sessao.usuarioId||!sessao.empresaId)throw Error('Sessão inválida')
 if(sessao.role==='master')return {empresaId:sessao.empresaId,usuarioId:sessao.usuarioId,papel:'master'}
 const elegiveis=vinculos.filter(v=>v.ativo&&v.empresaId===sessao.empresaId&&v.usuarioId===sessao.usuarioId&&v.vendedorId)
 if(elegiveis.length!==1)throw Error('Acesso negado')
 return {empresaId:sessao.empresaId,usuarioId:sessao.usuarioId,papel:'vendedor',vendedorId:elegiveis[0].vendedorId}
}

export interface DependenciasHttpMetas {
 confirmarSessao(token:string):Promise<SessaoMetasConfirmada|null>
 listarVinculos(empresaId:string,usuarioId:string):Promise<VinculoVendedorMetas[]>
 repositorio:RepositorioMetas
 agendas?:RepositorioAgendaMetas
 // O adaptador deve filtrar por empresa e, para vendedor, pelo identificador confirmado.
 consultarDados?(empresaId:string,vendedorId:string|undefined,periodo:Periodo):Promise<DadosMetasEmpresa>
}
// Adaptador HTTP independente, ainda não registrado em rotas de produção.
export async function atenderMetas(req:Request,deps:DependenciasHttpMetas):Promise<Response>{
 const resposta=(status:number,body:unknown)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 if(req.method!=='GET'&&req.method!=='POST')return resposta(405,{erro:'Método não permitido'})
 const token=req.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
 if(!token)return resposta(401,{erro:'Sessão inválida'})
 try{
  const sessao=await deps.confirmarSessao(token)
  if(!sessao?.ativo||!sessao.empresaId||!sessao.usuarioId)return resposta(401,{erro:'Sessão inválida'})
  let ator:AtorMetas
  try{ator=resolverAtorMetas(sessao,sessao.role==='master'?[]:await deps.listarVinculos(sessao.empresaId,sessao.usuarioId))}
  catch{return resposta(403,{erro:'Acesso negado'})}
  const modoHttp=new URL(req.url).searchParams.get('modo')
  if(modoHttp==='agenda'){
   if(ator.papel!=='master')return resposta(403,{erro:'Acesso negado'})
   if(!deps.agendas)return resposta(503,{erro:'Agenda indisponível'})
   if(req.method==='GET'){
    const [agendas,destinatarios]=await Promise.all([consultarAgendasAutorizadas(ator,deps.agendas),deps.agendas.listarDestinatarios(ator.empresaId)])
    return resposta(200,{agendas,destinatarios:destinatarios.filter(d=>d.empresaId===ator.empresaId&&d.ativo&&d.podeReceberRelatorioGeral).map(d=>d.usuarioId)})
   }
   let raw
   try{raw=await req.json()}catch{return resposta(400,{erro:'JSON inválido'})}
   if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['frequencia','dia','horario','destinatarios','ativo'].includes(k))||typeof raw.horario!=='string'||!Array.isArray(raw.destinatarios)||raw.destinatarios.some((id:unknown)=>typeof id!=='string'))return resposta(400,{erro:'Entrada inválida'})
   try{return resposta(200,{agenda:await salvarAgendaAutorizada(ator,deps.agendas,raw)})}
   catch(e){
    const msg=e instanceof Error?e.message:''
    if(msg==='Destinatário sem autorização')return resposta(403,{erro:msg})
    if(msg==='Agenda inválida'||msg==='Destinatários inválidos')return resposta(400,{erro:msg})
    throw e
   }
  }
  if(req.method==='GET'){
   const url=new URL(req.url)
   const modo=url.searchParams.get('modo')
   if(!modo)return resposta(200,{configs:await consultarMetasAutorizadas(ator,deps.repositorio)})
   if(modo!=='painel'&&modo!=='geral')return resposta(400,{erro:'Modo inválido'})
   if(modo==='geral'&&ator.papel!=='master')return resposta(403,{erro:'Acesso negado'})
   const frequencia=url.searchParams.get('frequencia')
   const referencia=url.searchParams.get('referencia')
   if((frequencia!=='semanal'&&frequencia!=='mensal')||!referencia||!dataValida(referencia))return resposta(400,{erro:'Período inválido'})
   if(!deps.consultarDados)return resposta(503,{erro:'Dados indisponíveis'})
   const vendedorId=ator.papel==='vendedor'?ator.vendedorId:undefined
   const [membros,configs,dados]=await Promise.all([
    deps.repositorio.listarMembros(ator.empresaId),
    consultarMetasAutorizadas(ator,deps.repositorio),
    deps.consultarDados(ator.empresaId,vendedorId,periodoMeta(referencia,frequencia))
   ])
   return resposta(200,modo==='geral'?relatorioGeralMetas(ator,membros,configs,dados,frequencia,referencia):painelMetas(ator,membros,configs,dados,frequencia,referencia))
  }
  if(ator.papel!=='master')return resposta(403,{erro:'Acesso negado'})
  let entrada:EntradaMeta
  try{
   const raw=await req.json()
   if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['vendedorId','frequencia','inicio','alvos','revisaoEsperada'].includes(k))||typeof raw.vendedorId!=='string'||!raw.vendedorId||!['semanal','mensal'].includes(raw.frequencia)||typeof raw.inicio!=='string'||!Number.isSafeInteger(raw.revisaoEsperada)||raw.revisaoEsperada<0)return resposta(400,{erro:'Entrada inválida'})
   entrada=raw
  }catch{return resposta(400,{erro:'JSON inválido'})}
  try{return resposta(200,{config:await salvarMetaAutorizada(ator,deps.repositorio,entrada)})}
  catch(e){
   const msg=e instanceof Error?e.message:''
   if(msg==='Acesso negado')return resposta(403,{erro:msg})
   if(msg==='Conflito de revisão')return resposta(409,{erro:msg})
   if(['Início deve coincidir com o período','Alvos inválidos','Alvo inválido','Informe ao menos uma meta','Data inválida','Frequência inválida'].includes(msg))return resposta(400,{erro:'Entrada inválida'})
   throw e
  }
 }catch{return resposta(500,{erro:'Falha interna'})}
}

export interface RepositorioAgendaMetas {
 listarDestinatarios(empresaId:string):Promise<DestinatarioMetas[]>
 listarAgendas(empresaId:string):Promise<AgendaMetas[]>
 gravarAgenda(agenda:AgendaMetas):Promise<void>
}
export async function salvarAgendaAutorizada(ator:AtorMetas,repo:RepositorioAgendaMetas,entrada:Omit<AgendaMetas,'empresaId'>){
 validarAtorMetas(ator)
 if(ator.papel!=='master')throw Error('Acesso negado')
 const agenda=configurarAgendaMetas(ator,await repo.listarDestinatarios(ator.empresaId),entrada)
 await repo.gravarAgenda(agenda)
 return agenda
}
export async function consultarAgendasAutorizadas(ator:AtorMetas,repo:RepositorioAgendaMetas){
 validarAtorMetas(ator)
 if(ator.papel!=='master')throw Error('Acesso negado')
 return (await repo.listarAgendas(ator.empresaId)).filter(a=>a.empresaId===ator.empresaId)
}

export interface RepositorioFilaMetas {
 // Inserção atômica por chave, devolve false se já existir.
 registrarSeNovo(registro:RegistroEntregaMetas):Promise<boolean>
}
export async function executarRelatoriosTeste(ator:AtorMetas,repo:RepositorioMetas&RepositorioAgendaMetas&RepositorioFilaMetas,consultarDados:(empresaId:string,periodo:Periodo)=>Promise<DadosMetasEmpresa>,instante:Date){
 validarAtorMetas(ator)
 if(ator.papel!=='master')throw Error('Acesso negado')
 if(!Number.isFinite(instante.getTime()))throw Error('Data inválida')
 const partes=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instante)
 const p=(tipo:string)=>partes.find(x=>x.type===tipo)!.value
 const data=p('year')+'-'+p('month')+'-'+p('day'),hora=p('hour')+':'+p('minute')
 const agendas=await consultarAgendasAutorizadas(ator,repo)
 const autorizados=await repo.listarDestinatarios(ator.empresaId)
 const novos:RegistroEntregaMetas[]=[]
 for(const agenda of agendas){
  const entregas=entregasMetas(agenda,autorizados,data,hora,new Set())
  if(!entregas.length)continue
  const [membros,configs,dados]=await Promise.all([repo.listarMembros(ator.empresaId),consultarMetasAutorizadas(ator,repo),consultarDados(ator.empresaId,entregas[0].periodo)])
  const atuais=await repo.listarDestinatarios(ator.empresaId)
  for(const registro of simularEnvioMetas(ator,agenda,atuais,membros,configs,dados,data,hora,[])){
   if(await repo.registrarSeNovo(registro))novos.push(registro)
  }
 }
 return novos
}
