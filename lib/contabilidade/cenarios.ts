export const regimes=['Simples Nacional','Simples com IBS/CBS regular','Lucro Presumido','Lucro Real'] as const
export type Regime=typeof regimes[number]
export const chavesCompetencia=['receitaFiscal','cmvReal','despesasCompetencia','folha','patrimonio','balancete','historicoFiscal','cadastroFiscal','notasSaida','classificacao'] as const
export type CampoCompetencia=typeof chavesCompetencia[number]
export type Complemento={valor:string;fonte:string}
export type Cenario={regime:Regime;tributos:string;creditos:string;custoCumprimento:string;fonte:string;viabilidade:'A confirmar'|'Aplicável'|'Não aplicável'}
export type CompetenciaFiscal={mes:string;complementos:Partial<Record<CampoCompetencia,Complemento>>;receitaComparavel:string;cenarios:Cenario[];autor?:string;criadoEm?:string}
export const novoCenario=(regime:Regime):Cenario=>({regime,tributos:'',creditos:'',custoCumprimento:'',fonte:'',viabilidade:'A confirmar'})
export const novaCompetencia=(mes:string):CompetenciaFiscal=>({mes,complementos:{},receitaComparavel:'',cenarios:regimes.map(novoCenario)})
export function centavos(v:string):number|null{
 if(!/^\d{1,10}(?:[.,]\d{1,2})?$/.test(v.trim()))return null
 const n=Number(v.replace(',','.'))
 return Number.isFinite(n)?Math.round(n*100):null
}
export function compararCenario(c:Cenario,receita:string){
 const r=centavos(receita),t=centavos(c.tributos),cr=centavos(c.creditos),cc=centavos(c.custoCumprimento)
 if(r===null||r<=0||t===null||cr===null||cc===null||cr>t||!c.fonte.trim())return null
 const imposto=t-cr,total=imposto+cc
 return {imposto:imposto/100,total:total/100,carga:imposto/r*100}
}
export function validarCompetencia(b:any):CompetenciaFiscal|null{
 if(!b||typeof b!=='object'||typeof b.mes!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(b.mes))return null
 if(!b.complementos||typeof b.complementos!=='object'||Array.isArray(b.complementos)||!Array.isArray(b.cenarios)||b.cenarios.length!==4)return null
 const saida=novaCompetencia(b.mes)
 for(const k of Object.keys(b.complementos)){
  if(!chavesCompetencia.includes(k as CampoCompetencia))return null
  const c=b.complementos[k]
  if(!c||typeof c.valor!=='string'||typeof c.fonte!=='string'||c.valor.length>2500||c.fonte.length>700)return null
  saida.complementos[k as CampoCompetencia]={valor:c.valor.trim(),fonte:c.fonte.trim()}
 }
 if(typeof b.receitaComparavel!=='string'||(b.receitaComparavel!==''&&centavos(b.receitaComparavel)===null))return null
 saida.receitaComparavel=b.receitaComparavel
 for(const [i,regime] of regimes.entries()){
  const c=b.cenarios[i]
  if(!c||c.regime!==regime||!['A confirmar','Aplicável','Não aplicável'].includes(c.viabilidade)||typeof c.fonte!=='string'||c.fonte.length>700)return null
  if(['tributos','creditos','custoCumprimento'].some(k=>typeof c[k]!=='string'||(c[k]!==''&&centavos(c[k])===null)))return null
  saida.cenarios[i]={regime,tributos:c.tributos,creditos:c.creditos,custoCumprimento:c.custoCumprimento,fonte:c.fonte.trim(),viabilidade:c.viabilidade}
 }
 return saida
}
