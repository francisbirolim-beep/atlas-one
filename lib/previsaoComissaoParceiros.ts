/** Motor de homologação: não cria lançamentos, direitos, pagamentos ou aprovações.
 * Entradas financeiras devem ser validadas no servidor. Regras em rascunho jamais
 * são tratadas como aprovadas. A regra aprovada deve ser congelada na venda.
 */
import { consolidarParceiros } from './parceirosPedido'
export type VendaParceirosQA = { id:string; empresaId:string; dataVenda:string; valorCentavos:number; confirmada:boolean; parceiros:unknown }
export type BeneficiarioQA = { id:string; empresaId:string; nome:string; tipo:string; categoria:string; ativo:boolean }
export type RegraParceiroQA = { id:string; empresaId:string; beneficiarioId:string; inicio:string; percentualBps:number; gatilho:'venda'|'recebimento'; estado:'rascunho'|'aprovada' }
export type AlocacaoParceiroQA = { id:string; empresaId:string; vendaId:string; recebimentoId:string; valorCentavos:number; tipo:'conta'|'desconto'|'credito'; estado:'confirmado'|'cancelado'|'estornado'|'pendente' }
export type LinhaParceiroQA = { parceiroId:string; beneficiarioId:string|null; nome:string; estado:'vinculo_pendente'|'beneficiario_invalido'|'sem_comissao_arquiteto'|'regra_pendente'|'regra_rascunho'|'regra_conflitante'|'simulada'; regraId:string|null; gatilho:'venda'|'recebimento'|null; previstoCentavos:number|null; elegivelSimuladoCentavos:number|null }
const dinheiro=(n:number)=>Number.isSafeInteger(n)&&n>=0
const dataValida=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const normalizar=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase()
const comissao=(centavos:number,bps:number)=>Number((BigInt(centavos)*BigInt(bps)+BigInt(5000))/BigInt(10000))
export function preverComissoesParceirosQA(venda:VendaParceirosQA,beneficiarios:BeneficiarioQA[],regras:RegraParceiroQA[],alocacoes:AlocacaoParceiroQA[]){
 if(!venda.confirmada||!venda.id||!venda.empresaId||!dataValida(venda.dataVenda)||!dinheiro(venda.valorCentavos))throw Error('Venda não confirmada ou dados inválidos.')
 // Somente alocações em contas desta venda. Não somar cabeçalho do recebimento,
 // desconto ou crédito. Reprocessamento idêntico não aumenta a base.
 const vistas=new Map<string,AlocacaoParceiroQA>();let recebido=0
 for(const a of alocacoes){
  if(a.empresaId!==venda.empresaId||a.vendaId!==venda.id)continue
  if(!a.id||!a.recebimentoId||!dinheiro(a.valorCentavos)||!['conta','desconto','credito'].includes(a.tipo)||!['confirmado','cancelado','estornado','pendente'].includes(a.estado))throw Error('Alocação inválida.')
  const anterior=vistas.get(a.id)
  if(anterior){if(anterior.recebimentoId!==a.recebimentoId||anterior.valorCentavos!==a.valorCentavos||anterior.tipo!==a.tipo||anterior.estado!==a.estado)throw Error('Alocação conflitante. Reconciliar antes de calcular.');continue}
  vistas.set(a.id,a)
  if(a.tipo==='conta'&&a.estado==='confirmado'){recebido+=a.valorCentavos;if(!dinheiro(recebido))throw Error('Total recebido inválido.')}
 }
 const baseRecebida=Math.min(recebido,venda.valorCentavos)
 const linhas:LinhaParceiroQA[]=consolidarParceiros(venda.parceiros).map(p=>{
  const linha:LinhaParceiroQA={parceiroId:p.id,beneficiarioId:p.beneficiarioId||null,nome:p.nome,estado:'vinculo_pendente',regraId:null,gatilho:null,previstoCentavos:null,elegivelSimuladoCentavos:null}
  // Não confiar em atividade livre para autorizar pagamentos. Cadastro e regra
  // devem pertencer à empresa; arquiteto jamais recebe comissão por indicação.
  const atividade=normalizar(p.atividade)
  if(['arquiteto','arquiteta','arquitetura'].includes(atividade))return {...linha,estado:'sem_comissao_arquiteto'}
  if(!p.beneficiarioId)return linha
  const candidatos=beneficiarios.filter(b=>b.id===p.beneficiarioId&&b.empresaId===venda.empresaId)
  if(candidatos.length!==1)return {...linha,estado:'beneficiario_invalido'}
  const b=candidatos[0]
  if(!b.ativo||b.tipo!=='parceiro'||normalizar(b.nome)!==normalizar(p.nome))return {...linha,estado:'beneficiario_invalido'}
  if(normalizar(b.categoria)==='arquiteto')return {...linha,estado:'sem_comissao_arquiteto'}
  const candidatas=regras.filter(r=>r.empresaId===venda.empresaId&&r.beneficiarioId===b.id&&dataValida(r.inicio)&&r.inicio>='2027-01-01'&&r.inicio<=venda.dataVenda)
  const validas=candidatas.filter(r=>r.estado==='aprovada')
  if(!validas.length)return {...linha,estado:candidatas.some(r=>r.estado==='rascunho')?'regra_rascunho':'regra_pendente'}
  // Seleciona a vigência mais recente e bloqueia conflito. Em produção somente
  // uma versão previamente aprovada e congelada pode alimentar este motor.
  const inicio=validas.map(r=>r.inicio).sort().slice(-1)[0]
  const atuais=validas.filter(r=>r.inicio===inicio)
  if(atuais.length!==1)return {...linha,estado:'regra_conflitante'}
  const r=atuais[0]
  if(!r.id||!Number.isInteger(r.percentualBps)||r.percentualBps<0||r.percentualBps>10000||!['venda','recebimento'].includes(r.gatilho))return {...linha,estado:'regra_conflitante'}
  return {...linha,estado:'simulada',regraId:r.id,gatilho:r.gatilho,previstoCentavos:comissao(venda.valorCentavos,r.percentualBps),elegivelSimuladoCentavos:comissao(r.gatilho==='venda'?venda.valorCentavos:baseRecebida,r.percentualBps)}
 })
 return {vendaId:venda.id,baseRecebidaCentavos:baseRecebida,excedenteCentavos:recebido-baseRecebida,linhas,autorizacaoPagamento:false as const}
}
